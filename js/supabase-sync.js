const SUPABASE_URL = ["https://pywuywhhwoybldmnofab", ".supabase.co"].join("");
const SUPABASE_ANON_KEY = "sb_publishable_Z4XL4J1qzNTDQwjlCaUVbw_12nfhowW";

const sb = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const IRISH_COUNTIES = [
  "Antrim", "Armagh", "Carlow", "Cavan", "Clare", "Cork", "Derry", "Donegal",
  "Down", "Dublin", "Fermanagh", "Galway", "Kerry", "Kildare", "Kilkenny",
  "Laois", "Leitrim", "Limerick", "Longford", "Louth", "Mayo", "Meath",
  "Monaghan", "Offaly", "Roscommon", "Sligo", "Tipperary", "Tyrone",
  "Waterford", "Westmeath", "Wexford", "Wicklow"
];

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

// Ensure user has a row in public.profiles (preserves custom display_name if set)
async function ensureUserProfile(user) {
  if (!user) return null;

  const { data: existing } = await sb
    .from("profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const savedCustomName = localStorage.getItem("eire_daily_display_name");
  const googleName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    (user.email ? user.email.split("@")[0] : "Player");
  const googleAvatar = user.user_metadata?.avatar_url || null;

  const resolvedName =
    (existing?.display_name && existing.display_name !== "Player" ? existing.display_name : null) ||
    savedCustomName ||
    googleName;

  const payload = {
    user_id: user.id,
    display_name: resolvedName,
    avatar_url: googleAvatar || existing?.avatar_url || null,
    county: existing?.county || localStorage.getItem("eire_daily_county") || null,
    updated_at: new Date().toISOString()
  };

  const { data, error } = await sb
    .from("profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select()
    .single();

  if (error) {
    console.error("Profile sync failed:", error.message);
    return existing || payload;
  }

  if (data?.display_name) {
    localStorage.setItem("eire_daily_display_name", data.display_name);
  }
  if (data?.county) {
    localStorage.setItem("eire_daily_county", data.county);
  }
  return data;
}

// Save player's custom Display Name
async function updateUserDisplayName(newName) {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in first." };

  const cleanName = (newName || "").trim().slice(0, 24);
  if (!cleanName) return { error: "Please enter a display name." };

  const currentCounty = localStorage.getItem("eire_daily_county") || null;

  const { data, error } = await sb
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        display_name: cleanName,
        avatar_url: user.user_metadata?.avatar_url || null,
        county: currentCounty,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id" }
    )
    .select()
    .single();

  if (error) {
    console.error("Failed to save display name:", error.message);
    return { error: error.message };
  }

  localStorage.setItem("eire_daily_display_name", cleanName);
  return { data };
}

// Save player's chosen Home County without overwriting their custom Display Name
async function updateUserCounty(county) {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in first." };

  const cleanCounty = IRISH_COUNTIES.includes(county) ? county : null;
  const currentName =
    localStorage.getItem("eire_daily_display_name") ||
    user.user_metadata?.full_name ||
    (user.email ? user.email.split("@")[0] : "Player");

  const { data, error } = await sb
    .from("profiles")
    .upsert(
      {
        user_id: user.id,
        display_name: currentName,
        avatar_url: user.user_metadata?.avatar_url || null,
        county: cleanCounty,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id" }
    )
    .select()
    .single();

  if (error) {
    console.error("Failed to save county:", error.message);
    return { error: error.message };
  }

  if (cleanCounty) {
    localStorage.setItem("eire_daily_county", cleanCounty);
  } else {
    localStorage.removeItem("eire_daily_county");
  }
  return { data };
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

  await ensureUserProfile(user);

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
    .eq("user_id", user.id)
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

// =========================================
// LEADERBOARD & PRIVATE GROUPS API
// =========================================

async function fetchLeaderboard(scope, period, todayStr, groupId = null) {
  const { data, error } = await sb.rpc("get_leaderboard", {
    p_scope: scope,
    p_period: period,
    p_today: todayStr,
    p_group_id: groupId
  });
  if (error) {
    console.error("Leaderboard fetch failed:", error.message);
    return [];
  }
  return data || [];
}

async function fetchCountyLeaderboard(period, todayStr) {
  const { data, error } = await sb.rpc("get_county_leaderboard", {
    p_period: period,
    p_today: todayStr
  });
  if (error) {
    console.error("County leaderboard fetch failed:", error.message);
    return [];
  }
  return data || [];
}

async function getUserGroups() {
  const user = await getCurrentUser();
  if (!user) return [];

  const { data: memberships, error } = await sb
    .from("group_members")
    .select("group_id, groups(id, name, invite_code, created_by)")
    .eq("user_id", user.id);

  if (error) {
    console.error("Fetch groups failed:", error.message);
    return [];
  }
  return (memberships || [])
    .map((m) => m.groups)
    .filter(Boolean);
}

function generateInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

const MAX_CREATED_GROUPS = 5;
const MAX_JOINED_GROUPS = 10;

async function createPrivateGroup(groupName) {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in to create a group." };

  const cleanName = (groupName || "").trim().slice(0, 32);
  if (!cleanName) return { error: "Enter a group name." };

  // Check how many leagues this user has already created
  const { count: createdCount, error: countErr } = await sb
    .from("groups")
    .select("*", { count: "exact", head: true })
    .eq("created_by", user.id);

  if (!countErr && (createdCount || 0) >= MAX_CREATED_GROUPS) {
    return { error: `You can create up to ${MAX_CREATED_GROUPS} private leagues.` };
  }

  const inviteCode = generateInviteCode();
  const { data: group, error: createErr } = await sb
    .from("groups")
    .insert({
      name: cleanName,
      invite_code: inviteCode,
      created_by: user.id
    })
    .select()
    .single();

  if (createErr) {
    console.error("Create group failed:", createErr.message);
    if (createErr.message.toLowerCase().includes("row-level security")) {
      return { error: `You have reached the limit of ${MAX_CREATED_GROUPS} created leagues.` };
    }
    return { error: createErr.message };
  }

  const { error: joinErr } = await sb
    .from("group_members")
    .insert({ group_id: group.id, user_id: user.id });

  if (joinErr) {
    console.error("Auto-join group failed:", joinErr.message);
    return { error: joinErr.message };
  }

  return { group };
}

async function joinPrivateGroupByCode(rawCode) {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in to join a group." };

  const code = (rawCode || "").trim().toUpperCase();
  if (!code) return { error: "Enter an invite code." };

  // Check total memberships cap
  const { count: joinedCount, error: countErr } = await sb
    .from("group_members")
    .select("*", { count: "exact", head: true })
    .eq("user_id", user.id);

  if (!countErr && (joinedCount || 0) >= MAX_JOINED_GROUPS) {
    return { error: `You can belong to at most ${MAX_JOINED_GROUPS} leagues. Leave one first.` };
  }

  const { data: group, error: findErr } = await sb
    .from("groups")
    .select("*")
    .eq("invite_code", code)
    .maybeSingle();

  if (findErr || !group) {
    return { error: "No group found with that invite code." };
  }

  const { error: joinErr } = await sb
    .from("group_members")
    .upsert(
      { group_id: group.id, user_id: user.id },
      { onConflict: "group_id,user_id" }
    );

  if (joinErr) {
    console.error("Join group failed:", joinErr.message);
    return { error: joinErr.message };
  }

  return { group };
}

async function leavePrivateGroup(groupId) {
  const user = await getCurrentUser();
  if (!user || !groupId) return;

  const { data: group } = await sb
    .from("groups")
    .select("created_by")
    .eq("id", groupId)
    .maybeSingle();

  // Remove membership row first
  await sb
    .from("group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", user.id);

  // If current user created this league, delete the group row to free up their creation slot
  if (group && group.created_by === user.id) {
    const { error } = await sb
      .from("groups")
      .delete()
      .eq("id", groupId)
      .eq("created_by", user.id);

    if (error) {
      console.error("Failed to delete group:", error.message);
    }
  }
}
