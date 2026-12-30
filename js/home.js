const LAUNCH_DATE = "2026-12-29";
const STORAGE_PREFIX = "eire_daily_";

let currentUser = null;
let currentLbScope = "global";   // 'global' | 'private' | 'county'
let currentLbPeriod = "daily";   // 'daily' | 'weekly' | 'monthly'
let userGroups = [];
let selectedGroupId = localStorage.getItem(`${STORAGE_PREFIX}selected_group`) || "";
let isEditingCounty = false;
let isEditingName = false;
let pendingCountyChoice = localStorage.getItem(`${STORAGE_PREFIX}county`) || "";

const COUNTY_THEMES = {
  Antrim:    { code: "ANT", p: "#facc15", s: "#ffffff", style: "split" },
  Armagh:    { code: "ARM", p: "#f97316", s: "#ffffff", style: "split" },
  Carlow:    { code: "CAR", p: "#dc2626", s: "#16a34a", t: "#facc15", style: "tri" },
  Cavan:     { code: "CAV", p: "#1d4ed8", s: "#ffffff", style: "split" },
  Clare:     { code: "CLA", p: "#facc15", s: "#1d4ed8", style: "split" },
  Cork:      { code: "COR", p: "#dc2626", s: "#ffffff", style: "split" },
  Derry:     { code: "DER", p: "#ffffff", s: "#dc2626", style: "band" },
  Donegal:   { code: "DON", p: "#facc15", s: "#15803d", style: "split" },
  Down:      { code: "DOW", p: "#dc2626", s: "#111827", style: "split" },
  Dublin:    { code: "DUB", p: "#38bdf8", s: "#1e3a8a", style: "split" },
  Fermanagh: { code: "FER", p: "#15803d", s: "#ffffff", style: "split" },
  Galway:    { code: "GAL", p: "#7f1d1d", s: "#ffffff", style: "split" },
  Kerry:     { code: "KER", p: "#15803d", s: "#facc15", style: "split" },
  Kildare:   { code: "KIL", p: "#ffffff", s: "#1e293b", style: "solid" },
  Kilkenny:  { code: "KKY", p: "#111827", s: "#f59e0b", style: "stripes" },
  Laois:     { code: "LAO", p: "#1d4ed8", s: "#ffffff", style: "split" },
  Leitrim:   { code: "LEI", p: "#15803d", s: "#facc15", style: "split" },
  Limerick:  { code: "LIM", p: "#15803d", s: "#ffffff", style: "split" },
  Longford:  { code: "LON", p: "#1e3a8a", s: "#facc15", style: "split" },
  Louth:     { code: "LOU", p: "#dc2626", s: "#ffffff", style: "split" },
  Mayo:      { code: "MAY", p: "#15803d", s: "#dc2626", style: "band" },
  Meath:     { code: "MEA", p: "#15803d", s: "#facc15", style: "split" },
  Monaghan:  { code: "MON", p: "#ffffff", s: "#1d4ed8", style: "split" },
  Offaly:    { code: "OFF", p: "#15803d", s: "#ffffff", t: "#f97316", style: "tri" },
  Roscommon: { code: "ROS", p: "#facc15", s: "#1e3a8a", style: "band" },
  Sligo:     { code: "SLI", p: "#111827", s: "#ffffff", style: "split" },
  Tipperary: { code: "TIP", p: "#1d4ed8", s: "#facc15", style: "split" },
  Tyrone:    { code: "TYR", p: "#ffffff", s: "#dc2626", style: "split" },
  Waterford: { code: "WAT", p: "#ffffff", s: "#1d4ed8", style: "split" },
  Westmeath: { code: "WME", p: "#7f1d1d", s: "#ffffff", style: "split" },
  Wexford:   { code: "WEX", p: "#6b21a8", s: "#facc15", style: "split" },
  Wicklow:   { code: "WIC", p: "#1d4ed8", s: "#facc15", style: "split" }
};

const COUNTY_HATS = {
  Antrim: "crown",      // Giant's Causeway basalt crown
  Armagh: "apple",      // Orchard County apple
  Carlow: "dolmen",     // Brownshill Dolmen capstone
  Cavan: "flatcap",     // Drumlin shepherd flat cap
  Clare: "boater",      // Trad music straw boater
  Cork: "flatcap",      // Rebel flat cap
  Derry: "turret",      // Maiden City walls turret
  Donegal: "flatcap",   // Donegal tweed flat cap
  Down: "beanie",       // Mourne hiker beanie
  Dublin: "spire",      // Spire topper
  Fermanagh: "sailor",  // Lakelands captain cap
  Galway: "sailor",     // Galway Hooker sailor cap
  Kerry: "crown",       // Kingdom gold crown
  Kildare: "jockey",    // Curragh jockey racing cap
  Kilkenny: "helmet",   // Cats hurling helmet
  Laois: "turret",      // Rock of Dunamase turret
  Leitrim: "sailor",    // Shannon barge captain cap
  Limerick: "helmet",   // Treaty hurling helmet
  Longford: "sailor",   // Shannon boat cap
  Louth: "beanie",      // Wee County fisherman beanie
  Mayo: "beanie",       // Green & red woolly bobble hat
  Meath: "crown",       // Royal Tara crown
  Monaghan: "shako",    // Drumlin / drum-majorette hat
  Offaly: "flatcap",    // Turf-cutter flat cap
  Roscommon: "flatcap", // Woolly flat cap
  Sligo: "mountain",    // Benbulben flat-top mountain hat
  Tipperary: "helmet",  // Premier hurling helmet
  Tyrone: "jockey",     // Red Hand peak cap
  Waterford: "viking",  // Viking / Crystal horned helm
  Westmeath: "sailor",  // Lake captain cap
  Wexford: "berry",     // Wexford strawberry hat
  Wicklow: "tower"      // Glendalough round tower hat
};

function renderCountyHatSvg(hatType, pColor, sColor) {
  switch (hatType) {
    case "crown":
      return `<path d="M12 11 L13.5 5 L17 8.5 L20 4 L23 8.5 L26.5 5 L28 11 Z" fill="#fbbf24" stroke="#0f172a" stroke-width="1.1" stroke-linejoin="round" />`;
    case "apple":
      return `
        <ellipse cx="20" cy="7.5" rx="5.2" ry="4.2" fill="#dc2626" stroke="#0f172a" stroke-width="1.1" />
        <path d="M20 3.5 Q22 1 24 2.5" fill="none" stroke="#15803d" stroke-width="1.5" stroke-linecap="round" />
      `;
    case "helmet":
      return `
        <path d="M12.5 11.5 C12.5 5.5 27.5 5.5 27.5 11.5 Z" fill="${pColor}" stroke="#0f172a" stroke-width="1.1" />
        <path d="M12 11.5 H28" stroke="#fbbf24" stroke-width="1.8" stroke-linecap="round" />
      `;
    case "jockey":
      return `
        <path d="M13 10.5 C13 5.5 27 5.5 27 10.5 Z" fill="${pColor}" stroke="#0f172a" stroke-width="1.1" />
        <path d="M20 10.5 H31" stroke="${sColor}" stroke-width="2" stroke-linecap="round" />
      `;
    case "sailor":
      return `
        <ellipse cx="20" cy="7.5" rx="8" ry="3" fill="#ffffff" stroke="#0f172a" stroke-width="1.1" />
        <rect x="13.5" y="9" width="13" height="2.4" rx="1" fill="#0f172a" />
      `;
    case "beanie":
      return `
        <path d="M13 11 C13 5.5 27 5.5 27 11 Z" fill="${pColor}" stroke="#0f172a" stroke-width="1.1" />
        <circle cx="20" cy="4.2" r="2.2" fill="${sColor}" stroke="#0f172a" stroke-width="1" />
      `;
    case "turret":
      return `<path d="M13 11 V6 H15.5 V8 H18.5 V6 H21.5 V8 H24.5 V6 H27 V11 Z" fill="#94a3b8" stroke="#0f172a" stroke-width="1.1" stroke-linejoin="round" />`;
    case "viking":
      return `
        <path d="M13 11 C13 6 27 6 27 11 Z" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.1" />
        <path d="M13 9 Q9 6 10.5 3.5 M27 9 Q31 6 29.5 3.5" fill="none" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" />
      `;
    case "berry":
      return `
        <path d="M15 6.5 Q20 12.5 25 6.5 Q20 4.5 15 6.5 Z" fill="#ef4444" stroke="#0f172a" stroke-width="1.1" />
        <path d="M16 6.5 L20 4.5 L24 6.5" fill="none" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round" />
      `;
    case "mountain":
      return `<path d="M11 11 L15.5 5.5 H24.5 L29 11 Z" fill="#15803d" stroke="#0f172a" stroke-width="1.1" stroke-linejoin="round" />`;
    case "tower":
      return `
        <rect x="16.5" y="5" width="7" height="6" fill="#94a3b8" stroke="#0f172a" stroke-width="1" />
        <polygon points="15.5,5 20,1.5 24.5,5" fill="#475569" stroke="#0f172a" stroke-width="1" />
      `;
    case "dolmen":
      return `<polygon points="11,8.5 28,6 29,9.5 12,11" fill="#94a3b8" stroke="#0f172a" stroke-width="1.1" />`;
    case "spire":
      return `
        <polygon points="18.8,11 20,1 21.2,11" fill="#e2e8f0" stroke="#0f172a" stroke-width="1" />
        <rect x="13" y="9.5" width="14" height="2" rx="1" fill="#1e3a8a" />
      `;
    case "boater":
      return `
        <ellipse cx="20" cy="10.2" rx="9" ry="1.8" fill="#fde047" stroke="#0f172a" stroke-width="1" />
        <rect x="15" y="6.8" width="10" height="3.4" rx="1" fill="#fef08a" stroke="#0f172a" stroke-width="1" />
      `;
    case "shako":
      return `
        <rect x="15" y="4.5" width="10" height="6.5" rx="1.2" fill="${pColor}" stroke="#0f172a" stroke-width="1.1" />
        <circle cx="20" cy="3.2" r="1.8" fill="#fbbf24" />
      `;
    case "flatcap":
    default:
      return `
        <path d="M13 10.5 Q20 5.5 28 9.5 Q22 11.5 13 10.5 Z" fill="${pColor}" stroke="#0f172a" stroke-width="1.1" />
        <path d="M21 10.2 H29.5" stroke="#0f172a" stroke-width="1.6" stroke-linecap="round" />
      `;
  }
}

function renderCountyCrestSvg(county) {
  const theme = COUNTY_THEMES[county] || {
    code: (county || "IE").slice(0, 3).toUpperCase(),
    p: "#10b981",
    s: "#f8fafc",
    style: "split"
  };
  const clipId = `pinin-body-${theme.code}`;
  let patternSvg = "";

  if (theme.style === "tri") {
    patternSvg = `
      <rect x="0" y="0" width="13.3" height="44" fill="${theme.p}" />
      <rect x="13.3" y="0" width="13.4" height="44" fill="${theme.s}" />
      <rect x="26.7" y="0" width="13.3" height="44" fill="${theme.t}" />
    `;
  } else if (theme.style === "band") {
    patternSvg = `
      <rect x="0" y="0" width="40" height="44" fill="${theme.p}" />
      <rect x="0" y="15" width="40" height="12" fill="${theme.s}" />
    `;
  } else if (theme.style === "stripes") {
    patternSvg = `
      <rect x="0" y="0" width="40" height="44" fill="${theme.p}" />
      <rect x="10" y="0" width="5" height="44" fill="${theme.s}" />
      <rect x="25" y="0" width="5" height="44" fill="${theme.s}" />
    `;
  } else if (theme.style === "solid") {
    patternSvg = `<rect x="0" y="0" width="40" height="44" fill="${theme.p}" />`;
  } else {
    patternSvg = `
      <rect x="0" y="0" width="20" height="44" fill="${theme.p}" />
      <rect x="20" y="0" width="20" height="44" fill="${theme.s}" />
    `;
  }

  const pinPath = "M20 10 C11.5 10 6 15.6 6 22.6 C6 30.2 20 41.5 20 41.5 C20 41.5 34 30.2 34 22.6 C34 15.6 28.5 10 20 10 Z";
  const hatSvg = renderCountyHatSvg(COUNTY_HATS[county] || "flatcap", theme.p, theme.s);

  return `
    <svg class="county-crest" width="38" height="42" viewBox="0 0 40 44" aria-hidden="true" style="flex-shrink:0; filter: drop-shadow(0 2px 5px rgba(0,0,0,0.45));">
      <defs>
        <clipPath id="${clipId}">
          <path d="${pinPath}" />
        </clipPath>
      </defs>

      <!-- County-Colored Pinín Teardrop Body -->
      <g clip-path="url(#${clipId})">
        ${patternSvg}
        <ellipse cx="20" cy="13" rx="11" ry="4" fill="rgba(255, 255, 255, 0.22)" />
      </g>

      <!-- Crisp Gold Outline -->
      <path d="${pinPath}" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-linejoin="round" />

      <!-- Unique County Hat on Top -->
      ${hatSvg}

      <!-- Pinín's Cute Face Badge -->
      <circle cx="20" cy="22" r="7.5" fill="#fef3c7" stroke="#0f172a" stroke-width="1.2" />
      <circle cx="17.6" cy="20.8" r="1.25" fill="#0f172a" />
      <circle cx="22.4" cy="20.8" r="1.25" fill="#0f172a" />
      <circle cx="15.7" cy="22.5" r="1.1" fill="#fb7185" opacity="0.7" />
      <circle cx="24.3" cy="22.5" r="1.1" fill="#fb7185" opacity="0.7" />
      <path d="M17.8 23.8 Q20 26 22.2 23.8" fill="none" stroke="#0f172a" stroke-width="1.3" stroke-linecap="round" />
    </svg>
  `;
}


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
  return Math.max(1, Math.floor((current - start) / 86400000) + 1);
}

function getRankForScore(score) {
  if (score >= 9200) return "Taoiseach of Townlands";
  if (score >= 7500) return "True Gael Navigator";
  if (score >= 5500) return "Cross-Country Regular";
  if (score >= 3000) return "Sunday Driver";
  return "Lost in the Bog";
}

function getEmojisForRounds(rounds) {
  if (!Array.isArray(rounds)) return "";
  return rounds
    .map((r) => {
      if (r.score >= 1750) return "🟩";
      if (r.score >= 1200) return "🟨";
      if (r.score >= 600) return "🟧";
      return "🟥";
    })
    .join("");
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getEffectivePlayerName(user) {
  const custom = localStorage.getItem(`${STORAGE_PREFIX}display_name`);
  if (custom && custom.trim()) return custom.trim();
  if (!user) return "Player";
  return (user.user_metadata?.full_name || user.email || "Player").split(" ")[0];
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const isMatch = panel.id === `tab-${tabName}`;
    panel.classList.toggle("hidden", !isMatch);
    panel.classList.toggle("active", isMatch);
  });
  if (tabName === "home") {
    history.replaceState(null, "", window.location.pathname);
  } else {
    history.replaceState(null, "", `#${tabName}`);
  }
  if (tabName === "leaderboard") {
    isEditingCounty = false;
    isEditingName = false;
    refreshLeaderboardView();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function getAllCompletedGames() {
  const games = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(`${STORAGE_PREFIX}state_`)) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key));
        if (parsed && parsed.completed) {
          const dateStr = parsed.date || key.replace(`${STORAGE_PREFIX}state_`, "");
          games.push({
            ...parsed,
            date: dateStr,
            dailyNum: parsed.dailyNum || getDailyNumber(dateStr)
          });
        }
      } catch (e) {}
    }
  }
  return games.sort((a, b) => b.date.localeCompare(a.date));
}

function copyHistoryShare(dailyNum, score, emojis, btnEl) {
  const homeUrl = window.location.href.split("#")[0];
  const text = `Pinín #${dailyNum} — ${score.toLocaleString()}/10,000\n${emojis}\nPlay today's challenge: ${homeUrl}`;
  navigator.clipboard.writeText(text).then(() => {
    const prev = btnEl.textContent;
    btnEl.textContent = "Copied!";
    setTimeout(() => {
      btnEl.textContent = prev;
    }, 1800);
  });
}
function drawRoundedRect(ctx, x, y, w, h, r) {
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

let isGeneratingCard = false;

function loadCardMascotImage() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "mascot.png";
  });
}

async function generateAndShareScoreImage(dateStr, btnEl) {
  if (isGeneratingCard) return;
  const completedGames = getAllCompletedGames();
  const game = completedGames.find((g) => g.date === dateStr);
  if (!game) return;

  isGeneratingCard = true;
  const prevLabel = btnEl ? btnEl.textContent : "";
  if (btnEl) btnEl.textContent = "Generating Card...";

  try {
    const mascotImg = await loadCardMascotImage();
    const W = 720;
    const H = 930;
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
    drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 28);
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Modern Centered Mascot + Clean Typographic Wordmark (No Box or Pin Icon)
    if (mascotImg) {
      ctx.save();
      ctx.shadowColor = "rgba(52, 211, 153, 0.38)";
      ctx.shadowBlur = 18;
      ctx.drawImage(mascotImg, (W - 86) / 2, 48, 86, 86);
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.shadowColor = "rgba(16, 185, 129, 0.25)";
    ctx.shadowBlur = 12;
    ctx.font = '800 34px "Uncial Antiqua", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText("PINÍN", W / 2, mascotImg ? 164 : 114);
    ctx.restore();

    // Subtle Emerald Accent Divider
    ctx.strokeStyle = "rgba(52, 211, 153, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 44, 176);
    ctx.lineTo(W / 2 + 44, 176);
    ctx.stroke();

    // Daily Number & Date Subtitle
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 17px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`Daily #${game.dailyNum}  •  ${game.date}`, W / 2, 200);

    // 4. Total Score & Rank Hero
    ctx.fillStyle = "#34d399";
    ctx.font = "900 74px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(Number(game.totalScore).toLocaleString(), W / 2, 274);

    ctx.fillStyle = "#64748b";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("OUT OF 10,000 POINTS", W / 2, 304);

    const rankTitle = getRankForScore(game.totalScore);
    drawRoundedRect(ctx, 180, 322, 360, 42, 21);
    ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.font = "800 20px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(rankTitle, W / 2, 350);

    // 5. Modern Glassmorphic Round Rows & Theme-Matched Tier Tiles
    const rounds = Array.isArray(game.roundHistory) ? game.roundHistory : [];
    let totalKm = 0;

    rounds.forEach((r, idx) => {
      const rowY = 392 + idx * 80;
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

      drawRoundedRect(ctx, 60, rowY, W - 120, 68, 15);
      ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      drawRoundedRect(ctx, 76, rowY + 15, 38, 38, 11);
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

    // 6. Footer Summary
    const avgKm = rounds.length > 0 ? (totalKm / rounds.length).toFixed(1) : "0.0";
    ctx.textAlign = "center";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "700 18px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText(`Total Error: ${totalKm.toFixed(1)} km  •  Avg: ${avgKm} km / round`, W / 2, 834);

    ctx.fillStyle = "#34d399";
    ctx.font = "800 17px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillText("Play today's challenge at Pinín", W / 2, 864);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;

    const fileName = `pinin-daily-${game.dailyNum}.png`;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile && navigator.canShare) {
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: `Pinín Daily #${game.dailyNum}`,
            text: `Pinín #${game.dailyNum} — ${Number(game.totalScore).toLocaleString()}/10,000`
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
    if (btnEl && btnEl.textContent === "Generating Card...") {
      btnEl.textContent = prevLabel;
    }
    setTimeout(() => {
      isGeneratingCard = false;
    }, 600);
  }
}


function renderGoogleSignInButton(container) {
  container.innerHTML = `
    <button class="google-signin-btn" onclick="signInWithGoogle()">
      <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
      <span>Sign in</span>
    </button>
  `;
}
function renderAuthLoadingPill(container) {
  container.innerHTML = `
    <div class="auth-loading-pill" aria-label="Checking sign-in status">
      <span class="auth-spinner"></span>
      <span>Loading...</span>
    </div>
  `;
}

function hasCachedSupabaseSession() {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) {
      const val = localStorage.getItem(k);
      if (val && val.includes("access_token")) return true;
    }
  }
  return false;
}

function renderUserPill(container, user) {
  const displayName = getEffectivePlayerName(user);
  const avatarUrl = user.user_metadata?.avatar_url || "";
  container.innerHTML = "";

  const pill = document.createElement("div");
  pill.className = "user-pill";
  pill.title = user.email || "";

  if (avatarUrl) {
    const img = document.createElement("img");
    img.src = avatarUrl;
    img.alt = "";
    img.className = "user-avatar";
    img.referrerPolicy = "no-referrer";
    pill.appendChild(img);
  }

  const nameSpan = document.createElement("span");
  nameSpan.textContent = displayName;
  pill.appendChild(nameSpan);

  const signoutBtn = document.createElement("button");
  signoutBtn.className = "signout-link";
  signoutBtn.textContent = "Sign out";
  signoutBtn.onclick = signOutUser;
  pill.appendChild(signoutBtn);

  container.appendChild(pill);
}

// =========================================
// CUSTOM DROPDOWN, PROFILE & MODAL LOGIC
// =========================================

function toggleCustomDropdown(ddId, event) {
  if (event) event.stopPropagation();
  const target = document.getElementById(ddId);
  if (!target) return;
  const wasOpen = target.classList.contains("open");
  document.querySelectorAll(".custom-dd.open").forEach((el) => {
    el.classList.remove("open");
    el.querySelector(".custom-dd-menu")?.classList.add("hidden");
  });
  if (!wasOpen) {
    target.classList.add("open");
    target.querySelector(".custom-dd-menu")?.classList.remove("hidden");
  }
}

document.addEventListener("click", () => {
  document.querySelectorAll(".custom-dd.open").forEach((el) => {
    el.classList.remove("open");
    el.querySelector(".custom-dd-menu")?.classList.add("hidden");
  });
});

function selectPendingCounty(county) {
  pendingCountyChoice = county;
  const labelEl = document.getElementById("county-dd-label");
  if (labelEl) labelEl.textContent = `Co. ${county}`;
  document.querySelectorAll("#county-custom-dd .custom-dd-item").forEach((btn) => {
    const isSel = btn.dataset.val === county;
    btn.classList.toggle("selected", isSel);
    const check = btn.querySelector(".custom-dd-check");
    if (check) check.textContent = isSel ? "✓" : "";
  });
  document.getElementById("county-custom-dd")?.classList.remove("open");
  document.querySelector("#county-custom-dd .custom-dd-menu")?.classList.add("hidden");
}

function setLeaderboardScope(scope) {
  currentLbScope = scope;
  isEditingCounty = false;
  isEditingName = false;
  document.querySelectorAll(".lb-scope-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.scope === scope);
  });
  refreshLeaderboardView();
}

function setLeaderboardPeriod(period) {
  currentLbPeriod = period;
  document.querySelectorAll(".lb-period-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.period === period);
  });
  refreshLeaderboardView();
}

function onPrivateGroupSelectChange(groupId) {
  selectedGroupId = groupId;
  localStorage.setItem(`${STORAGE_PREFIX}selected_group`, groupId);
  refreshLeaderboardView();
}

function toggleEditName(showInput) {
  isEditingName = showInput;
  renderLeaderboardContextBox();
}

function openLeagueModal(defaultTab = "create") {
  const modal = document.getElementById("league-modal");
  const statusEl = document.getElementById("league-modal-status");
  if (!modal) return;
  if (statusEl) statusEl.textContent = "";
  switchLeagueModalTab(defaultTab);
  modal.classList.remove("hidden");
}

function closeLeagueModal() {
  const modal = document.getElementById("league-modal");
  if (modal) modal.classList.add("hidden");
}

function switchLeagueModalTab(tab) {
  document.querySelectorAll(".modal-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mtab === tab);
  });
  const createPane = document.getElementById("league-modal-create");
  const joinPane = document.getElementById("league-modal-join");
  if (createPane) createPane.classList.toggle("hidden", tab !== "create");
  if (joinPane) joinPane.classList.toggle("hidden", tab !== "join");
}

async function handleSaveDisplayName() {
  const input = document.getElementById("lb-display-name-input");
  const statusEl = document.getElementById("lb-context-status");
  if (!input || typeof updateUserDisplayName !== "function") return;

  if (statusEl) statusEl.textContent = "Saving name...";
  const { error } = await updateUserDisplayName(input.value);
  if (error) {
    if (statusEl) statusEl.textContent = error;
    return;
  }

  isEditingName = false;
  const authContainer = document.getElementById("auth-controls");
  if (authContainer && currentUser) {
    renderUserPill(authContainer, currentUser);
  }
  await refreshLeaderboardView();
}


async function handleCreateGroup() {
  const input = document.getElementById("lb-new-group-name");
  const statusEl = document.getElementById("league-modal-status");
  if (!input || typeof createPrivateGroup !== "function") return;

  if (statusEl) statusEl.textContent = "Creating league...";
  const { group, error } = await createPrivateGroup(input.value);
  if (error) {
    if (statusEl) statusEl.textContent = error;
    return;
  }

  input.value = "";
  selectedGroupId = group.id;
  localStorage.setItem(`${STORAGE_PREFIX}selected_group`, group.id);
  closeLeagueModal();
  await refreshLeaderboardView();
}

async function handleJoinGroup() {
  const input = document.getElementById("lb-join-code-input");
  const statusEl = document.getElementById("league-modal-status");
  if (!input || typeof joinPrivateGroupByCode !== "function") return;

  if (statusEl) statusEl.textContent = "Joining league...";
  const { group, error } = await joinPrivateGroupByCode(input.value);
  if (error) {
    if (statusEl) statusEl.textContent = error;
    return;
  }

  input.value = "";
  selectedGroupId = group.id;
  localStorage.setItem(`${STORAGE_PREFIX}selected_group`, group.id);
  closeLeagueModal();
  await refreshLeaderboardView();
}

async function handleLeaveGroup(groupId) {
  if (typeof leavePrivateGroup !== "function") return;
  await leavePrivateGroup(groupId);
  if (selectedGroupId === groupId) {
    selectedGroupId = "";
    localStorage.removeItem(`${STORAGE_PREFIX}selected_group`);
  }
  await refreshLeaderboardView();
}

function copyGroupInvite(groupName, inviteCode, btnEl) {
  const homeUrl = `${window.location.href.split("#")[0]}#leaderboard`;
  const text = `Join my Pinín private league "${groupName}"!\nInvite Code: ${inviteCode}\nPlay here: ${homeUrl}`;
  navigator.clipboard.writeText(text).then(() => {
    const prev = btnEl.textContent;
    btnEl.textContent = "Copied!";
    setTimeout(() => {
      btnEl.textContent = prev;
    }, 1800);
  });
}

function toggleEditCounty(showSelect) {
  isEditingCounty = showSelect;
  renderLeaderboardContextBox();
}

async function handleSaveCounty() {
  const statusEl = document.getElementById("lb-context-status");
  if (typeof updateUserCounty !== "function") return;

  if (!pendingCountyChoice) {
    if (statusEl) statusEl.textContent = "Please choose one of the 32 counties first.";
    return;
  }

  if (statusEl) statusEl.textContent = "Saving county team...";
  const { error } = await updateUserCounty(pendingCountyChoice);
  if (error) {
    if (statusEl) statusEl.textContent = error;
    return;
  }

  isEditingCounty = false;
  await refreshLeaderboardView();
}

async function renderLeaderboardContextBox() {
  const box = document.getElementById("lb-context-box");
  if (!box) return;

  box.classList.remove("hidden");

  if (!currentUser) {
    const msg =
      currentLbScope === "private"
        ? "Sign in with Google to create or join a private league."
        : currentLbScope === "county"
        ? "Sign in with Google to pick your Home County team."
        : "Sign in with Google to set your player name and join the leaderboard.";
    box.innerHTML = `
      <div class="lb-context-row" style="justify-content: space-between;">
        <span style="font-size: 0.84rem; color: #cbd5e1;">${msg}</span>
        <button class="google-signin-btn" onclick="signInWithGoogle()">Sign in</button>
      </div>
    `;
    return;
  }

  const currentName = getEffectivePlayerName(currentUser);
  const nameBarHtml = isEditingName
    ? `
      <div class="lb-context-row">
        <input id="lb-display-name-input" class="lb-input" type="text" maxlength="24" value="${escapeHtml(currentName)}" placeholder="Enter player name" />
        <button class="play-btn lb-small-btn" onclick="handleSaveDisplayName()">Save</button>
        <button class="secondary-btn lb-small-btn" onclick="toggleEditName(false)">Cancel</button>
      </div>
    `
    : `
      <div class="lb-context-row" style="justify-content: space-between;">
        <span style="font-size: 0.84rem; color: #cbd5e1;">Playing as <strong style="color: #ffffff;">${escapeHtml(currentName)}</strong></span>
        <button class="secondary-btn lb-small-btn" onclick="toggleEditName(true)">Edit Name</button>
      </div>
    `;

  if (currentLbScope === "global") {
    box.innerHTML = `
      ${nameBarHtml}
      <div id="lb-context-status" class="lb-status-msg"></div>
    `;
    return;
  }

  if (currentLbScope === "private") {
    userGroups = typeof getUserGroups === "function" ? await getUserGroups() : [];
    if (userGroups.length > 0 && !userGroups.some((g) => g.id === selectedGroupId)) {
      selectedGroupId = userGroups[0].id;
      localStorage.setItem(`${STORAGE_PREFIX}selected_group`, selectedGroupId);
    }

    const activeGroup = userGroups.find((g) => g.id === selectedGroupId) || null;

    if (!activeGroup) {
      box.innerHTML = `
        ${nameBarHtml}
        <div style="padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); display: flex; flex-direction: column; gap: 8px;">
          <span style="font-size: 0.82rem; color: #94a3b8; text-align: center;">No private league yet — start one or enter a friend's code:</span>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <button class="play-btn lb-small-btn" onclick="openLeagueModal('create')">+ Create League</button>
            <button class="secondary-btn lb-small-btn" onclick="openLeagueModal('join')">Join Code</button>
          </div>
        </div>
        <div id="lb-context-status" class="lb-status-msg"></div>
      `;
      return;
    }


    box.innerHTML = `
      ${nameBarHtml}
      <div class="lb-context-row" style="padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08);">
        <div id="group-custom-dd" class="custom-dd">
          <button type="button" class="custom-dd-trigger" onclick="toggleCustomDropdown('group-custom-dd', event)">
            <span>${escapeHtml(activeGroup.name)}</span>
            <span class="custom-dd-chevron">▼</span>
          </button>
          <div class="custom-dd-menu hidden">
            ${userGroups
              .map(
                (g) => `
                  <button type="button" class="custom-dd-item ${g.id === selectedGroupId ? "selected" : ""}" onclick="onPrivateGroupSelectChange('${escapeHtml(g.id)}')">
                    <span>${escapeHtml(g.name)}</span>
                    <span class="custom-dd-check">${g.id === selectedGroupId ? "✓" : ""}</span>
                  </button>
                `
              )
              .join("")}
          </div>
        </div>
        <button class="play-btn lb-small-btn" onclick="openLeagueModal('create')">+ New / Join</button>
      </div>
      <div class="lb-invite-strip">
        <span>Code: <span class="lb-code-badge">${escapeHtml(activeGroup.invite_code)}</span></span>
        <div style="display: flex; gap: 8px;">
          <button class="secondary-btn lb-small-btn" onclick="copyGroupInvite('${escapeHtml(activeGroup.name)}', '${escapeHtml(activeGroup.invite_code)}', this)">
            Copy Invite
          </button>
          <button class="secondary-btn lb-small-btn" onclick="handleLeaveGroup('${escapeHtml(activeGroup.id)}')">Leave</button>
        </div>
      </div>
      <div id="lb-context-status" class="lb-status-msg"></div>
    `;
    return;
  }

  if (currentLbScope === "county") {
    const myCounty = localStorage.getItem(`${STORAGE_PREFIX}county`) || "";
    const countiesList = typeof IRISH_COUNTIES !== "undefined" ? IRISH_COUNTIES : [];

    if (myCounty && !isEditingCounty) {
      box.innerHTML = `
        <div class="lb-context-row" style="justify-content: space-between;">
          <span style="font-size: 0.88rem; font-weight: 700; color: #34d399;">
            🛡️ Representing Co. ${escapeHtml(myCounty)}
          </span>
          <button class="secondary-btn lb-small-btn" onclick="toggleEditCounty(true)">Change County</button>
        </div>
        <div id="lb-context-status" class="lb-status-msg">
          All 32 counties ranked by average score per game.
        </div>
      `;
    } else {
      pendingCountyChoice = myCounty || "";
      box.innerHTML = `
        <div class="lb-context-row">
          <span style="font-size: 0.84rem; font-weight: 700; color: #e2e8f0; white-space: nowrap;">County Team:</span>
          <div id="county-custom-dd" class="custom-dd">
            <button type="button" class="custom-dd-trigger" onclick="toggleCustomDropdown('county-custom-dd', event)">
              <span id="county-dd-label">${pendingCountyChoice ? `Co. ${escapeHtml(pendingCountyChoice)}` : "Choose 1 of 32 counties"}</span>
              <span class="custom-dd-chevron">▼</span>
            </button>
            <div class="custom-dd-menu hidden">
              ${countiesList
                .map(
                  (c) => `
                    <button type="button" class="custom-dd-item ${c === pendingCountyChoice ? "selected" : ""}" data-val="${escapeHtml(c)}" onclick="selectPendingCounty('${escapeHtml(c)}')">
                      <span>Co. ${escapeHtml(c)}</span>
                      <span class="custom-dd-check">${c === pendingCountyChoice ? "✓" : ""}</span>
                    </button>
                  `
                )
                .join("")}
            </div>
          </div>
          <button class="play-btn lb-small-btn" onclick="handleSaveCounty()">Save Team</button>
        </div>
        <div id="lb-context-status" class="lb-status-msg">
          Pick your county beforehand to join the team—your scores count toward your county's average.
        </div>
      `;
    }
  }
}

async function refreshLeaderboardView() {
  const listEl = document.getElementById("lb-list");
  if (!listEl) return;

  listEl.innerHTML = `<div class="empty-history"><p>Loading rankings...</p></div>`;
  await renderLeaderboardContextBox();

  const todayStr = getDublinDateString();

  if (currentLbScope === "county") {
    const myCounty = localStorage.getItem(`${STORAGE_PREFIX}county`) || "";
    const apiRows =
      typeof fetchCountyLeaderboard === "function"
        ? await fetchCountyLeaderboard(currentLbPeriod, todayStr)
        : [];

    const statsByCounty = {};
    (apiRows || []).forEach((r) => {
      statsByCounty[r.county] = r;
    });

    const all32Counties = (typeof IRISH_COUNTIES !== "undefined" ? IRISH_COUNTIES : []).map((c) => {
      const match = statsByCounty[c];
      return {
        county: c,
        avg_score: match ? Number(match.avg_score || 0) : -1,
        games_played: match ? Number(match.games_played || 0) : 0,
        players_count: match ? Number(match.players_count || 0) : 0
      };
    });

    all32Counties.sort((a, b) => {
      if (b.avg_score !== a.avg_score) return b.avg_score - a.avg_score;
      if (b.games_played !== a.games_played) return b.games_played - a.games_played;
      return a.county.localeCompare(b.county);
    });

    listEl.innerHTML = all32Counties
      .map((row, idx) => {
        const isMyCounty = myCounty && row.county === myCounty;
        const hasGames = row.games_played > 0 && row.avg_score >= 0;
        const avgDisplay = hasGames ? row.avg_score.toLocaleString() : "—";
        const subText = hasGames
          ? `${row.players_count} ${row.players_count === 1 ? "player" : "players"} • ${row.games_played} ${row.games_played === 1 ? "game" : "games"}`
          : "No games played yet";

        return `
          <div class="lb-row ${isMyCounty ? "is-me" : ""}" style="${hasGames ? "" : "opacity: 0.62;"}">
            <div class="lb-rank">${hasGames ? idx + 1 : "—"}</div>
            <div class="lb-player">
              ${renderCountyCrestSvg(row.county)}
              <div class="lb-info">
                <div class="lb-name"><span>Co. ${escapeHtml(row.county)}</span>${isMyCounty ? '<span class="you-team-pill">YOU</span>' : ""}</div>
                <div class="lb-sub">${subText}</div>
              </div>
            </div>
            <div class="lb-score-col">
              <div class="lb-points">${avgDisplay}</div>
              <div class="lb-points-sub">AVG PTS</div>
            </div>
          </div>
        `;
      })
      .join("");
    return;
  }

  if (currentLbScope === "private" && (!currentUser || !selectedGroupId)) {
    listEl.innerHTML = `
      <div class="empty-history">
        <p>${currentUser ? "Click + Create League or Join Code above to get started." : "Sign in above to view your private leagues."}</p>
      </div>
    `;
    return;
  }

  const rows =
    typeof fetchLeaderboard === "function"
      ? await fetchLeaderboard(
          currentLbScope,
          currentLbPeriod,
          todayStr,
          currentLbScope === "private" ? selectedGroupId : null
        )
      : [];

  if (!rows || rows.length === 0) {
    listEl.innerHTML = `
      <div class="empty-history">
        <p>No scores posted for this period yet. Play today's puzzle to claim #1!</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = rows
    .map((row, idx) => {
      const isMe = currentUser && row.user_id === currentUser.id;
      const name = row.display_name || "Player";
      const initials = name.slice(0, 1).toUpperCase();
      const totalPts = Number(row.total_points || 0).toLocaleString();
      const avgPts = Number(row.avg_score || 0).toLocaleString();
      const games = Number(row.games_played || 0);
      const countyTag = row.county ? `Co. ${escapeHtml(row.county)} • ` : "";

      const avatarHtml = row.avatar_url
        ? `<img src="${escapeHtml(row.avatar_url)}" alt="" class="lb-avatar" referrerpolicy="no-referrer" />`
        : `<div class="lb-avatar-fallback">${escapeHtml(initials)}</div>`;

      return `
        <div class="lb-row ${isMe ? "is-me" : ""}">
          <div class="lb-rank">${idx + 1}</div>
          <div class="lb-player">
            ${avatarHtml}
            <div class="lb-info">
              <div class="lb-name">${escapeHtml(name)} ${isMe ? "(You)" : ""}</div>
              <div class="lb-sub">${countyTag}${games} ${games === 1 ? "day" : "days"} • Avg ${avgPts}</div>
            </div>
          </div>
          <div class="lb-score-col">
            <div class="lb-points">${totalPts}</div>
            <div class="lb-points-sub">TOTAL PTS</div>
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================
// HOME / STATS / HISTORY DASHBOARD UI
// =========================================

function refreshDashboardUI() {
  const todayStr = getDublinDateString();
  const dailyNum = getDailyNumber(todayStr);

  const badgeLabel = document.getElementById("daily-badge-label");
  const heroBtn = document.getElementById("hero-play-btn");
  const footerBtn = document.getElementById("footer-play-btn");

  if (badgeLabel) badgeLabel.textContent = `Daily #${dailyNum}`;
  if (heroBtn) heroBtn.textContent = `Play Daily #${dailyNum}`;
  if (footerBtn) footerBtn.textContent = `Play Daily #${dailyNum}`;

  const completedGames = getAllCompletedGames();
  let stats = { played: 0, streak: 0, maxStreak: 0 };
  try {
    const storedStats = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}stats`) || "null");
    if (storedStats) stats = { ...stats, ...storedStats };
  } catch (e) {}

  const totalGames = Math.max(stats.played || 0, completedGames.length);
  const streak = stats.streak || 0;
  const maxStreak = Math.max(stats.maxStreak || 0, streak);

  let bestScore = 0;
  let totalPointsAll = 0;
  let totalDistanceAll = 0;
  let totalRoundsAll = 0;
  let bullseyes = 0;

  const rankCounts = {
    "Taoiseach of Townlands": 0,
    "True Gael Navigator": 0,
    "Cross-Country Regular": 0,
    "Sunday Driver": 0,
    "Lost in the Bog": 0
  };

  completedGames.forEach((g) => {
    const sc = Number(g.totalScore) || 0;
    if (sc > bestScore) bestScore = sc;
    totalPointsAll += sc;
    const rName = getRankForScore(sc);
    if (rankCounts[rName] !== undefined) rankCounts[rName]++;

    if (Array.isArray(g.roundHistory)) {
      g.roundHistory.forEach((r) => {
        totalRoundsAll++;
        totalDistanceAll += Number(r.distance) || 0;
        if ((Number(r.distance) || 999) <= 2.0) bullseyes++;
      });
    }
  });

  const avgScore = completedGames.length > 0 ? Math.round(totalPointsAll / completedGames.length) : 0;
  const avgDist = totalRoundsAll > 0 ? (totalDistanceAll / totalRoundsAll).toFixed(1) : null;

  document.getElementById("home-streak-num").textContent = `${streak}🔥`;
  document.getElementById("home-played-num").textContent = totalGames.toLocaleString();
  document.getElementById("home-best-num").textContent = bestScore > 0 ? bestScore.toLocaleString() : "—";

  document.getElementById("stat-played").textContent = totalGames.toLocaleString();
  document.getElementById("stat-streak").textContent = `${streak}🔥`;
  document.getElementById("stat-max-streak").textContent = maxStreak.toLocaleString();
  document.getElementById("stat-avg-score").textContent = avgScore > 0 ? avgScore.toLocaleString() : "—";
  document.getElementById("stat-best").textContent = bestScore > 0 ? bestScore.toLocaleString() : "—";
  document.getElementById("stat-avg-dist").textContent = avgDist !== null ? `${avgDist} km` : "—";
  document.getElementById("stat-bullseyes").textContent = bullseyes.toLocaleString();

  const distEl = document.getElementById("rank-distribution");
  const maxCount = Math.max(1, ...Object.values(rankCounts));
  distEl.innerHTML = Object.entries(rankCounts)
    .map(([label, count]) => {
      const pct = count > 0 ? Math.max(10, Math.round((count / maxCount) * 100)) : 0;
      return `
        <div class="dist-row">
          <span class="dist-label">${label}</span>
          <div class="dist-bar-track">
            <div class="dist-bar-fill ${count > 0 ? "has-val" : ""}" style="width: ${pct}%">
              <span>${count}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  const historyEl = document.getElementById("history-list");
  if (completedGames.length === 0) {
    historyEl.innerHTML = `
      <div class="empty-history">
        <p>No completed daily challenges yet.</p>
        <a href="play.html" class="play-btn" style="max-width: 240px; margin-top: 12px;">Play Daily #${dailyNum}</a>
      </div>
    `;
  } else {
    historyEl.innerHTML = completedGames
      .map((g) => {
        const emojis = getEmojisForRounds(g.roundHistory);
        const rank = getRankForScore(g.totalScore);
        const roundsHtml = Array.isArray(g.roundHistory)
          ? g.roundHistory
              .map(
                (r, idx) => `
                <div class="hist-round-row">
                  <span>${idx + 1}. <strong>${escapeHtml(r.name)}</strong> (${escapeHtml(r.county)})</span>
                  <span>${Number(r.distance).toFixed(1)} km • <strong>${Number(r.score).toLocaleString()}</strong></span>
                </div>
              `
              )
              .join("")
          : "";

        return `
          <details class="history-item">
            <summary class="history-summary">
              <div class="history-left">
                <div class="history-title">Daily #${g.dailyNum} <span class="history-date">${escapeHtml(g.date)}</span></div>
                <div class="history-rank">${rank}</div>
                <div class="history-emojis">${emojis}</div>
              </div>
              <div class="history-right">
                <span class="history-score">${g.totalScore.toLocaleString()}</span>
                <span class="history-max">/ 10,000</span>
                <span class="history-chevron">Details ▾</span>
              </div>
            </summary>
            <div class="history-details">
              ${roundsHtml}
              <div style="display: flex; gap: 8px; margin-top: 6px; flex-wrap: wrap;">
                <button class="play-btn history-copy-btn" style="margin-top: 0; flex: 1;" onclick="openHistoryMapModal('${escapeHtml(g.date)}')">
                  View on Map
                </button>
                <button class="secondary-btn history-copy-btn" style="margin-top: 0; flex: 1;" onclick="generateAndShareScoreImage('${escapeHtml(g.date)}', this)">
                  Share Image
                </button>
                <button class="secondary-btn history-copy-btn" style="margin-top: 0; flex: 1;" onclick="copyHistoryShare(${g.dailyNum}, ${g.totalScore}, '${emojis}', this)">
                  Copy Text
                </button>
              </div>
            </div>
          </details>
        `;
      })
      .join("");
  }

  try {
    const savedToday = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}state_${todayStr}`) || "null");
    if (savedToday) {
      if (savedToday.completed) {
        const label = `View Today's Score (${savedToday.totalScore.toLocaleString()}) ✓`;
        if (heroBtn) heroBtn.textContent = label;
        if (footerBtn) footerBtn.textContent = label;
      } else if (Array.isArray(savedToday.roundHistory) && savedToday.roundHistory.length > 0) {
        const resumeLabel = `Resume Daily #${dailyNum} (Round ${savedToday.roundHistory.length + 1}/5)`;
        if (heroBtn) heroBtn.textContent = resumeLabel;
        if (footerBtn) footerBtn.textContent = resumeLabel;
      }
    }
  } catch (e) {}
}

(function renderIrelandBackdrop() {
  const canvas = document.getElementById("bg-ireland-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let geoPolygons = [];


  function extractPolygons(geojson) {
    const polys = [];
    const features = geojson.features || [geojson];
    features.forEach((f) => {
      const geom = f.geometry || f;
      if (!geom) return;
      if (geom.type === "Polygon") {
        polys.push(geom.coordinates);
      } else if (geom.type === "MultiPolygon") {
        geom.coordinates.forEach((p) => polys.push(p));
      }
    });
    return polys;
  }

  const ambientPins = [
    [53.3498, -6.2603],
    [51.8985, -8.4756],
    [53.2707, -9.0568],
    [54.5973, -5.9301],
    [52.6638, -8.6267],
    [54.2766, -8.4761],
    [55.0068, -7.3183],
    [52.2593, -7.1101],
    [54.1139, -9.1561],
    [52.0599, -9.5044]
  ];

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (geoPolygons.length === 0) return;

    const minLng = -10.75;
    const maxLng = -5.25;
    const minLat = 51.3;
    const maxLat = 55.5;
    const midLatRad = (53.4 * Math.PI) / 180;
    const cosLat = Math.cos(midLatRad);

    const mapWidthUnits = (maxLng - minLng) * cosLat;
    const mapHeightUnits = maxLat - minLat;

    const targetH = h * 0.92;
    const targetW = w * 0.85;
    const scale = Math.min(targetW / mapWidthUnits, targetH / mapHeightUnits);

    const drawnW = mapWidthUnits * scale;
    const drawnH = mapHeightUnits * scale;
    const offsetX = (w - drawnW) / 2;
    const offsetY = (h - drawnH) / 2;

    function project(lng, lat) {
      const x = offsetX + (lng - minLng) * cosLat * scale;
      const y = offsetY + (maxLat - lat) * scale;
      return [x, y];
    }

    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    geoPolygons.forEach((poly) => {
      ctx.beginPath();
      poly.forEach((ring) => {
        ring.forEach(([lng, lat], idx) => {
          const [x, y] = project(lng, lat);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      });

      ctx.fillStyle = "rgba(16, 185, 129, 0.11)";
      ctx.fill();

      ctx.strokeStyle = "rgba(52, 211, 153, 0.32)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
    });

    ambientPins.forEach(([lat, lng]) => {
      const [x, y] = project(lng, lat);
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(251, 191, 36, 0.16)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(251, 191, 36, 0.65)";
      ctx.fill();
    });
  }

  fetch("ireland.geojson")
    .then((res) => res.json())
    .then((data) => {
      geoPolygons = extractPolygons(data);
      draw();
    })
    .catch(() => {});

  window.addEventListener("resize", draw);
})();

(async function initHomePage() {
  refreshDashboardUI();

    const authContainer = document.getElementById("auth-controls");
  if (authContainer && typeof syncAllDailyScores === "function") {
    if (hasCachedSupabaseSession()) {
      renderAuthLoadingPill(authContainer);
    } else {
      renderGoogleSignInButton(authContainer);
    }

    try {
      const user = await syncAllDailyScores(STORAGE_PREFIX);
      if (user) {
        currentUser = user;
        renderUserPill(authContainer, user);
        refreshDashboardUI();
        if (currentLbScope !== "global") {
          refreshLeaderboardView();
        }
      } else {
        renderGoogleSignInButton(authContainer);
      }
    } catch (err) {
      console.warn("Supabase sync skipped:", err);
      renderGoogleSignInButton(authContainer);
    }
  }


  function updateHomeClock() {
    const el = document.getElementById("home-midnight-clock");
    if (!el) return;
    const now = new Date();
    const dublinNow = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Dublin" }));
    const tomorrow = new Date(dublinNow);
    tomorrow.setHours(24, 0, 0, 0);
    const diff = Math.max(0, tomorrow - dublinNow);
    const h = String(Math.floor(diff / 3600000)).padStart(2, "0");
    const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
    const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");
    el.textContent = `${h}:${m}:${s}`;
  }
  updateHomeClock();
  setInterval(updateHomeClock, 1000);

  const initialHash = window.location.hash.replace("#", "");
  if (["leaderboard", "howto", "stats", "history"].includes(initialHash)) {
    switchTab(initialHash);
  }
})();
let pininDialogues = {
  idle_pokes: [
    "Stop poking me and drop a pin, ya eejit.",
    "I'm Pinín, not AA Roadwatch. Go on and guess.",
    "Sure you wouldn't find Coppers on a Saturday night with a SatNav.",
    "Quit poking me—I'm not a Supermac's self-service screen.",
    "Easy now, you're hitting me harder than a Connemara hailstorm."
  ],
  high_score_roasts: [],
  low_score_roasts: [],
  not_played_today: []
};

let homeQuipDeck = [];
let homeLastShown = "";
let mascotBubbleTimer = null;

fetch("json/pinin-dialogues.json")
  .then((res) => res.json())
  .then((data) => {
    if (data && Array.isArray(data.idle_pokes)) {
      pininDialogues = data;
      homeQuipDeck = [];
    }
  })
  .catch(() => {});

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getContextualPininPool() {
  const pool = [...(pininDialogues.idle_pokes || [])];
  try {
    const todayStr = getDublinDateString();
    const savedToday = JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}state_${todayStr}`) || "null");
    if (!savedToday || !savedToday.completed) {
      pool.push(...(pininDialogues.not_played_today || []));
    } else if ((savedToday.totalScore || 0) >= 7000) {
      pool.push(...(pininDialogues.high_score_roasts || []));
    } else {
      pool.push(...(pininDialogues.low_score_roasts || []));
    }
  } catch (e) {}
  return pool.length > 0 ? pool : ["G'wan, drop a pin!"];
}

function onMascotClick(stageEl) {
  stageEl.classList.remove("jumping");
  void stageEl.offsetWidth;
  stageEl.classList.add("jumping");

  const bubble = document.getElementById("mascot-bubble");
  if (!bubble) return;

  if (homeQuipDeck.length === 0) {
    homeQuipDeck = shuffleArray(getContextualPininPool());
    if (homeQuipDeck.length > 1 && homeQuipDeck[homeQuipDeck.length - 1] === homeLastShown) {
      const lastIdx = homeQuipDeck.length - 1;
      [homeQuipDeck[0], homeQuipDeck[lastIdx]] = [homeQuipDeck[lastIdx], homeQuipDeck[0]];
    }
  }

  const line = homeQuipDeck.pop();
  homeLastShown = line;

  bubble.textContent = line;
  bubble.classList.remove("hidden");
  bubble.style.animation = "none";
  void bubble.offsetWidth;
  bubble.style.animation = "";

  clearTimeout(mascotBubbleTimer);
  mascotBubbleTimer = setTimeout(() => {
    bubble.classList.add("hidden");
  }, 3600);
}
let historyMapInstance = null;
let historyOverlayGroup = null;
let cachedRawGeoJson = null;
let cachedWaterGeoJson = null;
let cachedHistoryTowns = null;
let currentHistoryRounds = [];
let historyAnimTimers = [];
let historyRoundLayers = [];

async function ensureHistoryLeafletAssets() {
  if (!cachedRawGeoJson) {
    try {
      cachedRawGeoJson = await (await fetch("ireland.geojson")).json();
    } catch (e) {
      cachedRawGeoJson = null;
    }
  }
  if (!cachedWaterGeoJson) {
    try {
      cachedWaterGeoJson = await (await fetch("waterways.geojson")).json();
    } catch (e) {
      cachedWaterGeoJson = null;
    }
  }
  if (!cachedHistoryTowns) {
    try {
      const townsData = await (await fetch("towns.json")).json();
      cachedHistoryTowns = {};
      townsData.forEach((t) => {
        const name = (t.city || t.name || "").toLowerCase().trim();
        if (name) {
          cachedHistoryTowns[name] = { lat: parseFloat(t.lat), lng: parseFloat(t.lng || t.lon) };
        }
      });
    } catch (e) {
      cachedHistoryTowns = {};
    }
  }
}

function clearHistoryAnimTimers() {
  historyAnimTimers.forEach((id) => clearTimeout(id));
  historyAnimTimers = [];
}

function closeHistoryMapModal() {
  clearHistoryAnimTimers();
  document.getElementById("history-map-modal")?.classList.add("hidden");
}

function setActiveHistoryLegendRow(activeIdx) {
  document.querySelectorAll("#history-map-legend .hist-legend-row").forEach((el, i) => {
    el.classList.toggle("active-round", i === activeIdx);
  });

  historyRoundLayers.forEach((group, i) => {
    if (!group) return;
    const isFocused = activeIdx === null || i === activeIdx;

    if (group.poly) {
      group.poly.setStyle({
        opacity: isFocused ? 0.98 : 0.2,
        weight: activeIdx === i ? 3.5 : 2.5
      });
    }

    if (group.distMarker) {
      if (activeIdx === i) {
        if (!historyOverlayGroup.hasLayer(group.distMarker)) {
          group.distMarker.addTo(historyOverlayGroup);
        }
      } else if (historyOverlayGroup.hasLayer(group.distMarker)) {
        historyOverlayGroup.removeLayer(group.distMarker);
      }
    }
  });
}

function focusHistoryRound(idx) {
  if (!historyMapInstance || !currentHistoryRounds[idx]) return;
  const r = currentHistoryRounds[idx];
  if (typeof r.targetLat !== "number") return;

  setActiveHistoryLegendRow(idx);

  const targetLL = new L.LatLng(r.targetLat, r.targetLng);
  if (typeof r.guessLat === "number") {
    const guessLL = new L.LatLng(r.guessLat, r.guessLng);
    const bounds = L.latLngBounds([guessLL, targetLL]).extend(targetLL.toBounds(22000));
    historyMapInstance.fitBounds(bounds, { padding: new L.Point(48, 48), maxZoom: 9.5, animate: true });
  } else {
    historyMapInstance.setView(targetLL, 9, { animate: true });
  }
}

function replayHistoryMapAnimation() {
  if (!historyMapInstance || !historyOverlayGroup) return;
  clearHistoryAnimTimers();
  historyOverlayGroup.clearLayers();
  historyRoundLayers = [];
  setActiveHistoryLegendRow(null);
  historyMapInstance.setView(new L.LatLng(53.4, -7.9), 6.25, { animate: true });

  const ROUND_STAGGER_MS = 950;
  const LINE_DRAW_MS = 850;

  currentHistoryRounds.forEach((r, idx) => {
    if (typeof r.targetLat !== "number" || isNaN(r.targetLat)) return;

    const timerId = setTimeout(() => {
      const targetLL = new L.LatLng(r.targetLat, r.targetLng);
      const hasGuess = typeof r.guessLat === "number" && !isNaN(r.guessLat);
      historyRoundLayers[idx] = {};

      setActiveHistoryLegendRow(idx);

      const targetIcon = L.divIcon({
        className: "",
        html: `<div class="hist-target-pin">${idx + 1}</div>`,
        iconSize: new L.Point(24, 24),
        iconAnchor: new L.Point(12, 12)
      });

      const targetMarker = L.marker(targetLL, { icon: targetIcon })
        .bindPopup(`<strong>#${idx + 1} ${escapeHtml(r.name)}</strong><br>Co. ${escapeHtml(r.county)}`)
        .on("click", () => focusHistoryRound(idx))
        .addTo(historyOverlayGroup);

      historyRoundLayers[idx].targetMarker = targetMarker;

      if (hasGuess) {
        const guessLL = new L.LatLng(r.guessLat, r.guessLng);
        const userIcon = L.divIcon({
          className: "",
          html: `<div class="hist-user-pin"></div>`,
          iconSize: new L.Point(16, 16),
          iconAnchor: new L.Point(8, 8)
        });

        L.marker(guessLL, { icon: userIcon })
          .bindPopup(`Your Guess for <strong>${escapeHtml(r.name)}</strong><br>${Number(r.distance).toFixed(1)} km off`)
          .on("click", () => focusHistoryRound(idx))
          .addTo(historyOverlayGroup);

        const poly = L.polyline([guessLL, guessLL], {
          color: "#fbbf24",
          weight: 2.6,
          opacity: 0.95,
          dashArray: "6, 6"
        })
          .on("click", () => focusHistoryRound(idx))
          .addTo(historyOverlayGroup);

        historyRoundLayers[idx].poly = poly;

        // Pre-build the distance pill marker (kept hidden until this round is clicked)
        const midLat = (guessLL.lat + targetLL.lat) / 2;
        const midLng = (guessLL.lng + targetLL.lng) / 2;
        const distLabel = r.distance < 1
          ? `${(r.distance * 1000).toFixed(0)} m`
          : `${Number(r.distance).toFixed(1)} km`;

        historyRoundLayers[idx].distMarker = L.marker(new L.LatLng(midLat, midLng), {
          interactive: false,
          icon: L.divIcon({
            className: "",
            html: `<div class="hist-dist-pill">${distLabel}</div>`,
            iconSize: new L.Point(64, 20),
            iconAnchor: new L.Point(32, 10)
          })
        });

        const startTime = performance.now();
        function stepLine(now) {
          const rawT = Math.min((now - startTime) / LINE_DRAW_MS, 1);
          const easedT = 1 - Math.pow(1 - rawT, 3);

          const curLat = guessLL.lat + (targetLL.lat - guessLL.lat) * easedT;
          const curLng = guessLL.lng + (targetLL.lng - guessLL.lng) * easedT;
          poly.setLatLngs([guessLL, new L.LatLng(curLat, curLng)]);

          if (rawT < 1) {
            requestAnimationFrame(stepLine);
          } else if (idx === currentHistoryRounds.length - 1) {
            const resetTimer = setTimeout(() => setActiveHistoryLegendRow(null), 650);
            historyAnimTimers.push(resetTimer);
          }
        }
        requestAnimationFrame(stepLine);
      }
    }, idx * ROUND_STAGGER_MS);

    historyAnimTimers.push(timerId);
  });
}


async function openHistoryMapModal(dateStr) {
  const game = getAllCompletedGames().find((g) => g.date === dateStr);
  if (!game) return;

  const modal = document.getElementById("history-map-modal");
  const titleEl = document.getElementById("history-map-title");
  const subEl = document.getElementById("history-map-sub");
  const legendEl = document.getElementById("history-map-legend");
  if (!modal) return;

  titleEl.textContent = `Daily #${game.dailyNum} (${game.date}) — ${Number(game.totalScore).toLocaleString()} pts`;
  modal.classList.remove("hidden");

  await ensureHistoryLeafletAssets();

  currentHistoryRounds = (Array.isArray(game.roundHistory) ? game.roundHistory : []).map((r) => {
    const lookup = cachedHistoryTowns[(r.name || "").toLowerCase().trim()] || {};
    return {
      ...r,
      targetLat: r.targetLat ?? lookup.lat,
      targetLng: r.targetLng ?? lookup.lng
    };
  });

  const hasUserPins = currentHistoryRounds.some((r) => typeof r.guessLat === "number" && !isNaN(r.guessLat));
  subEl.textContent = hasUserPins
    ? "Blue = Your Pin • Emerald/Gold = Actual Place • Tap a row to focus"
    : "Emerald/Gold = Actual Places • Tap a row to focus";

  legendEl.innerHTML = currentHistoryRounds
    .map((r, i) => `
      <div class="hist-legend-row" onclick="focusHistoryRound(${i})">
        <span><strong style="color:#fbbf24;">#${i + 1}</strong> ${escapeHtml(r.name)} <span style="color:#94a3b8;">(${escapeHtml(r.county)})</span></span>
        <span style="font-weight:700; color:#34d399;">${Number(r.distance).toFixed(1)} km • ${Number(r.score).toLocaleString()} pts</span>
      </div>
    `)
    .join("");

  if (!historyMapInstance && typeof L !== "undefined") {
    historyMapInstance = L.map("history-leaflet-map", {
      center: new L.LatLng(53.4, -7.9),
      zoom: 6.25,
      minZoom: 6,
      zoomSnap: 0.25,
      preferCanvas: true,
      attributionControl: false
    });

    if (cachedRawGeoJson) {
      L.geoJSON(cachedRawGeoJson, {
        style: {
          fillColor: "#15803d",
          fillOpacity: 0.92,
          color: "#052e16",
          weight: 1.1
        },
        interactive: false
      }).addTo(historyMapInstance);
    }

    if (cachedWaterGeoJson) {
      L.geoJSON(cachedWaterGeoJson, {
        style: {
          fillColor: "#0f2942",
          fillOpacity: 0.9,
          color: "#1e4976",
          weight: 1.0,
          opacity: 0.75
        },
        interactive: false
      }).addTo(historyMapInstance);
    }

    historyOverlayGroup = L.layerGroup().addTo(historyMapInstance);
  }

  setTimeout(() => {
    historyMapInstance?.invalidateSize();
    replayHistoryMapAnimation();
  }, 80);
}
