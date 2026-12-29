// Game State
let allTowns = [];
let gameTowns = [];
let roundHistory = [];
let currentRound = 0;
let totalScore = 0;
let hintPenalty = 0;
let userPin = null;
let targetPin = null;
let distanceLine = null;
let shockwaveCircle = null;
let distanceTooltip = null;
let roundSubmitted = false;
let irelandLayer = null;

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
  fillColor: "#15803d", // Rich emerald green
  fillOpacity: 0.92,
  color: "#052e16",     // Crisp deep forest county borders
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

    startNewGame();
  })
  .catch((err) => {
    console.error("Error loading map or town files:", err);
    document.getElementById("town-name").textContent = "Error loading files";
  });

// Start a 5-Round Game
function startNewGame() {
  const shuffled = [...allTowns].sort(() => 0.5 - Math.random());
  gameTowns = shuffled.slice(0, 5);
  roundHistory = [];
  currentRound = 0;
  totalScore = 0;
  document.body.classList.remove("is-animating-result", "result-complete");
  document.getElementById("total-score").textContent = "0";
  document.getElementById("gameover-modal").classList.add("hidden");
  loadRound();
}

// Listen for Map Clicks
map.on("click", (e) => {
  if (roundSubmitted || gameTowns.length === 0) return;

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

  // Restore full gameplay UI (top sign, clues, hints, guess button)
  document.body.classList.remove("is-animating-result", "result-complete");

  // Reset County Highlight Styles
  if (irelandLayer) {
    irelandLayer.eachLayer((layer) => layer.setStyle(defaultMapStyle));
  }

  // Reset UI & Update Bilingual Road Sign + Free Fact 1
  document.getElementById("round-indicator").textContent = `Round ${currentRound + 1} / ${gameTowns.length}`;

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

  // Re-enable Fact 2 & Fact 3 buttons
  document.querySelectorAll(".hint-btn").forEach((btn) => (btn.disabled = false));

  // Clear previous map markers, lines, and pulse layers
  if (userPin) map.removeLayer(userPin);
  if (targetPin) map.removeLayer(targetPin);
  if (distanceLine) map.removeLayer(distanceLine);
  if (shockwaveCircle) map.removeLayer(shockwaveCircle);
  if (distanceTooltip) map.removeLayer(distanceTooltip);
  userPin = null;
  targetPin = null;
  distanceLine = null;
  shockwaveCircle = null;
  distanceTooltip = null;

  map.setView([53.4, -7.9], 7);
}

// 4. Progressive 3-Fact Hints (Fact 1 = Free, Fact 2 = -200, Fact 3 = -500)
function useHint(tier) {
  if (roundSubmitted) return;
  const town = gameTowns[currentRound];
  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.remove("hidden");

  let text = "";
  if (tier === 2) {
    hintPenalty += 200;
    text = `<strong>Fact 2:</strong> ${town.facts[1]}`;
    document.getElementById("hint-fact2").disabled = true;
  } else if (tier === 3) {
    hintPenalty += 500;
    text = `<strong>Fact 3:</strong> ${town.facts[2]}`;
    document.getElementById("hint-fact3").disabled = true;
    highlightCountyOnMap(town.county, "#f59e0b");
  }

  hintDisplay.innerHTML += `<div>${text}</div>`;
}

// 5. Haversine Distance Calculation (in km)
function getDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// Bilingual Rank Tiers (Ordered Highest -> Lowest)
const REVEAL_TIERS = [
  { maxKm: 2, label: "BAILTE — Ar Fheabhas!" },
  { maxKm: 15, label: "Same Parish — Go Hiontach!" },
  { maxKm: 40, label: "Down the Road — Ceart Go Leor" },
  { maxKm: 100, label: "Wrong County — Ó Mo Dhia!" },
  { maxKm: Infinity, label: "Lost in the Bog — Cá Bhfuil Tú?!" }
];

function getTierIndexForDistance(km) {
  return REVEAL_TIERS.findIndex((t) => km <= t.maxKm);
}

// Responsive viewport padding so pins & radar stay clear of the result card
function getResultViewportPadding() {
  const isMobile = window.innerWidth <= 640;
  if (isMobile) {
    return {
      topLeft: L.point(36, 92),
      bottomRight: L.point(36, 215)
    };
  }
  return {
    topLeft: L.point(80, 140),
    bottomRight: L.point(430, 80)
  };
}

// Scoring helper: <= 2.0 km = full 2,000 pts (minus hints)
function calculateRoundScore(distanceKm, hintPenalty) {
  const BULLSEYE_KM = 2.0;
  if (distanceKm <= BULLSEYE_KM) {
    return Math.max(0, 2000 - hintPenalty);
  }
  const adjustedKm = distanceKm - BULLSEYE_KM;
  const rawScore = Math.round(2000 * Math.exp(-adjustedKm / 75));
  return Math.max(0, rawScore - hintPenalty);
}

// 6. Submit Guess & Run 5s Zoom-In + Circle Fade-In Sequence
function submitGuess() {
  if (!userPin || roundSubmitted) return;
  roundSubmitted = true;

  // Hide target sign, clues, hints, and bottom bar while scorecard is active
  document.body.classList.add("is-animating-result");
  document.body.classList.remove("result-complete");

  const town = gameTowns[currentRound];
  const guessCoords = userPin.getLatLng();
  const targetLatLng = new L.LatLng(town.lat, town.lng);

  // Exact geodesic distance in meters & kilometers
  const distanceMeters = guessCoords.distanceTo(targetLatLng);
  const distanceKm = distanceMeters / 1000;

  // High-Score Formula: <= 2.0 km = 2,000 pts, minus distance decay & hint penalties
  const finalRoundScore = calculateRoundScore(distanceKm, hintPenalty);
  const earnedTierIdx = getTierIndexForDistance(distanceKm);

  // Record round for final scorecard
  roundHistory.push({
    name: town.name,
    county: town.county,
    distance: distanceKm,
    score: finalRoundScore
  });

  // Pre-calculate target bounds & zoom accounting for bottom scorecard on mobile
  const pad = getResultViewportPadding();
  const fullCircleBounds = guessCoords.toBounds(Math.max(distanceMeters * 2, 1200));
  const combinedBounds = fullCircleBounds.extend(targetLatLng);
  const endZoom = Math.min(
    12.5,
    map.getBoundsZoom(combinedBounds, false, pad.topLeft.add(pad.bottomRight))
  );
  const startZoom = Math.min(6.8, endZoom - 0.5);

  let animFrameId = null;
  let completed = false;
  let readyForNext = false;
  let pointerDownPos = null;

  // Start zoomed OUT showing all of Ireland + player's pin, then smoothly zoom IN
  map.setView([53.4, -7.9], startZoom, { animate: false });
  setTimeout(() => {
    if (!completed) {
      map.flyTo(guessCoords, endZoom, { duration: 4.6, easeLinearity: 0.35 });
    }
  }, 60);

  // Prepare UI Reveal Card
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

  // Populate Round Header & Fingerpost Town Names
  roundLabel.textContent = `ROUND ${currentRound + 1} RESULT`;
  signEnglish.textContent = town.name.toUpperCase();
  if (town.irish && town.irish.toLowerCase() !== town.name.toLowerCase()) {
    signIrish.textContent = town.irish;
    signIrish.style.display = "block";
  } else {
    signIrish.style.display = "none";
  }

  // Reset classes for fresh round (start cleanly at 0)
  let activeTierIdx = 0;
  let isSlashing = false;
  tierBadge.className = "tier-badge";
  tierBadge.textContent = REVEAL_TIERS[0].label;
  tierStrike.className = "tier-strike";

  scoreBox.className = "score-tile";
  scoreNum.textContent = "0";
  scoreNum.style.color = "#f87171";
  signDistance.textContent = "0.0 km";
  detailsEl.innerHTML = `Locating ${town.name}...`;

  // Create full-radius emerald circle at opacity 0 (fades into view during zoom-in)
  shockwaveCircle = L.circle(guessCoords, {
    radius: distanceMeters,
    color: "#34d399",
    weight: 2.5,
    opacity: 0,
    fillColor: "#10b981",
    fillOpacity: 0,
    dashArray: "6, 6",
    interactive: false
  }).addTo(map);

  const DURATION = 5000;
  const startTime = performance.now();

  function updateScoreColor(currentPts) {
    if (currentPts >= 1400) {
      scoreNum.style.color = "#34d399"; // Emerald green
    } else if (currentPts >= 600) {
      scoreNum.style.color = "#fbbf24"; // Warm gold
    } else {
      scoreNum.style.color = "#f87171"; // Coral red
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
    }, 280);
  }

  function finishReveal() {
    if (completed) return;
    completed = true;
    if (animFrameId) cancelAnimationFrame(animFrameId);

    map.stop();

    // Lock circle to full crisp emerald road-sign styling
    shockwaveCircle.setStyle({
      color: "#34d399",
      weight: 2.5,
      opacity: 0.9,
      fillColor: "#10b981",
      fillOpacity: 0.08,
      dashArray: "6, 6"
    });

    tierStrike.classList.remove("slashing");
    tierBadge.className = "tier-badge landed";
    tierBadge.textContent = REVEAL_TIERS[earnedTierIdx].label;

    scoreBox.className = "score-tile pop-land";
    scoreNum.textContent = finalRoundScore.toLocaleString();
    updateScoreColor(finalRoundScore);
    signDistance.textContent =
      distanceKm < 1 ? `${distanceMeters.toFixed(0)} m` : `${distanceKm.toFixed(1)} km`;

    // Swap prompt inside scorecard to "Tap anywhere to continue"
    const isLastRound = currentRound === gameTowns.length - 1;
    skipHintEl.innerHTML = isLastRound
      ? `Tap anywhere<span class="desktop-only-hint"> or press Space</span> to see final score`
      : `Tap anywhere<span class="desktop-only-hint"> or press Space</span> for next town →`;
    skipHintEl.classList.remove("hidden");

    totalScore += finalRoundScore;
    document.getElementById("total-score").textContent = totalScore.toLocaleString();

    // Highlight target county in warm gold
    highlightCountyOnMap(town.county, "#f59e0b");

    // Drop target pin
    targetPin = L.marker(targetLatLng, { icon: targetIcon })
      .addTo(map)
      .bindPopup(`<b>${town.name}</b> (${town.county})`);

    // Draw themed warm-gold dashed connecting line matching the road sign theme
    distanceLine = L.polyline([guessCoords, targetLatLng], {
      color: "#fbbf24",
      weight: 3,
      opacity: 0.9,
      dashArray: "6, 8"
    }).addTo(map);

    // Place themed distance pill offset ABOVE the midpoint so short pins stay clear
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

    detailsEl.innerHTML = `
      <strong>${town.name}</strong> is in <strong>${town.county}</strong> (${distanceKm.toFixed(1)} km away)
      ${hintPenalty > 0 ? `<br><small>Includes -${hintPenalty.toLocaleString()} pt hint penalty</small>` : ""}
    `;

    document.body.classList.add("result-complete");

    // Frame both pins cleanly above the bottom-docked scorecard
    const finalPad = getResultViewportPadding();
    map.fitBounds(combinedBounds, {
      paddingTopLeft: finalPad.topLeft,
      paddingBottomRight: finalPad.bottomRight,
      maxZoom: 12.5,
      animate: true,
      duration: 0.35
    });

    // Brief 250ms debounce so a skip-tap doesn't immediately jump to the next round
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

    // Ignore drags/pans so players can still inspect the map freely
    if (moved > 10) return;

    if (!completed) {
      finishReveal();
    } else if (readyForNext) {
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
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("pointerup", onPointerUp);
  }

  setTimeout(() => {
    document.addEventListener("keydown", onAdvanceKey);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
  }, 120);

  // 60fps Animation Loop (Fade-In Circle + Score/Distance Roll Up)
  function animateWave(now) {
    if (completed) return;

    const elapsed = now - startTime;
    const linearProgress = Math.min(elapsed / DURATION, 1);
    const easedProgress = 1 - Math.pow(1 - linearProgress, 2);

    // 1. Smoothly fade in the full-radius circle during the second half of zoom-in
    const fadeProgress = Math.max(0, (linearProgress - 0.25) / 0.75);
    shockwaveCircle.setStyle({
      opacity: 0.9 * fadeProgress,
      fillOpacity: 0.08 * fadeProgress
    });

    // 2. Roll up live score & live fingerpost distance (clamped >= 0)
    const liveScore = Math.max(0, Math.round(finalRoundScore * easedProgress));
    const liveKm = Math.max(0, distanceKm * easedProgress);
    scoreNum.textContent = liveScore.toLocaleString();
    updateScoreColor(liveScore);
    signDistance.textContent = `${liveKm.toFixed(1)} km`;

    // 3. Trigger red strikethrough cascade as distance rolls up
    const waveTierIdx = Math.min(getTierIndexForDistance(liveKm), earnedTierIdx);
    if (waveTierIdx > activeTierIdx) {
      advanceTierCascade(waveTierIdx);
    }

    if (linearProgress < 1) {
      animFrameId = requestAnimationFrame(animateWave);
    } else {
      finishReveal();
    }
  }

  animFrameId = requestAnimationFrame(animateWave);
}

// 7. Advance Round or Show Final Scorecard (Up to 10,000 pts)
function nextRound() {
  currentRound++;
  if (currentRound < gameTowns.length) {
    loadRound();
  } else {
    showFinalScorecard();
  }
}

function showFinalScorecard() {
  document.body.classList.remove("is-animating-result", "result-complete");
  document.getElementById("result-modal").classList.add("hidden");
  document.getElementById("final-score-display").textContent = `${totalScore.toLocaleString()} / 10,000`;

  let rank = "Lost in the Bog";
  if (totalScore >= 9200) rank = "Taoiseach of Townlands";
  else if (totalScore >= 7500) rank = "True Gael Navigator";
  else if (totalScore >= 5500) rank = "Cross-Country Regular";
  else if (totalScore >= 3000) rank = "Sunday Driver";

  document.getElementById("final-rank-text").textContent = rank;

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

  const shareBtn = document.getElementById("share-btn");
  shareBtn.textContent = "Copy Score for WhatsApp";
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

  const shareText = `Bailte — ${totalScore.toLocaleString()}/10,000\n${emojis}\nPlay at: ${window.location.href}`;

  navigator.clipboard.writeText(shareText).then(() => {
    document.getElementById("share-btn").textContent = "Copied to Clipboard!";
  });
}
