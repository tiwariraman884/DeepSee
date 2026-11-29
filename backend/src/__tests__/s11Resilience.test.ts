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

describe("FPC-044 Layered Telemetry Rate Limiting", () => {
  const devSecret = "fpc044-hmac-secret-key";
  let prevKeys: string | undefined;

  beforeAll(async () => {
    prevKeys = process.env.ESP32_DEVICE_KEYS;
    process.env.ESP32_DEVICE_KEYS = ["esp32_fpc_a", "esp32_fpc_b", "esp32_fpc_abuse"]
      .map((id) => ***REMOVED***${id}:${devSecret}***REMOVED***)
      .join(",");
    for (const id of ["esp32_fpc_a", "esp32_fpc_b", "esp32_fpc_abuse"]) {
      await dbExecute(***REMOVED***DELETE FROM device_credentials WHERE device_id = $1***REMOVED***, [id]);
    }
  });

  afterAll(async () => {
    for (const id of ["esp32_fpc_a", "esp32_fpc_b", "esp32_fpc_abuse"]) {
      await dbExecute(***REMOVED***DELETE FROM device_credentials WHERE device_id = $1***REMOVED***, [id]);
    }
    process.env.ESP32_DEVICE_KEYS = prevKeys;
  });

  it("allows multiple authenticated devices behind one IP while throttling an abusive single device", async () => {
    const sendSigned = async (deviceId: string, idx: number, xff?: string) => {
      const body = JSON.stringify({
        sensorId: deviceId,
        readingId: ***REMOVED***fpc044-${deviceId}-${idx}-${Date.now()}***REMOVED***,
        temperature: 14.5,
      });
      const { ts, nonce, sig } = signV2(deviceId, devSecret, "/api/sensors/ingest", body);
      let req = request(app)
        .post("/api/sensors/ingest")
        .set("X-Device-Id", deviceId)
        .set("X-Device-Timestamp", ts)
        .set("X-Device-Nonce", nonce)
        .set("X-Device-Signature", sig)
        .set("X-Device-Protocol", "v2")
        .set("Content-Type", "application/json");
      if (xff) req = req.set("X-Forwarded-For", xff);
      return req.send(body);
    };

    // Unauthenticated flood fails closed at auth (401/403) without poisoning device_a
    const unauth = await request(app)
      .post("/api/sensors/ingest")
      .set("X-Device-Id", "esp32_fpc_a")
      .set("X-Device-Timestamp", String(Math.floor(Date.now() / 1000)))
      .set("X-Device-Nonce", "badnonce1234")
      .set("X-Device-Signature", "0".repeat(64))
      .set("X-Device-Protocol", "v2")
      .send({ sensorId: "esp32_fpc_a", temperature: 14.5 });
    expect([401, 403]).toContain(unauth.status);

    // Abusive single device hits per-device ceiling (60/min) even with spoofed X-Forwarded-For
    let throttled = 0;
    for (let i = 0; i < 65; i***REMOVED******REMOVED***) {
      const r = await sendSigned("esp32_fpc_abuse", i, ***REMOVED***10.0.0.${(i % 200) ***REMOVED*** 1}***REMOVED***);
      if (r.status === 429) throttled***REMOVED******REMOVED***;
      else expect([200, 201, 202, 503]).toContain(r.status);
    }
    expect(throttled).toBeGreaterThanOrEqual(4);

    // Independent legitimate devices on the same IP remain unaffected (never 429)
    const resA = await sendSigned("esp32_fpc_a", 1);
    const resB = await sendSigned("esp32_fpc_b", 1);
    expect([200, 201, 202, 503]).toContain(resA.status);
    expect([200, 201, 202, 503]).toContain(resB.status);
  });
});
