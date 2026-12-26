// 1. Curated Irish Towns Dataset (Escalating Difficulty)
const TOWNS = [
  {
    name: "Westport",
    lat: 53.8000,
    lng: -9.5167,
    county: "Co. Mayo",
    province: "Connacht",
    decode: "Cathair na Mart — 'Stone Fort of the Beef Market'",
    trivia: "Famous for nearby Croagh Patrick and its Georgian tree-lined mall."
  },
  {
    name: "Tullamore",
    lat: 53.2740,
    lng: -7.4889,
    county: "Co. Offaly",
    province: "Leinster",
    decode: "Tulach Mhór — 'Great Mound'",
    trivia: "Home to a world-famous Irish whiskey distillery and sits on the Grand Canal."
  },
  {
    name: "Kinsale",
    lat: 51.7075,
    lng: -8.5306,
    county: "Co. Cork",
    province: "Munster",
    decode: "Cionn tSáile — 'Head of the Brine'",
    trivia: "Known as Ireland's gourmet food capital and the site of a famous 1601 siege."
  },
  {
    name: "Carrick-on-Shannon",
    lat: 53.9469,
    lng: -8.0900,
    county: "Co. Leitrim",
    province: "Connacht",
    decode: "Cara Droma Rúisc — 'Weir of the Marshy Ridge'",
    trivia: "The smallest county town in Ireland and a major river cruising hub."
  },
  {
    name: "Termonfeckin",
    lat: 53.7631,
    lng: -6.2689,
    county: "Co. Louth",
    province: "Leinster",
    decode: "Tearmann Feichín — 'Sanctuary of Saint Feichín'",
    trivia: "A coastal village just north of the River Boyne estuary."
  }
];

// Game State
let currentRound = 0;
let totalScore = 0;
let hintPenalty = 0;
let userPin = null;
let targetPin = null;
let distanceLine = null;
let roundSubmitted = false;

// 2. Initialize Map Centered on Ireland (No Town Labels!)
const map = L.map("map", {
  center: [53.4, -7.9],
  zoom: 7,
  minZoom: 6
});

L.tileLayer("https://{s}about:sanitized{z}/{x}/{y}{r}.png", {
  attribution: "&copy; OpenStreetMap &copy; CARTO",
  subdomains: "abcd",
  maxZoom: 14
}).addTo(map);

// Listen for Map Clicks
map.on("click", (e) => {
  if (roundSubmitted) return;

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
  const town = TOWNS[currentRound];
  roundSubmitted = false;
  hintPenalty = 0;

  // Reset UI
  document.getElementById("round-indicator").textContent = `Round ${currentRound + 1} / ${TOWNS.length}`;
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

// 4. Progressive Hints
function useHint(type) {
  if (roundSubmitted) return;
  const town = TOWNS[currentRound];
  const hintDisplay = document.getElementById("hint-display");
  hintDisplay.classList.remove("hidden");

  let text = "";
  if (type === "decode") {
    hintPenalty += 400;
    text = `<strong>Irish Root:</strong> ${town.decode}`;
    document.getElementById("hint-decode").disabled = true;
  } else if (type === "province") {
    hintPenalty += 500;
    text = `<strong>Province:</strong> ${town.province}`;
    document.getElementById("hint-province").disabled = true;
  } else if (type === "trivia") {
    hintPenalty += 800;
    text = `<strong>Clue:</strong> ${town.trivia}`;
    document.getElementById("hint-trivia").disabled = true;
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

  const town = TOWNS[currentRound];
  const guessCoords = userPin.getLatLng();
  const distance = getDistanceKm(guessCoords.lat, guessCoords.lng, town.lat, town.lng);

  // Exponential decay scoring (max 5000 pts)
  const rawScore = Math.round(5000 * Math.exp(-distance / 65));
  const finalRoundScore = Math.max(0, rawScore - hintPenalty);
  totalScore += finalRoundScore;

  document.getElementById("total-score").textContent = totalScore.toLocaleString();

  // Show actual town marker & connecting line
  const greenIcon = L.divIcon({
    className: "target-marker",
    html: `<div style="background:#16a34a;width:16px;height:16px;border-radius:50%;border:3px solid white;"></div>`,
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
  nextBtn.textContent = currentRound === TOWNS.length - 1 ? "See Final Score" : "Next Town →";
}

// 7. Advance Round
function nextRound() {
  currentRound++;
  if (currentRound < TOWNS.length) {
    loadRound();
  } else {
    alert(`Game Over! Your final score is ${totalScore.toLocaleString()} / 25,000`);
    currentRound = 0;
    totalScore = 0;
    document.getElementById("total-score").textContent = "0";
    loadRound();
  }
}

// Start Game
loadRound();
