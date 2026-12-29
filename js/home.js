const LAUNCH_DATE = "2026-12-29";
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
  const text = `Éire Daily #${dailyNum} — ${score.toLocaleString()}/10,000\n${emojis}\nPlay today's challenge: ${homeUrl}`;
  navigator.clipboard.writeText(text).then(() => {
    const prev = btnEl.textContent;
    btnEl.textContent = "Copied!";
    setTimeout(() => {
      btnEl.textContent = prev;
    }, 1800);
  });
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

function renderUserPill(container, user) {
  const firstName = (user.user_metadata?.full_name || user.email || "Player").split(" ")[0];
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
  nameSpan.textContent = firstName;
  pill.appendChild(nameSpan);

  const signoutBtn = document.createElement("button");
  signoutBtn.className = "signout-link";
  signoutBtn.textContent = "Sign out";
  signoutBtn.onclick = signOutUser;
  pill.appendChild(signoutBtn);

  container.appendChild(pill);
}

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
                  <span>${idx + 1}. <strong>${r.name}</strong> (${r.county})</span>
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
                <div class="history-title">Daily #${g.dailyNum} <span class="history-date">${g.date}</span></div>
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
              <button class="secondary-btn history-copy-btn" onclick="copyHistoryShare(${g.dailyNum}, ${g.totalScore}, '${emojis}', this)">
                Copy Score for WhatsApp
              </button>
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
    renderGoogleSignInButton(authContainer);
    try {
      const user = await syncAllDailyScores(STORAGE_PREFIX);
      if (user) {
        renderUserPill(authContainer, user);
        refreshDashboardUI();
      }
    } catch (err) {
      console.warn("Supabase sync skipped:", err);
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
  if (["howto", "stats", "history"].includes(initialHash)) {
    switchTab(initialHash);
  }
})();
