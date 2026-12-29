// Replace these two values from Supabase Dashboard -> Project Settings -> API
const SUPABASE_URL = "https://pywuywhhwoybldmnofab.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Z4XL4J1qzNTDQwjlCaUVbw_12nfhowW";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Trigger Google OAuth Sign-In (preserves /Bailte/ subpath on GitHub Pages)
async function signInWithGoogle() {
  const redirectTo = new URL("index.html", window.location.href).href;
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo }
  });
  if (error) {
    console.error("Google sign-in error:", error.message);
    alert("Could not start Google sign-in. Please try again.");
  }
}

// Sign out and refresh UI
async function signOutUser() {
  await sb.auth.signOut();
  window.location.reload();
}

// Return the active Supabase user or null
async function getCurrentUser() {
  const { data: { session } } = await sb.auth.getSession();
  return session?.user || null;
}

// Upsert a completed daily game to public.daily_scores
async function pushGameToCloud(user, gamePayload) {
  if (!user || !gamePayload?.completed) return;

  const { error } = await sb.from("daily_scores").upsert(
    {
      user_id: user.id,
      daily_date: gamePayload.date,
      daily_num: gamePayload.dailyNum,
      total_score: gamePayload.totalScore,
      round_history: gamePayload.roundHistory
    },
    { onConflict: "user_id,daily_date" }
  );

  if (error) {
    console.error("Cloud save failed:", error.message);
  }
}

// Bi-directional sync between localStorage and Supabase daily_scores
async function syncAllDailyScores(storagePrefix = "eire_daily_") {
  const user = await getCurrentUser();
  if (!user) return null;

  // 1. Gather all completed local games
  const localGames = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(`${storagePrefix}state_`)) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key));
        if (parsed && parsed.completed) {
          const dateStr = parsed.date || key.replace(`${storagePrefix}state_`, "");
          localGames[dateStr] = { ...parsed, date: dateStr };
        }
      } catch (e) {}
    }
  }

  // 2. Fetch existing cloud rows for this user
  const { data: cloudRows, error } = await sb
    .from("daily_scores")
    .select("*")
    .order("daily_date", { ascending: true });

  if (error) {
    console.error("Cloud fetch failed:", error.message);
    return user;
  }

  const cloudByDate = {};
  (cloudRows || []).forEach((row) => {
    cloudByDate[row.daily_date] = row;
  });

  // 3. Push any local games missing from cloud (or with a higher score)
  for (const [dateStr, localGame] of Object.entries(localGames)) {
    const cloudMatch = cloudByDate[dateStr];
    if (!cloudMatch || localGame.totalScore > cloudMatch.total_score) {
      await pushGameToCloud(user, localGame);
      cloudByDate[dateStr] = {
        daily_date: dateStr,
        daily_num: localGame.dailyNum,
        total_score: localGame.totalScore,
        round_history: localGame.roundHistory
      };
    }
  }

  // 4. Write merged cloud scores into localStorage and recalculate streaks
  const sortedDates = Object.keys(cloudByDate).sort();
  let streak = 0;
  let maxStreak = 0;
  let prevDate = null;

  sortedDates.forEach((dateStr) => {
    const row = cloudByDate[dateStr];
    localStorage.setItem(
      `${storagePrefix}state_${dateStr}`,
      JSON.stringify({
        date: dateStr,
        dailyNum: row.daily_num,
        totalScore: row.total_score,
        roundHistory: row.round_history,
        completed: true
      })
    );

    if (prevDate) {
      const d1 = new Date(`${prevDate}T12:00:00Z`);
      const d2 = new Date(`${dateStr}T12:00:00Z`);
      const diffDays = Math.round((d2 - d1) / 86400000);
      streak = diffDays === 1 ? streak + 1 : 1;
    } else {
      streak = 1;
    }
    maxStreak = Math.max(maxStreak, streak);
    prevDate = dateStr;
  });

  if (sortedDates.length > 0) {
    localStorage.setItem(
      `${storagePrefix}stats`,
      JSON.stringify({
        played: sortedDates.length,
        streak,
        maxStreak,
        lastCompletedDate: sortedDates[sortedDates.length - 1]
      })
    );
  }

  return user;
}

sb.auth.onAuthStateChange(async (event, session) => {
  if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session?.user) {
    await syncAllDailyScores("eire_daily_");
    if (typeof renderUserPill === "function" && typeof refreshDashboardUI === "function") {
      const authContainer = document.getElementById("auth-controls");
      if (authContainer) renderUserPill(authContainer, session.user);
      refreshDashboardUI();
    }
  }
});
