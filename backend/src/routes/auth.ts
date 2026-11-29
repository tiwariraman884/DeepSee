import { Router } from "express";
import { dbExecute, dbQueryOne, parseJsonField } from "../db/adapter";
import crypto from "crypto";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { validate } from "../lib/validate";
import { loginSchema, signupSchema, profilePatchSchema } from "../lib/validation";
import { requireAuth } from "../lib/authMiddleware";
import { recordAuditEvent } from "../lib/auditLog";

const router = Router();

const SECRET = process.env.AUTH_SECRET || process.env.SESSION_SECRET;
if (!SECRET) {
  throw new Error("AUTH_SECRET or SESSION_SECRET must be set");
}

function b64url(data: string): string {
  return Buffer.from(data).toString("base64url");
}

function fromB64url(data: string): string {
  return Buffer.from(data, "base64url").toString("utf8");
}

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith("$2")) return bcrypt.compare(plain, stored);
  const sha = crypto.createHash("sha256").update(plain ***REMOVED*** SECRET!).digest("hex");
  return sha === stored;
}

function issueToken(res: any, user: { id: string; role: string; email?: string }) {
  const now = Math.floor(Date.now() / 1000);
  const full = { id: user.id, email: user.email || "", role: user.role, iat: now, exp: now ***REMOVED*** 60 * 60 * 24 * 7 };
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(full));
  const unsigned = ***REMOVED***${header}.${body}***REMOVED***;
  const sig = crypto.createHmac("sha256", SECRET!).update(unsigned).digest("base64url");
  const token = ***REMOVED***${unsigned}.${sig}***REMOVED***;

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 7 * 1000,
  };

  res.cookie("auth-token", token, cookieOptions);
  res.cookie("session_token", token, cookieOptions);
  return token;
}

router.post("/login", validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await dbQueryOne<any>("SELECT * FROM users WHERE LOWER(email) = LOWER($1)", [email]);
    if (!user) {
      await recordAuditEvent({ actorType: "anonymous", action: "auth.login.failed", targetType: "user", targetId: email, outcome: "failure" });
      return res.status(401).json({ error: { message: "Invalid email or password." } });
    }

    const storedHash = user.password_hash ?? user.password ?? "";
    const valid = await verifyPassword(password, storedHash);
    if (!valid) {
      await recordAuditEvent({ actorId: user.id, actorType: user.role === "admin" ? "admin" : "user", action: "auth.login.failed", targetType: "user", targetId: user.id, outcome: "failure" });
      return res.status(401).json({ error: { message: "Invalid email or password." } });
    }

    if (!storedHash.startsWith("$2")) {
      const upgraded = await hashPassword(password);
      await dbExecute("UPDATE users SET password_hash = $1, password = '' WHERE id = $2", [upgraded, user.id]);
    }

    issueToken(res, user);
    if (user.role === "admin") {
      await recordAuditEvent({ actorId: user.id, actorType: "admin", action: "auth.login.admin", targetType: "user", targetId: user.id, outcome: "success" });
    }
    return res.json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    // Log server-side only. ***REMOVED***err.message***REMOVED*** from SQLite/bcrypt can carry table
    // names, file paths and query text — never return it to an unauthenticated
    // caller.
    console.error("[Auth] Login failed:", err);
    return res.status(500).json({ error: { message: "Login failed. Please try again." } });
  }
});

router.post("/signup", validate(signupSchema), async (req, res) => {
  const { name, email, password } = req.body;

  try {
    const existing = await dbQueryOne<any>("SELECT id FROM users WHERE LOWER(email) = LOWER($1)", [email]);
    if (existing) return res.status(409).json({ error: { message: "An account with this email already exists." } });

    const id = randomUUID();
    const now = new Date().toISOString();
    const hash = await hashPassword(password);
    await dbExecute(
      "INSERT INTO users (id, name, email, password, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [id, name, email, "", hash, "user", now]
    );

    const user = { id, name, email, role: "user" };
    issueToken(res, user);
    await recordAuditEvent({ actorId: id, actorType: "user", action: "auth.signup", targetType: "user", targetId: id, outcome: "success" });
    return res.status(201).json({ success: true, user });
  } catch (err) {
    console.error("[Auth] Signup failed:", err);
    return res.status(500).json({ error: { message: "Could not create account. Please try again." } });
  }
});

router.post("/logout", (req, res) => {
  res.clearCookie("auth-token", { path: "/" });
  res.clearCookie("session_token", { path: "/" });
  return res.json({ success: true });
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    const userId = (req as any).user.id;
    const user = await dbQueryOne<any>("SELECT * FROM users WHERE id = $1", [userId]);
    if (!user) return res.status(404).json({ error: { message: "User not found" } });

    let avatar = "";
    let organization = "";
    try {
      const sRow = await dbQueryOne<any>("SELECT settings_json FROM user_settings WHERE user_id = $1", [userId]);
      if (sRow?.settings_json) {
        const s = parseJsonField<any>(sRow.settings_json, {});
        avatar = s.profile?.avatar || "";
        organization = s.profile?.organization || "";
      }
    } catch {}

    return res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role, avatar, organization } });
  } catch (err) {
    console.error("[Auth] /me failed:", err);
    return res.status(500).json({ error: { message: "Could not load the current user." } });
  }
});

// Profile updates are validated. The target user id is ALWAYS taken from the
// verified token (never the body), so this cannot be used to edit another row.
// Note: ***REMOVED***role***REMOVED*** is deliberately absent from the schema — a user can never
// escalate their own privileges through this endpoint.
router.patch("/profile", requireAuth, validate(profilePatchSchema), async (req, res) => {
  try {
    const userId = (req as any).user.id;

    const { fullName, name, email, organization, avatar } = req.body;
    const newName = fullName || name;

    if (newName) await dbExecute("UPDATE users SET name = $1 WHERE id = $2", [newName, userId]);
    if (email) { try { await dbExecute("UPDATE users SET email = $1 WHERE id = $2", [email, userId]); } catch {} }

    let currentSettings: any = {};
    const sRow = await dbQueryOne<any>("SELECT settings_json FROM user_settings WHERE user_id = $1", [userId]);
    if (sRow?.settings_json) { currentSettings = parseJsonField<any>(sRow.settings_json, {}); }
    currentSettings.profile = {
      ...(currentSettings.profile || {}),
      fullName: newName || currentSettings.profile?.fullName || "",
      email: email || currentSettings.profile?.email || "",
      organization: organization !== undefined ? organization : currentSettings.profile?.organization,
      avatar: avatar !== undefined ? avatar : currentSettings.profile?.avatar,
    };
    const jsonStr = JSON.stringify(currentSettings);
    await dbExecute(
      "INSERT INTO user_settings (user_id, settings_json, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT(user_id) DO UPDATE SET settings_json = EXCLUDED.settings_json, updated_at = EXCLUDED.updated_at",
      [userId, jsonStr]
    );

    const user = await dbQueryOne<any>("SELECT * FROM users WHERE id = $1", [userId]);
    return res.json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role, avatar: currentSettings.profile?.avatar || "", organization: currentSettings.profile?.organization || "" } });
  } catch (err) {
    console.error("[Auth] Profile update failed:", err);
    return res.status(500).json({ error: { message: "Could not update the profile." } });
  }
});

router.put("/profile", (req, res, next) => {
  (req as any).method = "PATCH";
  (router as any).handle(req, res, next);
});

router.post("/change-password", requireAuth, async (req, res) => {
  try {
    const userId = (req as any).user?.id;
    const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (!currentPassword || newPassword.length < 8) {
      return res.status(400).json({ error: { message: "currentPassword and newPassword (min 8 chars) are required." } });
    }

    const user = await dbQueryOne<any>("SELECT * FROM users WHERE id = $1", [userId]);
    if (!user) return res.status(404).json({ error: { message: "User not found." } });

    const storedHash = user.password_hash ?? user.password ?? "";
    const valid = await verifyPassword(currentPassword, storedHash);
    if (!valid) {
      await recordAuditEvent({ actorId: userId, actorType: user.role === "admin" ? "admin" : "user", action: "auth.password_change", targetType: "user", targetId: userId, outcome: "failure" });
      return res.status(401).json({ error: { message: "Current password is incorrect." } });
    }

    const newHash = await hashPassword(newPassword);
    // Subtract 1s from iat or add 1s to password_changed_at so the newly issued token has iat >= password_changed_at
    const changedAt = new Date(Date.now() - 1000).toISOString();
    await dbExecute("UPDATE users SET password_hash = $1, password = '', password_changed_at = $2 WHERE id = $3", [newHash, changedAt, userId]);

    issueToken(res, user);
    await recordAuditEvent({ actorId: userId, actorType: user.role === "admin" ? "admin" : "user", action: "auth.password_change", targetType: "user", targetId: userId, outcome: "success" });
    return res.json({ success: true });
  } catch (err) {
    console.error("[Auth] Password change failed:", err);
    return res.status(500).json({ error: { message: "Could not update password." } });
  }
});

export default router;
