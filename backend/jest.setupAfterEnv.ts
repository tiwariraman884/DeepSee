import { initDatabase, closeDatabase, dbExecute, isPostgresEnabled } from "./src/db/adapter";
import { getPgPool } from "./src/db/pg";

beforeAll(async () => {
  if (!isPostgresEnabled()) return;
  await initDatabase();

  const now = new Date().toISOString();
  const fleet = [
    ["drn-test-1", "AquaDrone-Test-1", 18.10, -77.10, 12.0, "Test Region North"],
    ["drn-test-2", "AquaDrone-Test-2", 18.30, -77.40, 18.0, "Test Region Central"],
    ["drn-test-3", "AquaDrone-Test-3", 17.90, -76.80, 9.0, "Test Region South"],
  ];
  for (const [id, name, lat, lng, depth, region] of fleet) {
    await dbExecute(
      ***REMOVED***INSERT INTO drones
         (id, name, status, battery, lat, lng, depth, speed, region, last_update, current_mission_id)
       VALUES ($1, $2, 'idle', 100, $3, $4, $5, 0, $6, $7, NULL)
       ON CONFLICT (id) DO NOTHING***REMOVED***,
      [id, name, lat, lng, depth, region, now]
    );
  }

  for (const [id, name, lat, lng] of [
    ["sensor_001", "Temp Station Alpha", 18.25, -77.25],
    ["sns-test-1", "Test Station 1", 18.20, -77.20],
    ["sns-test-2", "Test Station 2", 18.40, -77.50],
  ]) {
    await dbExecute(
      ***REMOVED***INSERT INTO sensors
         (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
       VALUES ($1, $2, 'temperature', $3, $4, TRUE, 'online', $5, '{}'::jsonb)
       ON CONFLICT (id) DO NOTHING***REMOVED***,
      [id, name, lat, lng, now]
    );
  }
}, 30000);

afterAll(async () => {
  if (!isPostgresEnabled()) return;
  try {
    const { shutdownSensorPipelineForTests } = require("./src/lib/sensorPipeline");
    shutdownSensorPipelineForTests();
  } catch { /* ignore */ }
  const schema = process.env.PG_TEST_SCHEMA?.trim();
  if (schema && /^deepsea_jest_/.test(schema)) {
    try {
      await getPgPool().query(***REMOVED***DROP SCHEMA IF EXISTS "${schema}" CASCADE***REMOVED***);
    } catch { /* ignore */ }
  }
  await closeDatabase();
});
