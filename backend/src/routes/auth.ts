import { Router } from "express";
import { dbExecute, dbQueryOne, parseJsonField } from "../db/adapter";
import crypto from "crypto";
import { randomUUID } from "crypto";
import bcrypt from "bcryptjs";
import { validate } from "../lib/validate";
import { loginSchema, signupSchema, profilePatchSchema } from "../lib/validation";
import { requireAuth } from "../lib/authMiddleware";
import { revokeToken } from "../lib/authMiddleware";
import { bumpSessionVersion, newSessionId } from "../lib/sessionRevocation";
import { recordAuditEvent } from "../lib/auditLog";
import { rateLimit } from "../lib/rateLimit";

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
  const sha = crypto.createHash("sha256").update(plain + SECRET!).digest("hex");
  return sha === stored;
}

function issueToken(res: any, user: { id: string; role: string; email?: string }, sessionVersion?: number) {
  const now = Math.floor(Date.now() / 1000);
  const ver = sessionVersion ?? 0;
  // `jti` is the ONLY thing persisted on revocation; `ver` binds the token to
  // the user's current session version so password change/reset can invalidate
  // it without comparing second-resolution timestamps (VFD-06).
  const full = {
    id: user.id,
    email: user.email || "",
    role: user.role,
    iat: now,
    exp: now + 60 * 60 * 24 * 7,
    jti: newSessionId(),
    ver,
  };
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(full));
  const unsigned = `${header}.${body}`;
  const sig = crypto.createHmac("sha256", SECRET!).update(unsigned).digest("base64url");
  const token = `${unsigned}.${sig}`;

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

    issueToken(res, user, Number(user.session_version ?? 0));
    if (user.role === "admin") {
      await recordAuditEvent({ actorId: user.id, actorType: "admin", action: "auth.login.admin", targetType: "user", targetId: user.id, outcome: "success" });
    }
    return res.json({ success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) {
    // Log server-side only. `err.message` from SQLite/bcrypt can carry table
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
    issueToken(res, user, 0);
    await recordAuditEvent({ actorId: id, actorType: "user", action: "auth.signup", targetType: "user", targetId: id, outcome: "success" });
    return res.status(201).json({ success: true, user });
  } catch (err) {
    console.error("[Auth] Signup failed:", err);
    return res.status(500).json({ error: { message: "Could not create account. Please try again." } });
  }
});

router.post("/logout", async (req, res) => {
  // Revoke the token PERSISTENTLY so it cannot be replayed during its remaining
  // lifetime — after a restart or against another instance — even if the
  // caller retains a copy of the cookie. Only the token's opaque `jti` is
  // stored, never the token itself.
  const tokenFromHeader = req.headers.authorization?.startsWith("Bearer ")
    ? req.headers.authorization.slice(7)
    : null;
  const tokenFromCookie = req.cookies?.["auth-token"] || req.cookies?.session_token;
  const rawToken = tokenFromHeader ?? tokenFromCookie;
  if (rawToken) {
    try {
      await revokeToken(rawToken);
    } catch (err) {
      // Fail closed: if revocation could not be persisted, tell the client the
      // logout did not take effect rather than implying the token is dead.
      console.error("[Auth] Logout revocation failed:", err);
      return res.status(503).json({
        error: { message: "Could not complete logout. Please retry." },
        code: "REVOCATION_UNAVAILABLE",
      });
    }
  }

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
// Note: `role` is deliberately absent from the schema — a user can never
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

// PUT /profile is a legacy alias — call the same handler directly instead of
// mutating req.method and re-routing through the internal router handle.
router.put("/profile", requireAuth, validate(profilePatchSchema), async (req, res) => {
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
    console.error("[Auth] Profile update (PUT) failed:", err);
    return res.status(500).json({ error: { message: "Could not update the profile." } });
  }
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
    const changedAt = new Date().toISOString();
    // Invalidate every session issued before this change by incrementing the
    // user's session version FIRST, then writing the new password. The token
    // minted below embeds the new version (VFD-06). No timestamps are
    // compared, so a change and the old token's `iat` landing in the same
    // second can no longer let the old token survive.
    const newVersion = await bumpSessionVersion(userId);
    await dbExecute("UPDATE users SET password_hash = $1, password = '', password_changed_at = $2 WHERE id = $3", [newHash, changedAt, userId]);

    issueToken(res, user, newVersion);
    await recordAuditEvent({ actorId: userId, actorType: user.role === "admin" ? "admin" : "user", action: "auth.password_change", targetType: "user", targetId: userId, outcome: "success" });
    return res.json({ success: true });
  } catch (err) {
    console.error("[Auth] Password change failed:", err);
    return res.status(500).json({ error: { message: "Could not update password." } });
  }
});

// Rate limiters for the password-reset flow — scoped so they don't share
// counters with the general API or login limiters.
// forgot-password: 5 requests per IP per 15 minutes (bcrypt work is expensive).
// reset-password:  10 requests per IP per 15 minutes.
const forgotPasswordLimiter = rateLimit(5, 15 * 60_000, "forgot-password");
const resetPasswordLimiter  = rateLimit(10, 15 * 60_000, "reset-password");

/**
 * POST /api/auth/forgot-password
 *
 * Initiates a password reset.
 *
 * Security properties:
 *   - Response body is IDENTICAL whether or not the account exists (prevents
 *     account enumeration).
 *   - The raw token is NEVER returned in the HTTP response or logged to any
 *     output visible over the network.
 *   - When RESET_TOKEN_DELIVERY=log the raw token is written to stderr for
 *     local development and testing only. In all other configurations the
 *     token is delivered through an out-of-band channel (not yet wired) and
 *     the endpoint fails closed: the token is stored hashed but unreachable
 *     until a delivery channel is configured.
 *   - Token lifetime: 1 hour.
 *   - Stored as a bcrypt hash (cost 10); a DB read cannot replay the token.
 *   - Rate-limited: 5 requests per IP per 15 minutes.
 */
router.post("/forgot-password", forgotPasswordLimiter, async (req, res) => {
  // Canonical response — same body regardless of whether the account exists.
  const CANONICAL_RESPONSE = {
    success: true,
    message: "If an account with that email exists, a reset link has been issued.",
  };

  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email) {
    // Validation error leaks nothing about account existence.
    return res.status(400).json({ error: { message: "Email is required." } });
  }

  try {
    const user = await dbQueryOne<any>("SELECT id, email, name FROM users WHERE LOWER(email) = $1", [email]);

    // Always return the canonical response — do not reveal account existence.
    if (!user) {
      return res.status(200).json(CANONICAL_RESPONSE);
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = await bcrypt.hash(rawToken, 10);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await dbExecute(
      "UPDATE users SET reset_token_hash = $1, reset_token_expires_at = $2 WHERE id = $3",
      [tokenHash, expiresAt, user.id]
    );

    await recordAuditEvent({
      actorId: user.id, actorType: "user",
      action: "auth.forgot_password.requested",
      targetType: "user", targetId: user.id, outcome: "success",
    });

    // Delivery: the raw token is ONLY written to stderr when
    // RESET_TOKEN_DELIVERY=log AND NODE_ENV is not production. This prevents
    // accidental token exposure if the variable is set on a staging or CI
    // deployment that uses production-mode NODE_ENV. In production the
    // endpoint always fails closed — the token is stored hashed and
    // unreachable until a real email provider is wired.
    if (
      process.env.RESET_TOKEN_DELIVERY === "log" &&
      process.env.NODE_ENV !== "production"
    ) {
      process.stderr.write(
        `[Auth:dev] reset-token user=${user.id} token=${rawToken}\n`
      );
    }
    // No token in HTTP response under any configuration.
    return res.status(200).json(CANONICAL_RESPONSE);
  } catch (err) {
    console.error("[Auth] Forgot password failed:", err);
    return res.status(500).json({ error: { message: "Could not process the request." } });
  }
});

/**
 * POST /api/auth/reset-password
 *
 * Consumes the token issued by /forgot-password and sets a new password.
 *
 * Security properties:
 *   - Expiry checked before bcrypt compare (fast-path rejection).
 *   - Token hash cleared atomically in the same UPDATE that sets the new
 *     password — concurrent reuse attempts fail because the second bcrypt
 *     compare fires against NULL (no hash).
 *   - The user's session_version is bumped after the guarded UPDATE, so every
 *     pre-reset session is invalidated while the token minted by this same
 *     response (carrying the new version) remains valid.
 *   - Rate-limited: 10 requests per IP per 15 minutes.
 */
router.post("/reset-password", resetPasswordLimiter, async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

  if (!token || !email || newPassword.length < 8) {
    return res.status(400).json({
      error: { message: "token, email, and newPassword (min 8 chars) are required." },
    });
  }

  try {
    const user = await dbQueryOne<any>(
      "SELECT id, role, reset_token_hash, reset_token_expires_at FROM users WHERE LOWER(email) = $1",
      [email]
    );

    // Uniform error — do not distinguish "account not found" from "bad token".
    if (!user || !user.reset_token_hash) {
      return res.status(400).json({ error: { message: "Invalid or expired reset token." } });
    }

    // Expiry check before bcrypt work.
    if (!user.reset_token_expires_at || new Date(user.reset_token_expires_at) < new Date()) {
      return res.status(400).json({ error: { message: "Invalid or expired reset token." } });
    }

    const tokenValid = await bcrypt.compare(token, user.reset_token_hash);
    if (!tokenValid) {
      return res.status(400).json({ error: { message: "Invalid or expired reset token." } });
    }

    const newHash = await hashPassword(newPassword);
    // The token columns are cleared atomically in the same statement that sets
    // the new password, using two WHERE guards:
    // - `reset_token_hash = $4` binds the UPDATE to the exact hash the caller
    //   proved knowledge of via bcrypt.compare, so a concurrent forgot-password
    //   that replaced the hash cannot be consumed by this request.
    // - `reset_token_expires_at > now()` re-checks expiry inside the UPDATE,
    //   closing the window where expiry elapses between our SELECT and UPDATE.
    // If either guard fails, rowCount is 0 → reject.
    const changedAt = new Date().toISOString();
    const result = await dbExecute(
      `UPDATE users
          SET password_hash = $1,
              password = '',
              password_changed_at = $2,
              reset_token_hash = NULL,
              reset_token_expires_at = NULL
        WHERE id = $3
          AND reset_token_hash = $4
          AND reset_token_expires_at > $5`,
      [newHash, changedAt, user.id, user.reset_token_hash, new Date().toISOString()]
    );
    if (result.rowCount === 0) {
      return res.status(400).json({ error: { message: "Invalid or expired reset token." } });
    }

    // Bump ONLY after the guarded UPDATE succeeded, so a rejected token never
    // invalidates anyone's sessions. Every pre-reset token then carries a
    // stale `ver`; the token returned below embeds the new value and lives on.
    const newVersion = await bumpSessionVersion(user.id);

    await recordAuditEvent({
      actorId: user.id,
      actorType: user.role === "admin" ? "admin" : "user",
      action: "auth.reset_password",
      targetType: "user", targetId: user.id, outcome: "success",
    });

    issueToken(res, user, newVersion);
    return res.json({ success: true });
  } catch (err) {
    console.error("[Auth] Reset password failed:", err);
    return res.status(500).json({ error: { message: "Could not reset password." } });
  }
});

export default router;
