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
  maxBounds: [
    new L.LatLng(51.0, -11.5),
    new L.LatLng(55.8, -4.8)
  ]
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
  guessBtn.textContent = "Click map to drop a pin";

  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.add("hidden");
  hintDisplay.innerHTML = "";

  // Re-enable Fact 2 & Fact 3 buttons
  document.querySelectorAll(".hint-btn").forEach((btn) => (btn.disabled = false));

  // Clear previous map markers, lines, and shockwave layers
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

// 4. Progressive 3-Fact Hints (Fact 1 = Free, Fact 2 = +15, Fact 3 = +35)
function useHint(tier) {
  if (roundSubmitted) return;
  const town = gameTowns[currentRound];
  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.remove("hidden");

  let text = "";
  if (tier === 2) {
    hintPenalty += 25;
    text = `<strong>Fact 2:</strong> ${town.facts[1]}`;
    document.getElementById("hint-fact2").disabled = true;
  } else if (tier === 3) {
    hintPenalty += 60;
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

// 6. Submit Guess & Run 5s Earthquake Reveal Sequence (Pointless Countdown)
function submitGuess() {
  if (!userPin || roundSubmitted) return;
  roundSubmitted = true;

  const town = gameTowns[currentRound];
  const guessCoords = userPin.getLatLng();
  const targetLatLng = new L.LatLng(town.lat, town.lng);

  // Exact geodesic distance in meters & kilometers
  const distanceMeters = guessCoords.distanceTo(targetLatLng);
  const distanceKm = distanceMeters / 1000;

  // Pointless Tower Formula: 0 = Bullseye, 250 = Top of Tower + Hint Penalties
  const basePoints = Math.min(250, Math.round(250 * (1 - Math.exp(-distanceKm / 110))));
  const finalRoundScore = basePoints + hintPenalty;
  const towerStartScore = 250 + hintPenalty;
  const earnedTierIdx = getTierIndexForDistance(distanceKm);

  // Record round for final scorecard
  roundHistory.push({
    name: town.name,
    county: town.county,
    distance: distanceKm,
    score: finalRoundScore
  });

  // Hide Guess button immediately during animation
  document.getElementById("guess-btn").classList.add("hidden");

  // Start zoomed tightly into the player's guessed pin (zoom 13)
  map.setView(guessCoords, 13, { animate: false });

  // Prepare UI Reveal Card
  const modal = document.getElementById("result-modal");
  const tierBadge = document.getElementById("tier-badge");
  const tierStrike = document.getElementById("tier-strike");
  const scoreBox = document.getElementById("rolling-score-box");
  const scoreNum = document.getElementById("rolling-score");
  const detailsEl = document.getElementById("result-details");
  const skipHintEl = document.getElementById("skip-hint");

  modal.classList.remove("hidden");
  skipHintEl.classList.remove("hidden");

  // Reset classes for fresh round (Starts at towerStartScore and counts DOWN)
  let activeTierIdx = 0;
  let isSlashing = false;
  tierBadge.className = "tier-badge";
  tierBadge.textContent = REVEAL_TIERS[0].label;
  tierStrike.className = "tier-strike";

  scoreBox.className = "rolling-score-box shaking";
  scoreNum.textContent = towerStartScore.toLocaleString();
  detailsEl.innerHTML = `Dropping down the Bailte tower...`;

  // Create expanding Leaflet earthquake circle starting at radius 0
  shockwaveCircle = L.circle(guessCoords, {
    radius: 0,
    color: "#38bdf8",
    weight: 2.5,
    fillColor: "#38bdf8",
    fillOpacity: 0.14,
    interactive: false
  }).addTo(map);

  const DURATION = 5000; // 5.0 seconds
  const startTime = performance.now();
  let animFrameId = null;
  let completed = false;

  // Helper to slash current tier and swap to next tier down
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

  // Finalize reveal when wave hits target town (or when player skips)
  function finishReveal() {
    if (completed) return;
    completed = true;
    if (animFrameId) cancelAnimationFrame(animFrameId);
    cleanupSkipListeners();

    shockwaveCircle.setRadius(distanceMeters);
    shockwaveCircle.setStyle({
      color: "#10b981",
      fillColor: "#10b981",
      fillOpacity: 0.1,
      dashArray: "5, 6"
    });

    tierStrike.classList.remove("slashing");
    tierBadge.className = "tier-badge landed";
    tierBadge.textContent = REVEAL_TIERS[earnedTierIdx].label;

    scoreBox.className = "rolling-score-box pop-land";
    scoreNum.textContent = finalRoundScore.toLocaleString();
    skipHintEl.classList.add("hidden");

    // Add penalty points to total score (Lowest total wins)
    totalScore += finalRoundScore;
    document.getElementById("total-score").textContent = totalScore.toLocaleString();

    // Frame both pins cleanly on screen
    const finalBounds = L.latLngBounds([guessCoords, targetLatLng]);
    map.fitBounds(finalBounds, { padding: new L.Point(100, 100), maxZoom: 13 });

    // Highlight target county in gold
    highlightCountyOnMap(town.county, "#f59e0b");

    // Drop target pin
    targetPin = L.marker(targetLatLng, { icon: targetIcon })
      .addTo(map)
      .bindPopup(`<b>${town.name}</b> (${town.county})`);

    // Draw dashed connecting line
    distanceLine = L.polyline([guessCoords, targetLatLng], {
      color: "#f43f5e",
      weight: 3,
      dashArray: "6, 8"
    }).addTo(map);

    // Place distance pill offset ABOVE the midpoint so it never covers either pin
    const midLat = (guessCoords.lat + targetLatLng.lat) / 2;
    const midLng = (guessCoords.lng + targetLatLng.lng) / 2;
    distanceTooltip = L.marker([midLat, midLng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="distance-pill">${distanceKm < 1 ? (distanceMeters.toFixed(0) + " m") : (distanceKm.toFixed(1) + " km")}</div>`,
        iconSize: new L.Point(80, 24),
        iconAnchor: new L.Point(40, 34)
      })
    }).addTo(map);

    // Show town & county summary + Next button
    detailsEl.innerHTML = `
      <strong>${town.name}</strong> is in <strong>${town.county}</strong> (${distanceKm.toFixed(1)} km away)
      ${hintPenalty > 0 ? `<br><small>Includes +${hintPenalty.toLocaleString()} hint penalty</small>` : ""}
    `;

    const nextBtn = document.getElementById("next-btn");
    nextBtn.classList.remove("hidden");
    nextBtn.textContent = currentRound === gameTowns.length - 1 ? "See Final Score" : "Next Town →";
  }

  // Skip Listeners (Click/Tap anywhere or Press Spacebar)
  function onSkipKey(e) {
    if (e.code === "Space") {
      e.preventDefault();
      finishReveal();
    }
  }
  function onSkipClick() {
    finishReveal();
  }
  function cleanupSkipListeners() {
    document.removeEventListener("keydown", onSkipKey);
    document.removeEventListener("pointerdown", onSkipClick);
  }

  setTimeout(() => {
    if (!completed) {
      document.addEventListener("keydown", onSkipKey);
      document.addEventListener("pointerdown", onSkipClick);
    }
  }, 120);

  // 60fps Animation Loop (Quadratic Ease-Out, Counting DOWN)
  function animateWave(now) {
    if (completed) return;

    const elapsed = now - startTime;
    const linearProgress = Math.min(elapsed / DURATION, 1);
    const easedProgress = 1 - Math.pow(1 - linearProgress, 2);

    // 1. Expand shockwave circle radius toward target town
    const currentRadiusMeters = distanceMeters * easedProgress;
    const currentRadiusKm = currentRadiusMeters / 1000;
    shockwaveCircle.setRadius(currentRadiusMeters);

    // 2. Smoothly zoom camera out in sync with the expanding shockwave circle
    if (currentRadiusMeters > 150) {
      map.fitBounds(shockwaveCircle.getBounds(), {
        padding: new L.Point(90, 90),
        maxZoom: 13,
        animate: false
      });
    }

    // 3. Count DOWN like Pointless (from 250 + hintPenalty down toward 0)
    const liveScore = Math.round(towerStartScore - (towerStartScore - finalRoundScore) * easedProgress);
    scoreNum.textContent = liveScore.toLocaleString();

    // 4. Trigger red strikethrough cascade as wave crosses each km cutoff
    const waveTierIdx = Math.min(getTierIndexForDistance(currentRadiusKm), earnedTierIdx);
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


  // Helper to slash current tier and swap to next tier down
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

  // Finalize reveal when wave hits target town (or when player skips)
  function finishReveal() {
    if (completed) return;
    completed = true;
    if (animFrameId) cancelAnimationFrame(animFrameId);
    cleanupSkipListeners();

    shockwaveCircle.setRadius(distanceMeters);
    shockwaveCircle.setStyle({
      color: "#10b981",
      fillColor: "#10b981",
      fillOpacity: 0.1,
      dashArray: "5, 6"
    });

    tierStrike.classList.remove("slashing");
    tierBadge.className = "tier-badge landed";
    tierBadge.textContent = REVEAL_TIERS[earnedTierIdx].label;

    scoreBox.className = "rolling-score-box pop-land";
    scoreNum.textContent = finalRoundScore.toLocaleString();
    skipHintEl.classList.add("hidden");

    // Add penalty points to total score (Lowest total wins)
    totalScore += finalRoundScore;
    document.getElementById("total-score").textContent = totalScore.toLocaleString();

    // Highlight target county in gold
    highlightCountyOnMap(town.county, "#f59e0b");

    // Drop target pin
    targetPin = L.marker(targetLatLng, { icon: targetIcon })
      .addTo(map)
      .bindPopup(`<b>${town.name}</b> (${town.county})`);

    // Draw dashed connecting line + midpoint distance pill
    distanceLine = L.polyline([guessCoords, targetLatLng], {
      color: "#f43f5e",
      weight: 3,
      dashArray: "6, 8"
    }).addTo(map);

    const midLat = (guessCoords.lat + targetLatLng.lat) / 2;
    const midLng = (guessCoords.lng + targetLatLng.lng) / 2;
    distanceTooltip = L.marker([midLat, midLng], {
      interactive: false,
      icon: L.divIcon({
        className: "",
        html: `<div class="distance-pill">${distanceKm < 1 ? (distanceMeters.toFixed(0) + " m") : (distanceKm.toFixed(1) + " km")}</div>`,
        iconSize: new L.Point(80, 24),
        iconAnchor: new L.Point(40, 12)
      })
    }).addTo(map);

    // Show town & county summary + Next button
    detailsEl.innerHTML = `
      <strong>${town.name}</strong> is in <strong>${town.county}</strong> (${distanceKm.toFixed(1)} km away)
      ${hintPenalty > 0 ? `<br><small>Includes +${hintPenalty.toLocaleString()} hint penalty</small>` : ""}
    `;

    const nextBtn = document.getElementById("next-btn");
    nextBtn.classList.remove("hidden");
    nextBtn.textContent = currentRound === gameTowns.length - 1 ? "See Final Score" : "Next Town →";
  }

  // Skip Listeners (Click/Tap anywhere or Press Spacebar)
  function onSkipKey(e) {
    if (e.code === "Space") {
      e.preventDefault();
      finishReveal();
    }
  }
  function onSkipClick() {
    finishReveal();
  }
  function cleanupSkipListeners() {
    document.removeEventListener("keydown", onSkipKey);
    document.removeEventListener("pointerdown", onSkipClick);
  }

  setTimeout(() => {
    if (!completed) {
      document.addEventListener("keydown", onSkipKey);
      document.addEventListener("pointerdown", onSkipClick);
    }
  }, 120);

    // 60fps Animation Loop (Quadratic Ease-Out, Counting DOWN + Dynamic Zoom)
  function animateWave(now) {
    if (completed) return;

    const elapsed = now - startTime;
    const linearProgress = Math.min(elapsed / DURATION, 1);
    const easedProgress = 1 - Math.pow(1 - linearProgress, 2);

    // 1. Expand shockwave circle radius toward target town
    const currentRadiusMeters = distanceMeters * easedProgress;
    const currentRadiusKm = currentRadiusMeters / 1000;
    shockwaveCircle.setRadius(currentRadiusMeters);

    // 2. Smoothly zoom camera out in sync with the expanding shockwave circle
    if (currentRadiusMeters > 150) {
      map.fitBounds(shockwaveCircle.getBounds(), {
        padding: new L.Point(90, 90),
        maxZoom: 13,
        animate: false
      });
    }

    // 3. Countdown
    const liveScore = Math.round(towerStartScore - (towerStartScore - finalRoundScore) * easedProgress);
    scoreNum.textContent = liveScore.toLocaleString();

    // 4. Trigger red strikethrough cascade as wave crosses each km cutoff
    const waveTierIdx = Math.min(getTierIndexForDistance(currentRadiusKm), earnedTierIdx);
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

// 7. Advance Round or Show Final Scorecard
function nextRound() {
  currentRound++;
  if (currentRound < gameTowns.length) {
    loadRound();
  } else {
    showFinalScorecard();
  }
}

function showFinalScorecard() {
  document.getElementById("result-modal").classList.add("hidden");
  document.getElementById("final-score-display").textContent = `${totalScore.toLocaleString()} pts`;

  let rank = "Lost in the Bog";
  if (totalScore <= 25) rank = "Taoiseach of Townlands";
  else if (totalScore <= 75) rank = "True Gael Navigator";
  else if (totalScore <= 175) rank = "Cross-Country Regular";
  else if (totalScore <= 350) rank = "Sunday Driver";

  document.getElementById("final-rank-text").textContent = `${rank} • Lowest Score Wins`;

  const breakdownEl = document.getElementById("round-breakdown");
  breakdownEl.innerHTML = roundHistory
    .map(
      (r) => `
      <div class="breakdown-row">
        <div>
          <div class="breakdown-town">${r.name}</div>
          <div class="breakdown-meta">${r.county} • ${r.distance.toFixed(1)} km off</div>
        </div>
        <div class="breakdown-pts">+${r.score.toLocaleString()} pts</div>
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
      if (r.score <= 15) return "🟩";
      if (r.score <= 45) return "🟨";
      if (r.score <= 115) return "🟧";
      return "🟥";
    })
    .join("");

  const shareText = `Bailte — ${totalScore.toLocaleString()} pts (Lowest Wins)\n${emojis}\nPlay at: ${window.location.href}`;

  navigator.clipboard.writeText(shareText).then(() => {
    document.getElementById("share-btn").textContent = "Copied to Clipboard!";
  });
}
