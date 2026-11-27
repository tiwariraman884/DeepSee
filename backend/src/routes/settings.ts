import { Router } from "express";
import { getDb } from "../db";
import { requireAuth, requireAdmin } from "../lib/authMiddleware";
import { validate } from "../lib/validate";
import { settingsPatchSchema } from "../lib/validation";
import { internalServerError } from "../lib/httpErrors";

const router = Router();

const DEFAULT_SETTINGS = {
  // Neutral defaults. This used to be "DeepSea Admin" / "admin@deepsea.io" /
  // "DeepSea Research Lab", which meant GET /api/settings returned an
  // administrator identity to ANY authenticated user whose row had no saved
  // settings yet — and /reset wrote that identity back into their profile.
  profile: { fullName: "", email: "", organization: "", avatar: "" },
  notifications: { critical: true, weeklyDigest: true, droneUpdates: false, emergency: true, oceanHealth: false, speciesMonitoring: false, aiRecommendations: true, missionStatus: false, email: true, push: true, sms: false },
  region: "Coral Triangle",
  theme: "dark",
};

/**
 * Resolve the caller's user id from the VERIFIED identity attached by
 * requireAuth. There is deliberately no fallback:
 *
 *  - the previous version decoded the cookie payload WITHOUT verifying its
 *    signature, so a forged/unsigned cookie could select another user's row;
 *  - if that failed it silently substituted the admin account, so an
 *    authenticated non-admin read and wrote the administrator's settings.
 *
 * requireAuth runs first on every route below, so req.user is always present;
 * a missing id is surfaced as a 401 rather than guessed.
 */
function getUserIdFromReq(req: any): string | null {
  const user = req.user;
  return typeof user?.id === "string" && user.id ? user.id : null;
}

function getMergedSettings(db: any, userId: string) {
  // Exact id match only. ***REMOVED***WHERE id = ? OR email = 'admin@deepsea.io'***REMOVED*** returned
  // the ADMIN row whenever the caller's id was not found, leaking another
  // account's identity and settings.
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
  const row = db.prepare("SELECT user_id, settings_json FROM user_settings WHERE user_id = ?").get(userId) as any;
  let saved: any = {};
  if (row?.settings_json) { try { saved = JSON.parse(row.settings_json); } catch {} }

  return {
    // Identity comes from the users table (the verified session), never from a
    // fabricated default.
    profile: {
      ...DEFAULT_SETTINGS.profile,
      ...(saved.profile || {}),
      fullName: saved?.profile?.fullName || user?.name || "",
      email: saved?.profile?.email || user?.email || "",
    },
    notifications: { ...DEFAULT_SETTINGS.notifications, ...(saved.notifications || {}) },
    region: saved.region || DEFAULT_SETTINGS.region,
    theme: saved.theme || DEFAULT_SETTINGS.theme,
  };
}

router.get("/", requireAuth, (req, res) => {
  try {
    const db = getDb();
    const userId = getUserIdFromReq(req);
    if (!userId) return res.status(401).json({ error: "Authentication required" });
    return res.json(getMergedSettings(db, userId));
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.patch("/", requireAdmin, validate(settingsPatchSchema), (req, res) => {
  try {
    const db = getDb();
    const userId = getUserIdFromReq(req);
    if (!userId) return res.status(401).json({ error: "Authentication required" });
    const current = getMergedSettings(db, userId);
    const patch = req.body;

    const nextProfile = { ...current.profile, ...(patch.profile || {}) };
    const nextNotifications = { ...current.notifications, ...(patch.notifications || {}) };
    const nextRegion = patch.region !== undefined ? patch.region : current.region;
    const nextTheme = patch.theme !== undefined ? patch.theme : current.theme;

    const nextSettings = { profile: nextProfile, notifications: nextNotifications, region: nextRegion, theme: nextTheme };

    if (patch.profile) {
      if (patch.profile.fullName) db.prepare("UPDATE users SET name = ? WHERE id = ?").run(patch.profile.fullName, userId);
      if (patch.profile.email) { try { db.prepare("UPDATE users SET email = ? WHERE id = ?").run(patch.profile.email, userId); } catch {} }
    }

    const jsonStr = JSON.stringify(nextSettings);
    const exists = db.prepare("SELECT user_id FROM user_settings WHERE user_id = ?").get(userId);
    if (exists) {
      db.prepare("UPDATE user_settings SET settings_json = ?, updated_at = datetime('now') WHERE user_id = ?").run(jsonStr, userId);
    } else {
      db.prepare("INSERT INTO user_settings (user_id, settings_json, updated_at) VALUES (?, ?, datetime('now'))").run(userId, jsonStr);
    }

    return res.json(nextSettings);
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.put("/", requireAdmin, (req, res, next) => {
  (req as any).method = "PATCH";
  (router as any).handle(req, res, next);
});

router.post("/export", requireAuth, (req, res) => {
  try {
    const db = getDb();
    const userId = getUserIdFromReq(req);
    if (!userId) return res.status(401).json({ error: "Authentication required" });
    const data = getMergedSettings(db, userId);
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", ***REMOVED***attachment; filename="deepsea-settings-${Date.now()}.json"***REMOVED***);
    return res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    return internalServerError(res, err);
  }
});

router.post("/reset", requireAdmin, (req, res) => {
  try {
    const db = getDb();
    const userId = getUserIdFromReq(req);
    if (!userId) return res.status(401).json({ error: "Authentication required" });
    db.prepare("INSERT OR REPLACE INTO user_settings (user_id, settings_json, updated_at) VALUES (?, ?, datetime('now'))").run(userId, JSON.stringify(DEFAULT_SETTINGS));
    // Re-read through the merge so the response reflects the real user row
    // (name/email), not the neutral defaults.
    return res.json(getMergedSettings(db, userId));
  } catch (err) {
    return internalServerError(res, err);
  }
});

export default router;
