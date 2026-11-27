/**
 * Device Authentication (Phase 6A — ESP32 gateway).
 * ============================================================
 * Dedicated credentials for hardware devices, separate from the
 * general-purpose user/API-key auth in ***REMOVED***requireAuth***REMOVED*** (which is untouched).
 *
 *   Headers:  X-Device-Id:  esp32_001
 *             X-Device-Key:  <secret>
 *
 * Device credentials are configured server-side via environment:
 *
 *   ESP32_DEVICE_KEYS="esp32_001:<secret>,esp32_002:<secret>"
 *
 * (single-device shortcut: ESP32_DEVICE_KEY=<secret> registers esp32_001).
 *
 * Secrets are NEVER stored in SQLite. Comparison is constant-time.
 *
 * Errors follow project conventions:
 *   401 — missing credentials
 *   403 — unknown device, wrong key, or disabled device
 */
import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";

export interface DeviceIdentity {
  kind: "device";
  deviceId: string;
  /**
   * Sensor id this credential is allowed to report for. Defaults to the device
   * id — ***REMOVED***ESP32_DEVICE_KEYS="esp32_001:<secret>"***REMOVED*** authorises sensor
   * ***REMOVED***esp32_001***REMOVED***. Use ***REMOVED***deviceId:key:sensorId***REMOVED*** when a gateway reports on behalf
   * of a separately-provisioned station.
   */
  sensorId: string;
}

interface DeviceCredential {
  key: string;
  sensorId: string;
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
  // Single-device shortcut for the first milestone device.
  const single = (process.env.ESP32_DEVICE_KEY ?? "").trim();
  if (single && !map.has("esp32_001")) map.set("esp32_001", { key: single, sensorId: "esp32_001" });
  return map;
}

/** Constant-time secret comparison (length-safe). */
function secretsEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function getDeviceIdentity(req: Request): DeviceIdentity | null {
  const deviceId = String(req.headers["x-device-id"] ?? "").trim();
  const deviceKey = String(req.headers["x-device-key"] ?? "");
  if (!deviceId || !deviceKey) return null;
  const configured = parseDeviceKeys().get(deviceId);
  // Unknown device or wrong key — same outcome, no oracle.
  if (!configured || !secretsEqual(deviceKey, configured.key)) return null;
  return { kind: "device", deviceId, sensorId: configured.sensorId };
}

export function deviceAuth(req: Request, res: Response, next: NextFunction): void {
  const deviceId = String(req.headers["x-device-id"] ?? "").trim();
  const deviceKey = String(req.headers["x-device-key"] ?? "");
  if (!deviceId || !deviceKey) {
    res.status(401).json({ error: "Device credentials required" });
    return;
  }
  const identity = getDeviceIdentity(req);
  if (!identity) {
    res.status(403).json({ error: "Invalid device credentials" });
    return;
  }
  (req as any).device = identity;
  next();
}
