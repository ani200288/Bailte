// Daily Challenge Config (Irish Time)
const LAUNCH_DATE = "2026-12-29"; // Puzzle #1 launch date
const STORAGE_PREFIX = "eire_daily_";

function getDublinDateString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Dublin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function getDailyNumber(dateStr) {
  const start = new Date(`${LAUNCH_DATE}T00:00:00Z`);
  const current = new Date(`${dateStr}T00:00:00Z`);
  const diffDays = Math.floor((current - start) / 86400000);
  return Math.max(1, diffDays + 1);
}

// Deterministic seeded PRNG (Mulberry32)
function createSeededRandom(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return function () {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickDailyTowns(townList, dateStr, count = 5) {
  const rng = createSeededRandom(`daily-ireland-${dateStr}`);
  const pool = [...townList];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = [];
  const usedCounties = new Set();
  for (const item of pool) {
    if (!usedCounties.has(item.county)) {
      selected.push(item);
      usedCounties.add(item.county);
      if (selected.length === count) break;
    }
  }
  return selected.length === count ? selected : pool.slice(0, count);
}

// Game State
const TODAY_STR = getDublinDateString();
const TODAY_NUM = getDailyNumber(TODAY_STR);

let allTowns = [];
let gameTowns = [];
let roundHistory = [];
let currentRound = 0;
let totalScore = 0;
let hintPenalty = 0;
let userPin = null;
let targetPin = null;
let distanceLine = null;
let distanceLineGlow = null;
let distanceTooltip = null;
let roundSubmitted = false;
let ignoreMapClicksUntil = 0;
let irelandLayer = null;
let countdownInterval = null;
let isGeneratingEndCard = false;

// Pinín Distance Reactions Loader (Fisher-Yates Shuffled Decks)
let gamePininDialogues = null;
const distanceQuipDecks = {};
const lastDistanceQuip = {};

fetch("json/pinin-dialogues.json")
  .then((res) => res.json())
  .then((data) => {
    if (data && data.distance_reactions) {
      gamePininDialogues = data.distance_reactions;
      Object.keys(distanceQuipDecks).forEach((k) => delete distanceQuipDecks[k]);
    }
  })
  .catch(() => {});

function shuffleQuipList(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getPininDistanceReaction(distanceKm) {
  const fallback = {
    spot_on_under_2km: ["Dead on! You practically parked on the double yellows outside the local."],
    close_2_to_15km: ["Right parish, wrong pub. Still a mighty effort."],
    decent_15_to_50km: ["Pure 'ah sure it's over that way somewhere' energy."],
    way_off_50_to_130km: ["Even Bus Éireann wouldn't take that detour to get there."],
    disaster_over_130km: ["That guess was so far off even Ryanair wouldn't call it 'Dublin South'."]
  };

  const bank = gamePininDialogues || fallback;
  let tier = "disaster_over_130km";
  if (distanceKm < 2) tier = "spot_on_under_2km";
  else if (distanceKm < 15) tier = "close_2_to_15km";
  else if (distanceKm < 50) tier = "decent_15_to_50km";
  else if (distanceKm < 130) tier = "way_off_50_to_130km";

  if (!distanceQuipDecks[tier] || distanceQuipDecks[tier].length === 0) {
    const sourceList = bank[tier] || fallback[tier];
    distanceQuipDecks[tier] = shuffleQuipList(sourceList);
    if (
      distanceQuipDecks[tier].length > 1 &&
      distanceQuipDecks[tier][distanceQuipDecks[tier].length - 1] === lastDistanceQuip[tier]
    ) {
      const lastIdx = distanceQuipDecks[tier].length - 1;
      [distanceQuipDecks[tier][0], distanceQuipDecks[tier][lastIdx]] = [
        distanceQuipDecks[tier][lastIdx],
        distanceQuipDecks[tier][0]
      ];
    }
  }

  const pick = distanceQuipDecks[tier].pop();
  lastDistanceQuip[tier] = pick;
  return pick;
}

// 1. Initialize Custom Vector Map
const map = L.map("map", {
  center: [53.4, -7.9],
  zoom: 7,
  minZoom: 6,
  zoomSnap: 0,
  zoomDelta: 0.5,
  preferCanvas: true,
  renderer: L.canvas({ padding: 1.5 }),
  maxBounds: [
    new L.LatLng(48.5, -15.5),
    new L.LatLng(58.5, -0.5)
  ],
  maxBoundsViscosity: 0.5
});

const defaultMapStyle = {
  fillColor: "#15803d",
  fillOpacity: 0.92,
  color: "#052e16",
  weight: 1.2
};

// Custom Glowing Pins
const userIcon = L.divIcon({
  className: "",
  html: `<div class="user-pin-dot"></div>`,
  iconSize: new L.Point(18, 18),
  iconAnchor: new L.Point(9, 9)
});

const targetIcon = L.divIcon({
  className: "",
  html: `<div class="target-pin-dot"></div>`,
  iconSize: new L.Point(18, 18),
  iconAnchor: new L.Point(9, 9)
});

// Helper to Highlight a County Polygon on the Map
function highlightCountyOnMap(countyName, fillColor = "#f59e0b") {
  if (!irelandLayer || !countyName) return;
  const cleanTarget = countyName.toLowerCase().replace(/^co\.?\s*/i, "").trim();

  irelandLayer.eachLayer((layer) => {
    const props = layer.feature.properties || {};
    const featureName = (
      props.name ||
      props.COUNTY ||
      props.CountyName ||
      props.ENGLISH ||
      ""
    )
      .toLowerCase()
      .replace(/^co\.?\s*/i, "")
      .trim();

    if (featureName && featureName.includes(cleanTarget)) {
      layer.setStyle({ fillColor: fillColor, fillOpacity: 0.95, weight: 2.5 });
    }
  });
}

// Water Styling
const waterStyle = {
  fillColor: "#0f2942",
  fillOpacity: 0.9,
  color: "#1e4976",
  weight: 1.1,
  opacity: 0.75,
  interactive: false
};

// 2. Load Custom GeoJSON Map, Waterways & towns.json
Promise.all([
  fetch("ireland.geojson").then((res) => res.json()),
  fetch("waterways.geojson").then((res) => res.json()).catch(() => null),
  fetch("towns.json").then((res) => res.json())
])
  .then(([geoData, waterData, townsData]) => {
    irelandLayer = L.geoJSON(geoData, {
      style: defaultMapStyle,
      onEachFeature: function (feature, layer) {
        layer.on("mouseover", function () {
          if (!roundSubmitted) {
            this.setStyle({ fillOpacity: 1, weight: 2 });
          }
        });
        layer.on("mouseout", function () {
          if (!roundSubmitted && this.options.fillColor === defaultMapStyle.fillColor) {
            this.setStyle(defaultMapStyle);
          }
        });
      }
    }).addTo(map);

    if (waterData) {
      L.geoJSON(waterData, {
        style: waterStyle
      }).addTo(map);
    }

    allTowns = townsData
      .map((t) => {
        const name = t.city || t.name;
        const county = t.admin_name || t.county || "Ireland";
        const fallbackFacts = [
          "A historic Irish settlement with deep local roots.",
          "An established regional town in Ireland.",
          `Located in Co. ${county.replace(/^Co\.?\s*/i, "")}.`
        ];

        return {
          name: name,
          irish: t.irish || "",
          lat: parseFloat(t.lat),
          lng: parseFloat(t.lng || t.lon),
          county: county,
          facts: Array.isArray(t.facts) && t.facts.length >= 3 ? t.facts : fallbackFacts
        };
      })
      .filter((t) => t.name && !isNaN(t.lat) && !isNaN(t.lng));

    initDailyGame();
  })
  .catch((err) => {
    console.error("Error loading map or town files:", err);
    document.getElementById("town-name").textContent = "Error loading files";
  });

// Initialize Today's Daily Challenge (Syncs Supabase cloud state first, then resumes or locks if completed)
async function initDailyGame() {
  gameTowns = pickDailyTowns(allTowns, TODAY_STR, 5);

  if (typeof syncAllDailyScores === "function") {
    try {
      await syncAllDailyScores(STORAGE_PREFIX);
    } catch (err) {
      console.warn("Supabase sync skipped on play page:", err);
    }
  }

  const savedRaw = localStorage.getItem(`${STORAGE_PREFIX}state_${TODAY_STR}`);
  if (savedRaw) {
    try {
      const saved = JSON.parse(savedRaw);
      roundHistory = Array.isArray(saved.roundHistory) ? saved.roundHistory : [];
      totalScore = Number(saved.totalScore) || 0;
      currentRound = roundHistory.length;
      document.getElementById("total-score").textContent = totalScore.toLocaleString();

      if (saved.completed || currentRound >= gameTowns.length) {
        showFinalScorecard(true);
        return;
      }

      loadRound();
      return;
    } catch (e) {
      console.warn("Could not parse saved daily state:", e);
    }
  }

  roundHistory = [];
  currentRound = 0;
  totalScore = 0;
  document.body.classList.remove("is-animating-result", "result-complete");
  document.getElementById("total-score").textContent = "0";
  document.getElementById("gameover-modal").classList.add("hidden");
  loadRound();
}

async function saveDailyProgress(isCompleted) {
  const payload = {
    date: TODAY_STR,
    dailyNum: TODAY_NUM,
    totalScore: totalScore,
    roundHistory: roundHistory,
    completed: isCompleted
  };
  localStorage.setItem(`${STORAGE_PREFIX}state_${TODAY_STR}`, JSON.stringify(payload));

  if (isCompleted) {
    updateStreakStats();
    if (typeof getCurrentUser === "function" && typeof pushGameToCloud === "function") {
      try {
        const user = await getCurrentUser();
        if (user) {
          await pushGameToCloud(user, payload);
        }
      } catch (err) {
        console.warn("Could not push completed game to Supabase:", err);
      }
    }
  }
}

function updateStreakStats() {
  const statsRaw = localStorage.getItem(`${STORAGE_PREFIX}stats`);
  let stats = { played: 0, streak: 0, maxStreak: 0, lastCompletedDate: null };
  if (statsRaw) {
    try {
      stats = { ...stats, ...JSON.parse(statsRaw) };
    } catch (e) {}
  }

  if (stats.lastCompletedDate === TODAY_STR) return stats;

  const yesterday = new Date(`${TODAY_STR}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  stats.played += 1;
  stats.streak = stats.lastCompletedDate === yesterdayStr ? stats.streak + 1 : 1;
  stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
  stats.lastCompletedDate = TODAY_STR;

  localStorage.setItem(`${STORAGE_PREFIX}stats`, JSON.stringify(stats));
  return stats;
}

function getStreakStats() {
  try {
    return JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}stats`)) || { played: 0, streak: 0, maxStreak: 0 };
  } catch (e) {
    return { played: 0, streak: 0, maxStreak: 0 };
  }
}

// Listen for Map Clicks
map.on("click", (e) => {
  if (roundSubmitted || gameTowns.length === 0) return;
  if (performance.now() < ignoreMapClicksUntil) return;

  if (userPin) {
    userPin.setLatLng(e.latlng);
  } else {
    userPin = L.marker(e.latlng, { icon: userIcon }).addTo(map);
  }

  const guessBtn = document.getElementById("guess-btn");
  guessBtn.disabled = false;
  guessBtn.textContent = "Lock In Guess";
});

// 3. Load Round
function loadRound() {
  const town = gameTowns[currentRound];
  roundSubmitted = false;
  hintPenalty = 0;

  ignoreMapClicksUntil = performance.now() + 350;
  document.body.classList.remove("is-animating-result", "result-complete");

  if (irelandLayer) {
    irelandLayer.eachLayer((layer) => layer.setStyle(defaultMapStyle));
  }

  document.getElementById("round-indicator").textContent = `#${TODAY_NUM} • Round ${currentRound + 1} / ${gameTowns.length}`;

  const irishEl = document.getElementById("town-irish");
  const englishEl = document.getElementById("town-name");

  if (town.irish && town.irish.toLowerCase() !== town.name.toLowerCase()) {
    irishEl.textContent = town.irish;
    irishEl.style.display = "block";
  } else {
    irishEl.style.display = "none";
  }
  englishEl.textContent = town.name.toUpperCase();

  document.getElementById("fact-1").textContent = `💡 ${town.facts[0]}`;
  document.getElementById("result-modal").classList.add("hidden");
  document.getElementById("next-btn").classList.add("hidden");

  const guessBtn = document.getElementById("guess-btn");
  guessBtn.classList.remove("hidden");
  guessBtn.disabled = true;
  guessBtn.textContent = window.matchMedia("(pointer: coarse)").matches
    ? "Tap map to drop a pin"
    : "Click map to drop a pin";

  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.add("hidden");
  hintDisplay.innerHTML = "";

  const btn2 = document.getElementById("hint-fact2");
  const btn3 = document.getElementById("hint-fact3");
  btn2.disabled = false;
  btn2.querySelector(".hint-cost").textContent = "-200";
  btn3.disabled = false;
  btn3.querySelector(".hint-cost").textContent = "-500";

  if (userPin) map.removeLayer(userPin);
  if (targetPin) map.removeLayer(targetPin);
  if (distanceLine) map.removeLayer(distanceLine);
  if (distanceLineGlow) map.removeLayer(distanceLineGlow);
  if (distanceTooltip) map.removeLayer(distanceTooltip);
  userPin = null;
  targetPin = null;
  distanceLine = null;
  distanceLineGlow = null;
  distanceTooltip = null;

  map.setView([53.4, -7.9], 7);
}

// 4. Progressive 3-Fact Hints
function useHint(tier) {
  if (roundSubmitted) return;
  const town = gameTowns[currentRound];
  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.remove("hidden");

  if (tier === 2) {
    hintPenalty += 200;
    const btn2 = document.getElementById("hint-fact2");
    btn2.disabled = true;
    btn2.querySelector(".hint-cost").textContent = "✓";

    hintDisplay.innerHTML += `
      <div class="hint-pill-item">
        <span class="hint-pill-tag">Province Clue</span>
        <span>${town.facts[1]}</span>
      </div>
    `;
  } else if (tier === 3) {
    hintPenalty += 500;
    const btn3 = document.getElementById("hint-fact3");
    btn3.disabled = true;
    btn3.querySelector(".hint-cost").textContent = "✓";
    highlightCountyOnMap(town.county, "#f59e0b");

    hintDisplay.innerHTML += `
      <div class="hint-pill-item">
        <span class="hint-pill-tag">County</span>
        <span>${town.facts[2]}</span>
      </div>
    `;
  }
}

// Bilingual Rank Tiers
const REVEAL_TIERS = [
  { maxKm: 2, label: "SPOT ON — Ar Fheabhas!" },
  { maxKm: 15, label: "Same Parish — Go Hiontach!" },
  { maxKm: 40, label: "Down the Road — Ceart Go Leor" },
  { maxKm: 100, label: "Wrong County — Ó Mo Dhia!" },
  { maxKm: Infinity, label: "Lost in the Bog — Cá Bhfuil Tú?!" }
];

function getTierIndexForDistance(km) {
  return REVEAL_TIERS.findIndex((t) => km <= t.maxKm);
}

function getResultViewportPadding() {
  const isMobile = window.innerWidth <= 640;
  if (isMobile) {
    return {
      topLeft: L.point(44, 96),
      bottomRight: L.point(44, 215)
    };
  }
  return {
    topLeft: L.point(80, 140),
    bottomRight: L.point(430, 80)
  };
}

function calculateRoundScore(distanceKm, hintPenalty) {
  const BULLSEYE_KM = 2.0;
  if (distanceKm <= BULLSEYE_KM) {
    return Math.max(0, 2000 - hintPenalty);
  }
  const adjustedKm = distanceKm - BULLSEYE_KM;
  const rawScore = Math.round(2000 * Math.exp(-adjustedKm / 75));
  return Math.max(0, rawScore - hintPenalty);
}

// 6. Submit Guess & Run Smooth Frame -> Line-Draw Sequence
function submitGuess() {
  if (!userPin || roundSubmitted) return;
  roundSubmitted = true;

  document.body.classList.add("is-animating-result");
  document.body.classList.remove("result-complete");

  const town = gameTowns[currentRound];
  const guessCoords = userPin.getLatLng();
  const targetLatLng = new L.LatLng(town.lat, town.lng);

  const distanceMeters = guessCoords.distanceTo(targetLatLng);
  const distanceKm = distanceMeters / 1000;

  const finalRoundScore = calculateRoundScore(distanceKm, hintPenalty);
  const earnedTierIdx = getTierIndexForDistance(distanceKm);

  // Record & persist immediately so refreshing mid-game can't replay this round
  roundHistory.push({
    name: town.name,
    county: town.county,
    distance: distanceKm,
    score: finalRoundScore,
    guessLat: guessCoords.lat,
    guessLng: guessCoords.lng,
    targetLat: town.lat,
    targetLng: town.lng
  });
  totalScore += finalRoundScore;
  const isFinalRound = roundHistory.length >= gameTowns.length;
  saveDailyProgress(isFinalRound);

  const pad = getResultViewportPadding();
  const minContextBounds = guessCoords.toBounds(25000);
  const pinBounds = L.latLngBounds([guessCoords, targetLatLng]).extend(minContextBounds);
  const endZoom = Math.min(
    9.5,
    map.getBoundsZoom(pinBounds, false, pad.topLeft.add(pad.bottomRight))
  );

  let animFrameId = null;
  let completed = false;
  let readyForNext = false;
  let pointerDownPos = null;
  let lineTipMarker = null;

  map.fitBounds(pinBounds, {
    paddingTopLeft: pad.topLeft,
    paddingBottomRight: pad.bottomRight,
    maxZoom: endZoom,
    animate: true,
    duration: 0.65
  });

  highlightCountyOnMap(town.county, "#f59e0b");
  targetPin = L.marker(targetLatLng, { icon: targetIcon })
    .addTo(map)
    .bindPopup(`<b>${town.name}</b> (${town.county})`);

  const modal = document.getElementById("result-modal");
  const roundLabel = document.getElementById("result-round-label");
  const tierBadge = document.getElementById("tier-badge");
  const tierStrike = document.getElementById("tier-strike");
  const scoreBox = document.getElementById("rolling-score-box");
  const scoreNum = document.getElementById("rolling-score");
  const signDistance = document.getElementById("sign-distance");
  const signIrish = document.getElementById("sign-irish");
  const signEnglish = document.getElementById("sign-english");
  const detailsEl = document.getElementById("result-details");
  const skipHintEl = document.getElementById("skip-hint");

  modal.classList.remove("hidden");
  skipHintEl.innerHTML = `Tap anywhere<span class="desktop-only-hint"> or press Space</span> to skip`;
  skipHintEl.classList.remove("hidden");

  roundLabel.textContent = `ROUND ${currentRound + 1} RESULT`;
  signEnglish.textContent = town.name.toUpperCase();
  if (town.irish && town.irish.toLowerCase() !== town.name.toLowerCase()) {
    signIrish.textContent = town.irish;
    signIrish.style.display = "block";
  } else {
    signIrish.style.display = "none";
  }

  let activeTierIdx = 0;
  let isSlashing = false;
  tierBadge.className = "tier-badge";
  tierBadge.textContent = REVEAL_TIERS[0].label;
  tierStrike.className = "tier-strike";

  scoreBox.className = "score-tile";
  scoreNum.textContent = "0";
  scoreNum.style.color = "#fb7185";
  signDistance.textContent = "0.0 km";
  detailsEl.innerHTML = `Measuring route to ${town.name}...`;

  const lineRenderer = L.svg();

  distanceLineGlow = L.polyline([guessCoords, guessCoords], {
    renderer: lineRenderer,
    color: "#10b981",
    weight: 8,
    opacity: 0.4,
    lineCap: "round",
    interactive: false
  }).addTo(map);

  distanceLine = L.polyline([guessCoords, guessCoords], {
    renderer: lineRenderer,
    color: "#fbbf24",
    weight: 3.4,
    opacity: 0.98,
    dashArray: "7, 7",
    lineCap: "round",
    interactive: false
  }).addTo(map);

  lineTipMarker = L.circleMarker(guessCoords, {
    renderer: lineRenderer,
    radius: 5,
    color: "#ffffff",
    weight: 2,
    fillColor: "#fbbf24",
    fillOpacity: 1,
    interactive: false
  }).addTo(map);

  const CAMERA_SETTLE_MS = 450;
  const DRAW_DURATION = 2200;
  const startTime = performance.now() + CAMERA_SETTLE_MS;

  function updateScoreColor(currentPts) {
    if (currentPts >= 1400) {
      scoreNum.style.color = "#34d399";
    } else if (currentPts >= 600) {
      scoreNum.style.color = "#fbbf24";
    } else {
      scoreNum.style.color = "#fb7185";
    }
  }

  function advanceTierCascade(targetIdx) {
    if (isSlashing || activeTierIdx >= targetIdx) return;
    isSlashing = true;

    tierBadge.classList.add("eliminated");
    tierStrike.classList.remove("slashing");
    void tierStrike.offsetWidth;
    tierStrike.classList.add("slashing");

    setTimeout(() => {
      if (completed) return;
      activeTierIdx++;
      tierStrike.classList.remove("slashing");
      tierBadge.classList.remove("eliminated");
      tierBadge.textContent = REVEAL_TIERS[activeTierIdx].label;
      isSlashing = false;

      if (activeTierIdx < targetIdx) {
        advanceTierCascade(targetIdx);
      }
    }, 220);
  }

  function finishReveal() {
    if (completed) return;
    completed = true;
    if (animFrameId) cancelAnimationFrame(animFrameId);

    map.stop();

    if (lineTipMarker) {
      map.removeLayer(lineTipMarker);
      lineTipMarker = null;
    }
    distanceLineGlow.setLatLngs([guessCoords, targetLatLng]);
    distanceLine.setLatLngs([guessCoords, targetLatLng]);

    tierStrike.classList.remove("slashing");
    tierBadge.className = "tier-badge landed";
    tierBadge.textContent = REVEAL_TIERS[earnedTierIdx].label;

    scoreBox.className = "score-tile pop-land";
    scoreNum.textContent = finalRoundScore.toLocaleString();
    updateScoreColor(finalRoundScore);
    signDistance.textContent =
      distanceKm < 1 ? `${distanceMeters.toFixed(0)} m` : `${distanceKm.toFixed(1)} km`;

    const isLastRound = currentRound === gameTowns.length - 1;
    skipHintEl.innerHTML = isLastRound
      ? `Tap anywhere<span class="desktop-only-hint"> or press Space</span> to see final score`
      : `Tap anywhere<span class="desktop-only-hint"> or press Space</span> for next place →`;
    skipHintEl.classList.remove("hidden");

    document.getElementById("total-score").textContent = totalScore.toLocaleString();

    const midLat = (guessCoords.lat + targetLatLng.lat) / 2;
    const midLng = (guessCoords.lng + targetLatLng.lng) / 2;
    distanceTooltip = L.marker([midLat, midLng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="distance-pill">${
          distanceKm < 1 ? distanceMeters.toFixed(0) + " m" : distanceKm.toFixed(1) + " km"
        }</div>`,
        iconSize: new L.Point(80, 24),
        iconAnchor: new L.Point(40, 42)
      })
    }).addTo(map);

    const quipText = getPininDistanceReaction(distanceKm);
    detailsEl.innerHTML = `
      <strong>${town.name}</strong> is in <strong>${town.county}</strong> (${distanceKm.toFixed(1)} km away)
      ${hintPenalty > 0 ? `<br><small>Includes -${hintPenalty.toLocaleString()} pt hint penalty</small>` : ""}
      <div style="margin-top:8px; padding:7px 10px; border-radius:10px; background:rgba(15,23,42,0.8); border:1px solid rgba(251,191,36,0.38); color:#fef3c7; font-size:0.8rem; font-weight:600; display:flex; align-items:center; justify-content:center; gap:6px;">
        <img src="favicon.png" alt="Pinín" style="width:20px; height:20px; object-fit:contain; flex-shrink:0;" />
        <span>"${quipText}"</span>
      </div>
    `;

    document.body.classList.add("result-complete");

    const finalPad = getResultViewportPadding();
    map.fitBounds(pinBounds, {
      paddingTopLeft: finalPad.topLeft,
      paddingBottomRight: finalPad.bottomRight,
      maxZoom: endZoom,
      animate: false
    });

    setTimeout(() => {
      readyForNext = true;
    }, 250);
  }

  function onPointerDown(e) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }

  function onPointerUp(e) {
    if (!pointerDownPos) return;
    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;

    if (moved > 10) return;

    if (!completed) {
      e.preventDefault();
      e.stopPropagation();
      finishReveal();
    } else if (readyForNext) {
      e.preventDefault();
      e.stopPropagation();
      cleanupAdvanceListeners();
      nextRound();
    }
  }

  function onAdvanceKey(e) {
    if (e.code !== "Space" && e.code !== "Enter") return;
    e.preventDefault();

    if (!completed) {
      finishReveal();
    } else if (readyForNext) {
      cleanupAdvanceListeners();
      nextRound();
    }
  }

  function cleanupAdvanceListeners() {
    document.removeEventListener("keydown", onAdvanceKey);
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointerup", onPointerUp, true);
  }

  setTimeout(() => {
    document.addEventListener("keydown", onAdvanceKey);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
  }, 120);

  function animateRoute(now) {
    if (completed) return;

    if (now < startTime) {
      animFrameId = requestAnimationFrame(animateRoute);
      return;
    }

    const elapsed = now - startTime;
    const linearProgress = Math.min(elapsed / DRAW_DURATION, 1);
    const easedProgress =
      linearProgress < 0.5
        ? 4 * Math.pow(linearProgress, 3)
        : 1 - Math.pow(-2 * linearProgress + 2, 3) / 2;

    const currentLat = guessCoords.lat + (targetLatLng.lat - guessCoords.lat) * easedProgress;
    const currentLng = guessCoords.lng + (targetLatLng.lng - guessCoords.lng) * easedProgress;
    const currentPoint = new L.LatLng(currentLat, currentLng);

    distanceLineGlow.setLatLngs([guessCoords, currentPoint]);
    distanceLine.setLatLngs([guessCoords, currentPoint]);
    if (lineTipMarker) lineTipMarker.setLatLng(currentPoint);

    const liveScore = Math.max(0, Math.round(finalRoundScore * easedProgress));
    const liveKm = Math.max(0, distanceKm * easedProgress);
    scoreNum.textContent = liveScore.toLocaleString();
    updateScoreColor(liveScore);
    signDistance.textContent = `${liveKm.toFixed(1)} km`;

    const waveTierIdx = Math.min(getTierIndexForDistance(liveKm), earnedTierIdx);
    if (waveTierIdx > activeTierIdx) {
      advanceTierCascade(waveTierIdx);
    }

    if (linearProgress < 1) {
      animFrameId = requestAnimationFrame(animateRoute);
    } else {
      finishReveal();
    }
  }

  animFrameId = requestAnimationFrame(animateRoute);
}

// 7. Advance Round or Show Daily Final Scorecard
function nextRound() {
  currentRound++;
  if (currentRound < gameTowns.length) {
    loadRound();
  } else {
    showFinalScorecard(false);
  }
}

function startMidnightCountdown() {
  const timerEl = document.getElementById("midnight-countdown");
  if (!timerEl) return;

  if (countdownInterval) clearInterval(countdownInterval);

  function updateClock() {
    const now = new Date();
    const dublinNow = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Dublin" }));
    const tomorrow = new Date(dublinNow);
    tomorrow.setHours(24, 0, 0, 0);
    const diff = Math.max(0, tomorrow - dublinNow);

    const hrs = String(Math.floor(diff / 3600000)).padStart(2, "0");
    const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
    const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
    timerEl.textContent = `${hrs}:${mins}:${secs}`;
  }

  updateClock();
  countdownInterval = setInterval(updateClock, 1000);
}

function showFinalScorecard(alreadyCompletedToday = false) {
  document.body.classList.remove("is-animating-result", "result-complete");
  document.getElementById("result-modal").classList.add("hidden");
  document.getElementById("final-score-display").textContent = `${totalScore.toLocaleString()} / 10,000`;

  const stats = getStreakStats();
  let rank = "Lost in the Bog";
  if (totalScore >= 9200) rank = "Taoiseach of Townlands";
  else if (totalScore >= 7500) rank = "True Gael Navigator";
  else if (totalScore >= 5500) rank = "Cross-Country Regular";
  else if (totalScore >= 3000) rank = "Sunday Driver";

  document.getElementById("final-rank-text").textContent =
    `Daily #${TODAY_NUM} • ${rank} • Streak: ${stats.streak}🔥`;

  const breakdownEl = document.getElementById("round-breakdown");
  breakdownEl.innerHTML = roundHistory
    .map(
      (r) => `
      <div class="breakdown-row">
        <div>
          <div class="breakdown-town">${r.name}</div>
          <div class="breakdown-meta">${r.county} • ${r.distance.toFixed(1)} km off</div>
        </div>
        <div class="breakdown-pts">${r.score.toLocaleString()} pts</div>
      </div>
    `
    )
    .join("");

    const actionsEl = document.querySelector(".gameover-actions");
  if (actionsEl) {
    actionsEl.innerHTML = `
      <div style="text-align:center; padding:8px 12px; border-radius:12px; background:rgba(30,41,59,0.75); border:1px solid rgba(255,255,255,0.1); margin-bottom:4px;">
        <span style="display:block; font-size:0.65rem; font-weight:800; letter-spacing:1.5px; color:#94a3b8;">NEXT DAILY CHALLENGE IN</span>
        <span id="midnight-countdown" style="font-size:1.25rem; font-weight:800; color:#34d399; font-variant-numeric:tabular-nums;">--:--:--</span>
      </div>
      <button id="share-image-btn" class="primary-btn" onclick="shareEndGameScoreImage(this)">
        Share Score Image
      </button>
      <div style="display:flex; gap:8px; width:100%;">
        <button id="share-btn" class="secondary-btn" style="flex:1;" onclick="shareResults()">
          Copy Text
        </button>
        <a href="index.html" class="secondary-btn" style="flex:1; text-decoration:none; display:flex; align-items:center; justify-content:center;">
          Back to Home
        </a>
      </div>
    `;
    startMidnightCountdown();
  }

  document.getElementById("gameover-modal").classList.remove("hidden");
}

function shareResults() {
  const emojis = roundHistory
    .map((r) => {
      if (r.score >= 1750) return "🟩";
      if (r.score >= 1200) return "🟨";
      if (r.score >= 600) return "🟧";
      return "🟥";
    })
    .join("");

  const homeUrl = window.location.href.replace(/play\.html.*$/i, "index.html");
  const shareText = `Pinín #${TODAY_NUM} — ${totalScore.toLocaleString()}/10,000\n${emojis}\nPlay today's challenge: ${homeUrl}`;

  navigator.clipboard.writeText(shareText).then(() => {
    document.getElementById("share-btn").textContent = "Copied!";
  });
}

function drawCardRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadEndCardMascot() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "mascot.png";
  });
}

async function shareEndGameScoreImage(btnEl) {
  if (isGeneratingEndCard || roundHistory.length === 0) return;

  isGeneratingEndCard = true;
  const prevLabel = btnEl ? btnEl.textContent : "";
  if (btnEl) btnEl.textContent = "Generating...";

  try {
    const mascotImg = await loadEndCardMascot();
    const W = 720;
    const H = 900;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // 1. Deep Ocean Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#162436");
    bgGrad.addColorStop(1, "#090f17");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(52, 211, 153, 0.05)";
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 45) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
    for (let gy = 0; gy < H; gy += 45) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }

    // 2. Outer Glass Card Frame
    drawCardRoundedRect(ctx, 32, 32, W - 64, H - 64, 28);
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Header: Pinín Mascot + Irish Road-Sign Badge Side-by-Side
    const signX = mascotImg ? 250 : 200;
    const signW = 290;
    drawCardRoundedRect(ctx, signX, 64, signW, 66, 15);
    const signGrad = ctx.createLinearGradient(0, 64, 0, 130);
    signGrad.addColorStop(0, "#059669");
    signGrad.addColorStop(1, "#064e3b");
    ctx.fillStyle = signGrad;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.8;
    ctx.stroke();

    if (mascotImg) {
      ctx.save();
      ctx.shadowColor = "rgba(16, 185, 129, 0.45)";
      ctx.shadowBlur = 16;
      ctx.drawImage(mascotImg, 146, 48, 94, 94);
      ctx.restore();
    }

    ctx.font = "900 30px -apple-system, BlinkMacSystemFont, sans-serif";
    const logoText = "PINÍN";
    const textW = ctx.measureText(logoText).width;
    const pinW = 20;
    const gap = 11;
    const groupStartX = signX + (signW - (pinW + gap + textW)) / 2;

    const pinX = groupStartX + pinW / 2;
    const pinY = 92;
    ctx.save();
    ctx.fillStyle = "#fbbf24";
    ctx.strokeStyle = "#090f17";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pinX, pinY, 10, Math.PI * 0.85, Math.PI * 0.15, false);
    ctx.lineTo(pinX, pinY + 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#064e3b";
    ctx.beginPath();
    ctx.arc(pinX, pinY, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(logoText, groupStartX + pinW + gap, 108);

    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`Daily #${TODAY_NUM}  •  ${TODAY_STR}`, W / 2, 168);

    ctx.fillStyle = "#34d399";
    ctx.font = "900 74px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(Number(totalScore).toLocaleString(), W / 2, 250);

    ctx.fillStyle = "#64748b";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("OUT OF 10,000 POINTS", W / 2, 280);

    let rankTitle = "Lost in the Bog";
    if (totalScore >= 9200) rankTitle = "Taoiseach of Townlands";
    else if (totalScore >= 7500) rankTitle = "True Gael Navigator";
    else if (totalScore >= 5500) rankTitle = "Cross-Country Regular";
    else if (totalScore >= 3000) rankTitle = "Sunday Driver";

    drawCardRoundedRect(ctx, 180, 300, 360, 42, 21);
    ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.font = "800 20px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(rankTitle, W / 2, 328);

    // 5. Modern Glassmorphic Round Rows & Theme-Matched Tier Tiles
    let totalKm = 0;
    roundHistory.forEach((r, idx) => {
      const rowY = 370 + idx * 80;
      const score = Number(r.score) || 0;
      const dist = Number(r.distance) || 0;
      totalKm += dist;

      let accent = "#fb7185";
      let tileBg = "rgba(225, 29, 72, 0.18)";
      let tileBorder = "rgba(251, 113, 133, 0.55)";
      if (score >= 1750) {
        accent = "#34d399";
        tileBg = "rgba(16, 185, 129, 0.2)";
        tileBorder = "rgba(52, 211, 153, 0.6)";
      } else if (score >= 1200) {
        accent = "#fbbf24";
        tileBg = "rgba(251, 191, 36, 0.18)";
        tileBorder = "rgba(251, 191, 36, 0.55)";
      } else if (score >= 600) {
        accent = "#f59e0b";
        tileBg = "rgba(217, 119, 6, 0.18)";
        tileBorder = "rgba(245, 158, 11, 0.55)";
      }

      drawCardRoundedRect(ctx, 60, rowY, W - 120, 68, 15);
      ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      drawCardRoundedRect(ctx, 76, rowY + 15, 38, 38, 11);
      ctx.fillStyle = tileBg;
      ctx.fill();
      ctx.strokeStyle = tileBorder;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = accent;
      ctx.font = "900 18px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(`${idx + 1}`, 95, rowY + 40);

      const rawPlace = String(r.name || `Round ${idx + 1}`);
      const placeName = rawPlace.length > 26 ? `${rawPlace.slice(0, 24)}…` : rawPlace;
      const countyLabel = r.county ? `Co. ${r.county}` : "";

      ctx.textAlign = "left";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "800 20px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(placeName, 128, rowY + 32);

      ctx.fillStyle = "#94a3b8";
      ctx.font = "600 15px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(countyLabel, 128, rowY + 53);

      ctx.textAlign = "right";
      ctx.fillStyle = accent;
      ctx.font = "800 21px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(`${score.toLocaleString()} pts`, W - 78, rowY + 32);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 15px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(`${dist.toFixed(1)} km off`, W - 78, rowY + 53);
    });

    const avgKm = roundHistory.length > 0 ? (totalKm / roundHistory.length).toFixed(1) : "0.0";
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`Total Error: ${totalKm.toFixed(1)} km  •  Avg: ${avgKm} km / round`, W / 2, 808);

    ctx.fillStyle = "#34d399";
    ctx.font = "800 17px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Play today's challenge at Pinín", W / 2, 838);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;

    const fileName = `pinin-daily-${TODAY_NUM}.png`;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile && navigator.canShare) {
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Pinín Daily #${TODAY_NUM}`,
            text: `Pinín #${TODAY_NUM} — ${Number(totalScore).toLocaleString()}/10,000`
          });
        } catch (err) {}
        return;
      }
    }

    if (navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob })
        ]);
        if (btnEl) {
          btnEl.textContent = "Image Copied! (Paste Anywhere)";
          setTimeout(() => {
            btnEl.textContent = prevLabel;
          }, 2400);
        }
        return;
      } catch (clipErr) {}
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (btnEl) {
      btnEl.textContent = "Image Saved!";
      setTimeout(() => {
        btnEl.textContent = prevLabel;
      }, 2000);
    }
  } finally {
    if (btnEl && btnEl.textContent === "Generating...") {
      btnEl.textContent = prevLabel;
    }
    setTimeout(() => {
      isGeneratingEndCard = false;
    }, 600);
  }
}
