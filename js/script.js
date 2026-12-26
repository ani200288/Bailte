// Game State
let allTowns = [];
let gameTowns = [];
let currentRound = 0;
let totalScore = 0;
let hintPenalty = 0;
let userPin = null;
let targetPin = null;
let distanceLine = null;
let roundSubmitted = false;
let irelandLayer = null;

// 1. Initialize Custom Vector Map (No external tiles or broken URLs!)
const map = L.map("map", {
  center: [53.4, -7.9],
  zoom: 7,
  minZoom: 6,
  maxBounds: [[51.0, -11.5], [55.8, -4.8]]
});

const defaultMapStyle = {
  fillColor: "#15803d",    // Rich emerald green
  fillOpacity: 0.92,
  color: "#052e16",        // Crisp deep forest county borders
  weight: 1.2
};

const userIcon = L.divIcon({
  className: "",
  html: `<div class="user-pin-dot"></div>`,
  iconSize:,
  iconAnchor: [9, 9]
});

// Inside map.on("click", ...):
if (userPin) {
  userPin.setLatLng(e.latlng);
} else {
  userPin = L.marker(e.latlng, { icon: userIcon }).addTo(map);
}

// Map Irish Counties to Provinces (supports both 26 and 32 county datasets)
const COUNTY_TO_PROVINCE = {
  carlow: "Leinster", dublin: "Leinster", kildare: "Leinster", kilkenny: "Leinster",
  laois: "Leinster", longford: "Leinster", louth: "Leinster", meath: "Leinster",
  offaly: "Leinster", westmeath: "Leinster", wexford: "Leinster", wicklow: "Leinster",
  clare: "Munster", cork: "Munster", kerry: "Munster", limerick: "Munster",
  tipperary: "Munster", waterford: "Munster",
  galway: "Connacht", leitrim: "Connacht", mayo: "Connacht",
  roscommon: "Connacht", sligo: "Connacht",
  antrim: "Ulster", armagh: "Ulster", cavan: "Ulster", derry: "Ulster",
  londonderry: "Ulster", donegal: "Ulster", down: "Ulster",
  fermanagh: "Ulster", monaghan: "Ulster", tyrone: "Ulster"
};

function getProvince(countyName) {
  if (!countyName) return "Ireland";
  const clean = countyName.toLowerCase().replace(/^co\.?\s*/i, "").trim();
  return COUNTY_TO_PROVINCE[clean] || "Ireland";
}

// Smart Irish Prefix & Etymology Decoder
function decodeIrishRoot(name, irishName) {
  const rules = [
    { prefix: /^bally/i, root: "Baile", meaning: "Townland / Homestead" },
    { prefix: /^ballina/i, root: "Béal an Átha", meaning: "Mouth of the ford" },
    { prefix: /^kil/i, root: "Cill", meaning: "Church / Monastic cell" },
    { prefix: /^knock/i, root: "Cnoc", meaning: "Hill" },
    { prefix: /^drum/i, root: "Droim", meaning: "Ridge" },
    { prefix: /^carrick/i, root: "Carraig", meaning: "Rock" },
    { prefix: /^(ennis|inish)/i, root: "Inis", meaning: "Island / River meadow" },
    { prefix: /^clon/i, root: "Cluain", meaning: "Meadow / Pasture" },
    { prefix: /^rath/i, root: "Ráth", meaning: "Ringfort" },
    { prefix: /^lis/i, root: "Lios", meaning: "Ringfort / Enclosure" },
    { prefix: /^dun/i, root: "Dún", meaning: "Fort / Stronghold" },
    { prefix: /^ath/i, root: "Áth", meaning: "Ford / River crossing" },
    { prefix: /^castle/i, root: "Caisleán", meaning: "Castle" },
    { prefix: /^port/i, root: "Port", meaning: "Harbour / Landing place" },
    { prefix: /^glen/i, root: "Gleann", meaning: "Valley" },
    { prefix: /^slieve/i, root: "Sliabh", meaning: "Mountain" },
    { prefix: /^lough/i, root: "Loch", meaning: "Lake / Sea inlet" }
  ];

  const match = rules.find((r) => r.prefix.test(name));
  const gaText = irishName ? `<em>${irishName}</em>` : "";
  const rootText = match ? `Root <strong>${match.root}</strong> ("${match.meaning}")` : "";

  if (gaText && rootText) return `${gaText} — ${rootText}`;
  if (gaText) return gaText;
  if (rootText) return rootText;
  return "No standard prefix clue — check coastlines, rivers, or central plains!";
}

// 2. Load Custom GeoJSON Map & towns.json
Promise.all([
  fetch("ireland.geojson").then((res) => res.json()),
  fetch("towns.json").then((res) => res.json())
])
  .then(([geoData, townsData]) => {
    irelandLayer = L.geoJSON(geoData, {
      style: defaultMapStyle
    }).addTo(map);

    // Normalize fields from Simplemaps CSV->JSON or standard JSON
    allTowns = townsData
      .map((t) => {
        const name = t.city || t.name;
        const county = t.admin_name || t.county || "Ireland";
        const pop = parseInt(t.population || 0, 10);
        return {
          name: name,
          irish: t.irish || null,
          lat: parseFloat(t.lat),
          lng: parseFloat(t.lng || t.lon),
          county: county,
          province: t.province || getProvince(county),
          population: isNaN(pop) ? 0 : pop,
          trivia:
            t.trivia ||
            (pop > 0
              ? `Approximate population of ${pop.toLocaleString()} people.`
              : `Located in ${getProvince(county)}.`)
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
  currentRound = 0;
  totalScore = 0;
  document.getElementById("total-score").textContent = "0";
  loadRound();
}

// Listen for Map Clicks
map.on("click", (e) => {
  if (roundSubmitted || gameTowns.length === 0) return;

  if (userPin) {
    userPin.setLatLng(e.latlng);
  } else {
    userPin = L.marker(e.latlng).addTo(map);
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

  // Reset UI
  document.getElementById("round-indicator").textContent = `Round ${currentRound + 1} / ${gameTowns.length}`;
  document.getElementById("town-name").textContent = town.name;
  document.getElementById("result-modal").classList.add("hidden");
  document.getElementById("next-btn").classList.add("hidden");

  const guessBtn = document.getElementById("guess-btn");
  guessBtn.classList.remove("hidden");
  guessBtn.disabled = true;
  guessBtn.textContent = "Click map to drop a pin";

  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.add("hidden");
  hintDisplay.innerHTML = "";

  // Re-enable hint buttons
  document.querySelectorAll(".hint-btn").forEach((btn) => (btn.disabled = false));

  // Clear previous map markers/lines
  if (userPin) map.removeLayer(userPin);
  if (targetPin) map.removeLayer(targetPin);
  if (distanceLine) map.removeLayer(distanceLine);
  userPin = null;

  map.setView([53.4, -7.9], 7);
}

// Helper to highlight a county polygon on the map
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
      layer.setStyle({ fillColor: fillColor, fillOpacity: 0.9, weight: 2.5 });
    }
  });
}

// 4. Progressive Hints (Province & County Only)
function useHint(type) {
  if (roundSubmitted) return;
  const town = gameTowns[currentRound];
  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.remove("hidden");

  let text = "";
  if (type === "province") {
    hintPenalty += 500;
    text = `<strong>Province:</strong> ${town.province}`;
    document.getElementById("hint-province").disabled = true;
  } else if (type === "county") {
    hintPenalty += 1200;
    text = `<strong>County:</strong> ${town.county}`;
    document.getElementById("hint-county").disabled = true;
    highlightCountyOnMap(town.county, "#f59e0b"); // Turns target county gold!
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

  document.getElementById("total-score").textContent = totalScore.toLocaleString();

  // Highlight the target county on the custom vector map
  if (irelandLayer && town.county) {
    const cleanTargetCounty = town.county.toLowerCase().replace(/^co\.?\s*/i, "").trim();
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

      if (featureName && featureName.includes(cleanTargetCounty)) {
        layer.setStyle({ fillColor: "#f59e0b", fillOpacity: 0.9, weight: 2.5 });
      }
    });
  }

  // Show actual town marker & connecting line
  const greenIcon = L.divIcon({
    className: "target-marker",
    html: `<div style="background:#ffffff;width:16px;height:16px;border-radius:50%;border:4px solid #dc2626;"></div>`,
    iconSize: [16, 16]
  });

  targetPin = L.marker([town.lat, town.lng], { icon: greenIcon })
    .addTo(map)
    .bindPopup(`<b>${town.name}</b> (${town.county})`)
    .openPopup();

  distanceLine = L.polyline(
    [
      [guessCoords.lat, guessCoords.lng],
      [town.lat, town.lng]
    ],
    { color: "#ef4444", weight: 3, dashArray: "6, 8" }
  ).addTo(map);

  map.fitBounds(distanceLine.getBounds(), { padding: [60, 60] });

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

// 7. Advance Round
function nextRound() {
  currentRound++;
  if (currentRound < gameTowns.length) {
    loadRound();
  } else {
    alert(`Game Over! Your final score is ${totalScore.toLocaleString()} / 25,000`);
    startNewGame();
  }
}
