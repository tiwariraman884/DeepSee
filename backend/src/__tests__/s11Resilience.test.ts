import crypto from "crypto";
import request from "supertest";
import app from "../app";
import { dbExecute } from "../db/adapter";
import { revokeDeviceCredential, rotateDeviceCredential, listDeviceCredentialStates, sha256Hex } from "../lib/deviceAuth";

function signV2(deviceId: string, secret: string, path: string, bodyStr: string) {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(12).toString("hex");
  const bodySha = crypto.createHash("sha256").update(bodyStr).digest("hex");
  const canonical = ***REMOVED***v2\nPOST\n${path}\n${ts}\n${nonce}\n${bodySha}***REMOVED***;
  const sig = crypto.createHmac("sha256", secret).update(canonical).digest("hex");
  return { ts, nonce, sig };
}

describe("S11 Resilience & Persistent Device Credential Lifecycle (FPC-026)", () => {
  const deviceId = "esp32_001";
  const devSecret = "s11-test-hmac-secret-key";
  let prevKeys: string | undefined;

  beforeAll(async () => {
    prevKeys = process.env.ESP32_DEVICE_KEYS;
    process.env.ESP32_DEVICE_KEYS = ***REMOVED***${deviceId}:${devSecret}***REMOVED***;
    await dbExecute(***REMOVED***DELETE FROM device_credentials WHERE device_id = $1***REMOVED***, [deviceId]);
  });

  afterAll(async () => {
    await dbExecute(***REMOVED***DELETE FROM device_credentials WHERE device_id = $1***REMOVED***, [deviceId]);
    process.env.ESP32_DEVICE_KEYS = prevKeys;
  });

  it("S11-05: persists device revocation and key rotation in PostgreSQL without exposing secrets", async () => {
    const newSecret = "s11-rotated-hmac-secret";
    await rotateDeviceCredential({
      deviceId,
      newKeyHash: sha256Hex(newSecret),
      previousKeyHash: sha256Hex(devSecret),
      graceSeconds: 300,
    });

    const states = await listDeviceCredentialStates();
    const entry = states.find((d: any) => d.device_id === deviceId || d.deviceId === deviceId);
    expect(entry).toBeTruthy();
    expect(JSON.stringify(entry)).not.toContain(devSecret);
    expect(JSON.stringify(entry)).not.toContain(newSecret);

    // Revoke device and verify signed Protocol v2 request is rejected
    await revokeDeviceCredential(deviceId);
    const body = JSON.stringify({ sensorId: deviceId, readingId: ***REMOVED***s11-rev-${Date.now()}***REMOVED***, temperature: 12.0 });
    const { ts, nonce, sig } = signV2(deviceId, devSecret, "/api/sensors/ingest", body);

    const res = await request(app)
      .post("/api/sensors/ingest")
      .set("X-Device-Id", deviceId)
      .set("X-Device-Timestamp", ts)
      .set("X-Device-Nonce", nonce)
      .set("X-Device-Signature", sig)
      .set("X-Device-Protocol", "v2")
      .set("Content-Type", "application/json")
      .send(body);

    expect([401, 403]).toContain(res.status);
  });
});
