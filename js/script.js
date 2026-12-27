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
  fillColor: "#0f2942",   // Deep Atlantic lough blue (matches your ocean!)
  fillOpacity: 0.9,
  color: "#1e4976",       // Muted slate-blue river stroke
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

// 4. Progressive 3-Fact Hints (Fact 1 = Free, Fact 2 = -500, Fact 3 = -1200)
function useHint(tier) {
  if (roundSubmitted) return;
  const town = gameTowns[currentRound];
  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.remove("hidden");

  let text = "";
  if (tier === 2) {
    hintPenalty += 500;
    text = `<strong>Fact 2:</strong> ${town.facts[1]}`;
    document.getElementById("hint-fact2").disabled = true;
  } else if (tier === 3) {
    hintPenalty += 1200;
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

// 6. Submit Guess & Calculate Score
function submitGuess() {
  if (!userPin || roundSubmitted) return;
  roundSubmitted = true;

  const town = gameTowns[currentRound];
  const guessCoords = userPin.getLatLng();
  const distance = getDistanceKm(guessCoords.lat, guessCoords.lng, town.lat, town.lng);

  // Exponential decay scoring (max 5000 pts)
  const rawScore = Math.round(5000 * Math.exp(-distance / 65));
  const finalRoundScore = Math.max(0, rawScore - hintPenalty);
  totalScore += finalRoundScore;

  // Save round result for final scorecard
  roundHistory.push({
    name: town.name,
    county: town.county,
    distance: distance,
    score: finalRoundScore
  });

  document.getElementById("total-score").textContent = totalScore.toLocaleString();

  // Highlight the target county in gold
  highlightCountyOnMap(town.county, "#f59e0b");

  // Show actual town marker & connecting line
  targetPin = L.marker([town.lat, town.lng], { icon: targetIcon })
    .addTo(map)
    .bindPopup(`<b>${town.name}</b> (${town.county})`)
    .openPopup();

  distanceLine = L.polyline(
    [
      new L.LatLng(guessCoords.lat, guessCoords.lng),
      new L.LatLng(town.lat, town.lng)
    ],
    { color: "#f43f5e", weight: 3, dashArray: "6, 8" }
  ).addTo(map);

  map.fitBounds(distanceLine.getBounds(), { padding: new L.Point(80, 80) });

  // Display Result Banner
  const modal = document.getElementById("result-modal");
  modal.classList.remove("hidden");
  document.getElementById("result-title").textContent =
    distance < 5 ? "Spot On! 🎯" : `${distance.toFixed(1)} km away`;
  document.getElementById("result-details").innerHTML = `
    <strong>${town.name}</strong> is in <strong>${town.county}</strong>.<br>
    You scored <strong>+${finalRoundScore.toLocaleString()} pts</strong> ${
      hintPenalty > 0 ? `(includes -${hintPenalty} hint penalty)` : ""
    }
  `;

  document.getElementById("guess-btn").classList.add("hidden");
  const nextBtn = document.getElementById("next-btn");
  nextBtn.classList.remove("hidden");
  nextBtn.textContent = currentRound === gameTowns.length - 1 ? "See Final Score" : "Next Town →";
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
  document.getElementById("final-score-display").textContent = `${totalScore.toLocaleString()} / 25,000`;

  let rank = "Lost in the Bog 🥾";
  if (totalScore >= 23000) rank = "Taoiseach of Townlands";
  else if (totalScore >= 19000) rank = "True Gael Navigator";
  else if (totalScore >= 14000) rank = "Cross-Country Regular";
  else if (totalScore >= 8000) rank = "Sunday Driver";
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
        <div class="breakdown-pts">+${r.score.toLocaleString()}</div>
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
      if (r.score >= 4500) return "🟩";
      if (r.score >= 3000) return "🟨";
      if (r.score >= 1500) return "🟧";
      return "🟥";
    })
    .join("");

  const shareText = `Bailte — ${totalScore.toLocaleString()}/25,000\n${emojis}\nPlay at: ${window.location.href}`;

  navigator.clipboard.writeText(shareText).then(() => {
    document.getElementById("share-btn").textContent = "Copied to Clipboard!";
  });
}
