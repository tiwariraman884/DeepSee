/**
 * Device Authentication (Phase 6A ***REMOVED*** Gate C CIRM-07 Replay Protection).
 * =====================================================================
 * Dedicated credentials for hardware devices, separate from user/API-key auth.
 *
 * Supported protocols:
 *
 * 1. Protocol v2 (HMAC-SHA256 ***REMOVED*** Timestamp ***REMOVED*** Atomic Nonce — recommended):
 *      X-Device-Id:        esp32_001
 *      X-Device-Protocol:  v2   (or "2", optional when signature headers present)
 *      X-Device-Timestamp: <unix-epoch-seconds>
 *      X-Device-Nonce:     <unique-nonce-min-8-chars>
 *      X-Device-Signature: <hex-hmac-sha256>
 *
 *    Canonical string:
 *      ***REMOVED***v2\n${METHOD}\n${CANONICAL_PATH}\n${TIMESTAMP}\n${NONCE}\n${BODY_SHA256_HEX}***REMOVED***
 *
 * 2. Protocol v1 (legacy pre-shared key, disabled when DEVICE_AUTH_REQUIRE_SIGNED=true):
 *      X-Device-Id:  esp32_001
 *      X-Device-Key: <secret>
 *
 * Device credentials are configured server-side via environment:
 *   ESP32_DEVICE_KEYS="esp32_001:<secret>,esp32_002:<secret>"
 *   ESP32_DEVICE_KEY=<secret>  (single-device shortcut for esp32_001)
 *
 * Secrets are NEVER stored in SQLite. Comparisons are constant-time.
 */
import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { dbExecute, dbQuery, dbQueryOne } from "../db/adapter";

export interface PendingNonceReservation {
  deviceId: string;
  nonce: string;
  nowSec: number;
  expiresAt: number;
}

export interface DeviceIdentity {
  kind: "device";
  deviceId: string;
  sensorId: string;
  protocol: "v1" | "v2";
  pendingNonce?: PendingNonceReservation;
}

interface DeviceCredential {
  key: string;
  sensorId: string;
}

const DEFAULT_WINDOW_SECONDS = 120;
const NONCE_REGEX = /^[A-Za-z0-9._:-]{8,128}$/;

function getWindowSeconds(): number {
  const n = Number(process.env.DEVICE_AUTH_WINDOW_SECONDS);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_WINDOW_SECONDS;
}

function parseDeviceKeys(): Map<string, DeviceCredential> {
  const map = new Map<string, DeviceCredential>();
  const multi = (process.env.ESP32_DEVICE_KEYS ?? "").trim();
  for (const pair of multi.split(",")) {
    const parts = pair.split(":");
    if (parts.length < 2) continue;
    const id = parts[0].trim();
    const key = parts[1].trim();
    const sensorId = (parts[2] ?? parts[0]).trim();
    if (id && key) map.set(id, { key, sensorId: sensorId || id });
  }
  const single = (process.env.ESP32_DEVICE_KEY ?? "").trim();
  if (single && !map.has("esp32_001")) map.set("esp32_001", { key: single, sensorId: "esp32_001" });
  return map;
}

function parseRotatingKeys(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const raw = (process.env.ESP32_ROTATING_KEYS ?? "").trim();
  for (const pair of raw.split(",")) {
    const [idRaw, keyRaw] = pair.split(":");
    const id = idRaw?.trim();
    const key = keyRaw?.trim();
    if (id && key) {
      const list = map.get(id) ?? [];
      list.push(key);
      map.set(id, list);
    }
  }
  return map;
}

function isEnvRevokedDevice(deviceId: string): boolean {
  const revoked = (process.env.ESP32_REVOKED_DEVICES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return revoked.includes(deviceId);
}

export async function isDeviceRevoked(deviceId: string): Promise<boolean> {
  if (isEnvRevokedDevice(deviceId)) return true;
  try {
    const row = await dbQueryOne<{ status: string }>(
      ***REMOVED***SELECT status FROM device_credentials WHERE device_id = $1***REMOVED***,
      [deviceId]
    );
    return row?.status === "revoked";
  } catch {
    return false;
  }
}

export async function revokeDeviceCredential(deviceId: string): Promise<void> {
  const now = new Date().toISOString();
  await dbExecute(
    ***REMOVED***INSERT INTO device_credentials (device_id, sensor_id, status, revoked_at, updated_at)
     VALUES ($1, $1, 'revoked', $2, $2)
     ON CONFLICT (device_id) DO UPDATE SET status = 'revoked', revoked_at = $2, updated_at = $2***REMOVED***,
    [deviceId, now]
  );
}

export async function rotateDeviceCredential(params: {
  deviceId: string;
  sensorId?: string;
  newKeyHash: string;
  previousKeyHash?: string | null;
  graceSeconds?: number;
}): Promise<void> {
  const now = new Date();
  const graceUntil = new Date(now.getTime() ***REMOVED*** (params.graceSeconds ?? 300) * 1000).toISOString();
  await dbExecute(
    ***REMOVED***INSERT INTO device_credentials
       (device_id, sensor_id, status, key_version, active_key_hash, previous_key_hash, grace_until, rotated_at, updated_at)
     VALUES ($1, $2, 'active', 2, $3, $4, $5, $6, $6)
     ON CONFLICT (device_id) DO UPDATE SET
       status = 'active',
       key_version = device_credentials.key_version ***REMOVED*** 1,
       active_key_hash = EXCLUDED.active_key_hash,
       previous_key_hash = COALESCE(EXCLUDED.previous_key_hash, device_credentials.active_key_hash),
       grace_until = EXCLUDED.grace_until,
       rotated_at = EXCLUDED.rotated_at,
       updated_at = EXCLUDED.updated_at***REMOVED***,
    [params.deviceId, params.sensorId ?? params.deviceId, params.newKeyHash, params.previousKeyHash ?? null, graceUntil, now.toISOString()]
  );
}

export async function listDeviceCredentialStates(): Promise<any[]> {
  try {
    return await dbQuery<any>(
      ***REMOVED***SELECT device_id, sensor_id, status, key_version, grace_until, rotated_at, revoked_at, updated_at
       FROM device_credentials ORDER BY device_id ASC***REMOVED***
    );
  } catch {
    return [];
  }
}

/** Constant-time string comparison (length-safe). */
function secretsEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/** Compute SHA-256 hex digest of a request body buffer or string. */
export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/** Build the canonical v2 string to sign. */
export function buildCanonicalString(params: {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  bodySha256: string;
}): string {
  return [
    "v2",
    params.method.toUpperCase(),
    params.path,
    params.timestamp,
    params.nonce,
    params.bodySha256,
  ].join("\n");
}

/** Sign a v2 device request (shared by tests and Node simulators). */
export function signDeviceRequest(params: {
  deviceId: string;
  secret: string;
  method: string;
  path: string;
  body: Buffer | string;
  timestamp?: string | number;
  nonce?: string;
}): Record<string, string> {
  const timestamp = String(params.timestamp ?? Math.floor(Date.now() / 1000));
  const nonce = params.nonce ?? crypto.randomUUID();
  const bodySha256 = sha256Hex(params.body);
  const canonical = buildCanonicalString({
    method: params.method,
    path: params.path,
    timestamp,
    nonce,
    bodySha256,
  });
  const signature = crypto
    .createHmac("sha256", params.secret)
    .update(canonical, "utf8")
    .digest("hex");

  return {
    "X-Device-Id": params.deviceId,
    "X-Device-Protocol": "v2",
    "X-Device-Timestamp": timestamp,
    "X-Device-Nonce": nonce,
    "X-Device-Signature": signature,
  };
}

/** Legacy v1 lookup (used only when v2 headers are absent and signed mode is not required). */
export function getDeviceIdentity(req: Request): DeviceIdentity | null {
  const deviceId = String(req.headers["x-device-id"] ?? "").trim();
  const deviceKey = String(req.headers["x-device-key"] ?? "");
  if (!deviceId || !deviceKey) return null;
  const configured = parseDeviceKeys().get(deviceId);
  if (!configured || !secretsEqual(deviceKey, configured.key)) return null;
  return { kind: "device", deviceId, sensorId: configured.sensorId, protocol: "v1" };
}

function parseTimestampSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !/^\d***REMOVED***$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  // Accept both seconds and milliseconds (epoch > 1e12 is ms)
  return n > 1e12 ? Math.floor(n / 1000) : n;
}

export async function deviceAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const deviceId = String(req.headers["x-device-id"] ?? "").trim();
  if (!deviceId) {
    res.status(401).json({ error: "Device credentials required", code: "DEVICE_AUTH_MISSING" });
    return;
  }

  const protoHeader = String(req.headers["x-device-protocol"] ?? "").trim().toLowerCase();
  const sigHeader = String(req.headers["x-device-signature"] ?? "").trim();
  const tsHeader = String(req.headers["x-device-timestamp"] ?? "").trim();
  const nonceHeader = String(req.headers["x-device-nonce"] ?? "").trim();
  const keyHeader = String(req.headers["x-device-key"] ?? "");

  const isV2Attempt =
    Boolean(sigHeader || tsHeader || nonceHeader) ||
    protoHeader === "v2" ||
    protoHeader === "2";

  const requireSigned =
    process.env.DEVICE_AUTH_REQUIRE_SIGNED === "true" ||
    (process.env.NODE_ENV === "production" && process.env.DEVICE_AUTH_REQUIRE_SIGNED !== "false");

  // ── Protocol v2 (HMAC-SHA256 ***REMOVED*** Timestamp ***REMOVED*** Atomic Nonce) ──────────────────
  if (isV2Attempt || requireSigned) {
    if (protoHeader && protoHeader !== "v2" && protoHeader !== "2") {
      res.status(400).json({ error: "Unsupported device auth protocol", code: "UNSUPPORTED_PROTOCOL" });
      return;
    }

    if (!sigHeader || !tsHeader || !nonceHeader) {
      res.status(401).json({
        error: "Signed device authentication headers required (X-Device-Timestamp, X-Device-Nonce, X-Device-Signature)",
        code: requireSigned && !isV2Attempt ? "SIGNED_AUTH_REQUIRED" : "DEVICE_AUTH_INCOMPLETE",
      });
      return;
    }

    if (!NONCE_REGEX.test(nonceHeader)) {
      res.status(400).json({ error: "Invalid X-Device-Nonce format", code: "INVALID_NONCE" });
      return;
    }

    const tsSec = parseTimestampSeconds(tsHeader);
    if (tsSec === null) {
      res.status(400).json({ error: "Invalid X-Device-Timestamp format", code: "INVALID_TIMESTAMP" });
      return;
    }

    const windowSec = getWindowSeconds();
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - tsSec) > windowSec) {
      res.status(401).json({
        error: "Request timestamp outside allowed freshness window",
        code: "TIMESTAMP_OUT_OF_WINDOW",
      });
      return;
    }

    if (await isDeviceRevoked(deviceId)) {
      res.status(403).json({ error: "Device credential has been revoked", code: "DEVICE_REVOKED" });
      return;
    }

    const configured = parseDeviceKeys().get(deviceId);
    const candidateKeys: string[] = [];
    if (configured) candidateKeys.push(configured.key);
    for (const rk of parseRotatingKeys().get(deviceId) ?? []) {
      if (!candidateKeys.includes(rk)) candidateKeys.push(rk);
    }

    if (candidateKeys.length === 0) {
      res.status(403).json({ error: "Invalid device credentials", code: "INVALID_DEVICE_SIGNATURE" });
      return;
    }

    const rawBody: Buffer =
      (req as any).rawBody instanceof Buffer
        ? (req as any).rawBody
        : Buffer.from(JSON.stringify(req.body ?? {}), "utf8");

    const canonicalPath = (req.originalUrl || req.url || "/").split("?")[0];
    const canonical = buildCanonicalString({
      method: req.method,
      path: canonicalPath,
      timestamp: tsHeader,
      nonce: nonceHeader,
      bodySha256: sha256Hex(rawBody),
    });

    const sigMatched = /^[a-f0-9]{64}$/i.test(sigHeader) && candidateKeys.some((k) => {
      const expectedSig = crypto.createHmac("sha256", k).update(canonical, "utf8").digest("hex");
      return secretsEqual(sigHeader.toLowerCase(), expectedSig);
    });

    if (!sigMatched) {
      res.status(403).json({ error: "Invalid device signature", code: "INVALID_DEVICE_SIGNATURE" });
      return;
    }

    // Signature is valid. For /ingest, defer nonce reservation into the atomic
    // ingestion***REMOVED***outbox transaction unless there is no transaction (e.g. defer=false).
    const deferNonceToIngest = req.path === "/ingest";
    const pendingNonce: PendingNonceReservation = {
      deviceId,
      nonce: nonceHeader,
      nowSec,
      expiresAt: tsSec ***REMOVED*** windowSec,
    };

    if (!deferNonceToIngest) {
      try {
        await dbExecute("DELETE FROM device_nonces WHERE expires_at < $1", [nowSec - 60]);
        await dbExecute(
          "INSERT INTO device_nonces (device_id, nonce, created_at, expires_at) VALUES ($1, $2, $3, $4)",
          [deviceId, nonceHeader, nowSec, tsSec ***REMOVED*** windowSec]
        );
      } catch (err: any) {
        if (/UNIQUE|PRIMARY KEY|CONSTRAINT|23505|duplicate key/i.test(err?.message ?? "") || err?.code === "23505") {
          res.status(403).json({
            error: "Replay detected: nonce has already been used",
            code: "REPLAY_DETECTED",
          });
          return;
        }
        res.status(503).json({ error: "Replay protection store unavailable", code: "NONCE_STORE_ERROR" });
        return;
      }
    }

    (req as any).device = {
      kind: "device",
      deviceId,
      sensorId: configured?.sensorId ?? deviceId,
      protocol: "v2",
      ...(deferNonceToIngest ? { pendingNonce } : {}),
    } satisfies DeviceIdentity;
    next();
    return;
  }

  // ── Protocol v1 (legacy X-Device-Key) ─────────────────────────────────────
  if (await isDeviceRevoked(deviceId)) {
    res.status(403).json({ error: "Device credential has been revoked", code: "DEVICE_REVOKED" });
    return;
  }
  if (!keyHeader) {
    res.status(401).json({ error: "Device credentials required", code: "DEVICE_AUTH_MISSING" });
    return;
  }
  const identity = getDeviceIdentity(req);
  if (!identity) {
    res.status(403).json({ error: "Invalid device credentials", code: "INVALID_DEVICE_CREDENTIALS" });
    return;
  }
  (req as any).device = identity;
  next();
}
