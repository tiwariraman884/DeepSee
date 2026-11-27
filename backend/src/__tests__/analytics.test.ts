/**
 * Regression: GET /api/analytics/trends fallback shape.
 *
 * The fallback branch read ***REMOVED***count.count***REMOVED*** where ***REMOVED***count***REMOVED*** is already a plain
 * number from COUNT(*). ***REMOVED***undefined * n***REMOVED*** is NaN, and JSON.stringify(NaN) is
 * ***REMOVED***null***REMOVED*** — so every fallback bucket shipped ***REMOVED***pollution: null***REMOVED*** to the client
 * chart instead of a number.
 *
 * This suite deletes sensor_readings before each test to force the fallback.
 * That is safe only because jest.setup.ts points DEEPSEA_DATA_DIR at a fresh
 * temp directory, so "delete" touches a disposable database, never the
 * developer's .data/deepsea.db.
 */
import request from "supertest";
import express from "express";

import analyticsRoutes from "../routes/analytics";
import { getDb } from "../db";

const app = express();
app.use(express.json());
app.use("/api/analytics", analyticsRoutes);

describe("GET /api/analytics/trends", () => {
  beforeEach(() => {
    getDb().prepare("DELETE FROM sensor_readings").run();
  });

  it("returns numeric pollution values when no readings exist (regression: count.count -> null)", async () => {
    const res = await request(app).get("/api/analytics/trends");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.trends)).toBe(true);
    expect(res.body.trends).toHaveLength(6);

    for (const point of res.body.trends) {
      // The bug surfaced as ***REMOVED***null***REMOVED*** (JSON-encoded NaN). Assert the real type.
      expect(point.pollution).not.toBeNull();
      expect(typeof point.pollution).toBe("number");
      expect(Number.isFinite(point.pollution)).toBe(true);

      expect(typeof point.healthScore).toBe("number");
      expect(Number.isFinite(point.healthScore)).toBe(true);

      // Fallback rows carry no readings.
      expect(point.readings).toBe(0);
      expect(typeof point.date).toBe("string");
    }
  });

  it("derives numeric trends from real readings when they exist", async () => {
    const db = getDb();
    db.prepare(
      ***REMOVED***INSERT OR IGNORE INTO sensors
         (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
       VALUES ('sns-analytics', 'Analytics Station', 'temperature', 1, 1, 1, 'online', datetime('now'), '{}')***REMOVED***
    ).run();
    db.prepare(
      ***REMOVED***INSERT INTO sensor_readings (sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, datetime('now'))***REMOVED***
    ).run("sns-analytics", 8.0, 3.0, 34.5, 5.0, 1.0);

    const res = await request(app).get("/api/analytics/trends");

    expect(res.status).toBe(200);
    expect(res.body.trends.length).toBeGreaterThan(0);
    expect(typeof res.body.trends[0].pollution).toBe("number");
    expect(Number.isFinite(res.body.trends[0].pollution)).toBe(true);
    expect(typeof res.body.trends[0].readings).toBe("number");
  });
});
