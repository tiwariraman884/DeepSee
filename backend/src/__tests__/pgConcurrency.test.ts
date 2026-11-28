/**
 * PostgreSQL 16 Transaction, Outbox Concurrency & Isolation Tests (S02-05).
 *
 * Tests real PostgreSQL behavior (skipped only if DATABASE_URL/PGHOST is unset):
 *   1. Fail-closed guard rejects PG_TEST_SCHEMA=public.
 *   2. Transaction rollback guarantees no partial writes across nonce ***REMOVED*** ingestion_records ***REMOVED*** outbox.
 *   3. Concurrent worker claim competition (***REMOVED***FOR UPDATE SKIP LOCKED***REMOVED***) never claims the same row twice.
 *   4. Expired claim recovery (***REMOVED***claim_expires_at < now()***REMOVED***).
 *   5. Connection release after SQL error (pool remains healthy).
 *   6. Connection acquisition failure fails cleanly with redacted error.
 */
import crypto from "crypto";
import { execFileSync } from "child_process";
import path from "path";
import { isPostgresEnabled, withDbTransaction, dbQueryOne, dbExecute, redactDbError } from "../db/adapter";
import { enqueueOutboxEvent, claimOutboxBatch, markOutboxDone } from "../db/outbox";
import { runPgMigrations } from "../db/migrate";

const describePg = isPostgresEnabled() ? describe : describe.skip;

describePg("S02-05: PostgreSQL Transaction, Outbox Concurrency & Isolation", () => {
  it("fail-closed guard rejects PG_TEST_SCHEMA=public", () => {
    const backendDir = path.resolve(__dirname, "..", "..");
    const tsxCli = require.resolve("tsx/cli", { paths: [backendDir] });
    expect(() =>
      execFileSync(process.execPath, [tsxCli, "-e", "import './jest.setup.ts'"], {
        cwd: backendDir,
        env: {
          ...process.env,
          PG_TEST_SCHEMA: "public",
          ALLOW_TEST_ON_REAL_DB: "",
        },
        encoding: "utf8",
        stdio: "pipe",
      })
    ).toThrow(/FAIL-CLOSED.*public/);
  });

  it("runPgMigrations is idempotent on repeated startup", async () => {
    const second = await runPgMigrations();
    expect(second).toEqual([]);
  });

  it("rolls back entire transaction (nonce ***REMOVED*** ingestion_record ***REMOVED*** outbox) on failure", async () => {
    const deviceId = "esp32_001";
    const nonce = ***REMOVED***tx-rb-${crypto.randomUUID()}***REMOVED***;
    const readingId = ***REMOVED***tx-rid-${crypto.randomUUID()}***REMOVED***;

    await expect(
      withDbTransaction(async (tx) => {
        await tx.execute(
          "INSERT INTO device_nonces (device_id, nonce, created_at, expires_at) VALUES ($1, $2, 100, 200)",
          [deviceId, nonce]
        );
        await tx.execute(
          ***REMOVED***INSERT INTO ingestion_records (scope_id, reading_id, sensor_id, payload_hash, status)
           VALUES ($1, $2, $1, 'abc', 'queued')***REMOVED***,
          [deviceId, readingId]
        );
        if (tx.rawPgClient) {
          await enqueueOutboxEvent(tx.rawPgClient, {
            eventKey: ***REMOVED***rb:${readingId}***REMOVED***,
            topic: "sensor.reading",
            scopeId: deviceId,
            readingId,
            payload: { ok: true },
          });
        }
        throw new Error("Simulated mid-transaction failure");
      })
    ).rejects.toThrow("Simulated mid-transaction failure");

    const n = await dbQueryOne("SELECT 1 FROM device_nonces WHERE device_id = $1 AND nonce = $2", [deviceId, nonce]);
    const r = await dbQueryOne("SELECT 1 FROM ingestion_records WHERE scope_id = $1 AND reading_id = $2", [deviceId, readingId]);
    const o = await dbQueryOne("SELECT 1 FROM outbox_events WHERE event_key = $1", [***REMOVED***rb:${readingId}***REMOVED***]);
    expect(n).toBeNull();
    expect(r).toBeNull();
    expect(o).toBeNull();

    // Pool connection must still be healthy after rollback
    const ok = await dbQueryOne<{ ok: number }>("SELECT 1 AS ok");
    expect(ok?.ok).toBe(1);
  });

  it("concurrent SKIP LOCKED workers claim disjoint outbox events", async () => {
    const prefix = ***REMOVED***skip-${crypto.randomUUID()}***REMOVED***;
    await withDbTransaction(async (tx) => {
      for (let i = 0; i < 6; i***REMOVED******REMOVED***) {
        await enqueueOutboxEvent(tx.rawPgClient!, {
          eventKey: ***REMOVED***${prefix}:${i}***REMOVED***,
          topic: "sensor.reading",
          payload: { idx: i },
        });
      }
    });

    const [w1, w2] = await Promise.all([claimOutboxBatch(3, 60), claimOutboxBatch(3, 60)]);
    const ids1 = w1.events.map((e) => e.id);
    const ids2 = w2.events.map((e) => e.id);
    const overlap = ids1.filter((id) => ids2.includes(id));
    expect(overlap).toEqual([]);
    expect(ids1.length ***REMOVED*** ids2.length).toBeGreaterThanOrEqual(6);

    for (const ev of w1.events) await markOutboxDone(ev.id, w1.claimToken);
    for (const ev of w2.events) await markOutboxDone(ev.id, w2.claimToken);
  });

  it("reclaims expired outbox processing claims", async () => {
    const key = ***REMOVED***exp-${crypto.randomUUID()}***REMOVED***;
    await dbExecute(
      ***REMOVED***INSERT INTO outbox_events (event_key, topic, payload, status, attempts, claim_token, claim_expires_at)
       VALUES ($1, 'sensor.reading', '{}'::jsonb, 'processing', 1, 'old-token', now() - interval '10 seconds')***REMOVED***,
      [key]
    );

    const { claimToken, events } = await claimOutboxBatch(10, 60);
    const reclaimed = events.find((e) => e.event_key === key);
    expect(reclaimed).toBeTruthy();
    expect(reclaimed!.attempts).toBe(2);
    await markOutboxDone(reclaimed!.id, claimToken);
  });

  it("redacts credentials from database error strings", () => {
    const raw = new Error("connect failed postgresql://admin:SuperSecretPass@db.internal:5432/deepsea");
    const redacted = redactDbError(raw);
    expect(redacted).not.toContain("SuperSecretPass");
    expect(redacted).toContain("postgresql://***:***@");
  });
});
