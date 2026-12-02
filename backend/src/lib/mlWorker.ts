/**
 * DeepSea ML Worker — Pre-loaded Model Manager
 * ==============================================
 * Maintains a long-running Python child process that keeps the anomaly model
 * loaded in RAM. This avoids spawning a new Python process (and reloading the
 * model) on every prediction request.
 *
 * Without this worker:
 *   Each /api/sensors/predict request would:
 *   → spawn python (100–500 ms overhead)
 *   → load the model (~300 ms)
 *   → run the prediction
 *   Total: ~500–800 ms per request
 *
 * With this worker:
 *   Server start: spawn python once + load model into RAM
 *   Each request: write JSON to stdin, read result from stdout
 *   Total: ~1–5 ms per request (100× faster)
 *
 * Protocol: NDJSON (Newline-Delimited JSON) over stdin/stdout
 */

import { spawn, ChildProcessWithoutNullStreams } from "child_process";
import path from "path";
import { EventEmitter } from "events";
import { getPythonBin, getMlDir } from "./python";
import { mlServiceEnabled, mlServiceUrl, mlServicePost } from "./mlService";

/**
 * Default per-request budget for an in-process prediction. A resident model
 * answers in ~1-5 ms; anything approaching this is a stuck child, and hanging
 * forever would stall the sensor consumer (the caller awaits predict()).
 */
export const DEFAULT_PREDICT_TIMEOUT_MS = Number(process.env.ML_PREDICT_TIMEOUT_MS ?? 5000);

// ─── Types ────────────────────────────────────────────────────────────────────
export interface MLPredictionInput {
  temperature: number;
  ph: number;
  salinity: number;
  oxygen: number;
  turbidity: number;
  domain?: "auto" | "coastal" | "deep_ocean";
  stationId?: string;
  stationCode?: string;
  source?: string;
  provider?: string;
}

export interface MLPredictionResult {
  isAnomaly: boolean;
  score: number;
  status: "success" | "not_applicable" | "error";
  latency_ms: number;
  applicability?: "APPLICABLE" | "MODEL_NOT_APPLICABLE";
  domain?: string;
  modelId?: string;
  modelVersion?: string;
  reason?: string;
  message?: string;
}

// ─── ML Worker Class ──────────────────────────────────────────────────────────
class MLWorker extends EventEmitter {
  private process: ChildProcessWithoutNullStreams | null = null;
  private ready = false;
  private startPromise: Promise<void> | null = null;
  private pendingRequests = new Map<string, {
    resolve: (val: MLPredictionResult) => void;
    reject: (err: Error) => void;
    timeout: NodeJS.Timeout;
  }>();
  private buffer = "";
  private reqCounter = 0;
  private readonly mlDir: string;
  private readonly scriptPath: string;
  private restartAttempts = 0;
  private readonly MAX_RESTARTS = 5;
  /** True after an explicit stop() — suppresses the auto-restart on exit. */
  private stopped = false;
  private generation = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  /** Resolves the current start() promise via the ready handshake. */
  private resolveReady: (() => void) | null = null;
  /** Rejects the current start() promise exactly once (startup failures). */
  private rejectReady: ((err: Error) => void) | null = null;

  constructor() {
    super();
    this.mlDir = path.join(process.cwd(), "..", "ml");
    this.scriptPath = path.join(this.mlDir, "predict_server.py");
  }

  /** Start the Python ML server process */
  start(): Promise<void> {
    if (this.ready && !this.stopped) return Promise.resolve();
    if (this.startPromise) return this.startPromise;

    if (this.process) {
      return Promise.reject(
        new Error("Previous ML worker is still terminating")
      );
    }

    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    this.stopped = false;
    const generation = ++this.generation;

    const tracked = this.startInternal(generation).finally(() => {
      if (this.startPromise === tracked) {
        this.startPromise = null;
      }
    });

    this.startPromise = tracked;
    return tracked;
  }

  private async startInternal(generation: number): Promise<void> {
    // Vercel injects ML_URL at runtime from the backend's private binding.
    if (mlServiceEnabled()) {
      const response = await fetch(new URL("/health", `${mlServiceUrl()}/`), {
        signal: AbortSignal.timeout(15000), cache: "no-store",
      });
      if (!response.ok) throw new Error(`ML service health returned ${response.status}`);
      const data = await response.json() as { status?: string; modelAvailable?: boolean; anomalyModel?: boolean };
      if (data.status !== "ok" || (data.modelAvailable !== true && data.anomalyModel !== true)) {
        throw new Error("Remote ML anomaly model unavailable");
      }
      if (generation !== this.generation || this.stopped) {
        throw new Error("ML startup cancelled");
      }
      this.ready = true;
      return;
    }
    return new Promise((resolve, reject) => {
      console.log("[MLWorker] Spawning Python inference server...");

      this.process = spawn(getPythonBin(), [this.scriptPath], {
        cwd: this.mlDir,
        stdio: ["pipe", "pipe", "pipe"],
      });

      // ── stdout handler ─────────────────────────────────────────────────────
      const child = this.process;
      this.buffer = "";

      child.stdout.on("data", (chunk: Buffer) => {
        if (this.process !== child ||
            this.stopped ||
            generation !== this.generation) return;
        this.buffer += chunk.toString();
        const lines = this.buffer.split("\n");
        this.buffer = lines.pop() ?? "";   // Keep incomplete line in buffer

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);

            if (msg.type === "ready") {
              if (!this.resolveReady) return;
              this.ready = true;
              this.restartAttempts = 0;
              console.log(`[MLWorker] ✅ Python ML Server READY — model loaded in RAM (${msg.model})`);
              this.resolveReady?.();
              this.resolveReady = null;
              return;
            }

            if (msg.type === "prediction" || msg.type === "error") {
              const pending = this.pendingRequests.get(msg.id);
              if (pending) {
                clearTimeout(pending.timeout);
                this.pendingRequests.delete(msg.id);
                if (msg.type === "error") {
                  pending.resolve({ isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: msg.message });
                } else {
                  pending.resolve({
                    isAnomaly: msg.isAnomaly,
                    score: msg.score,
                    status: msg.status ?? "success",
                    latency_ms: msg.latency_ms,
                    ...(msg.applicability ? { applicability: msg.applicability } : {}),
                    ...(msg.domain ? { domain: msg.domain } : {}),
                    ...(msg.modelId ? { modelId: msg.modelId } : {}),
                    ...(msg.modelVersion ? { modelVersion: msg.modelVersion } : {}),
                    ...(msg.reason ? { reason: msg.reason } : {}),
                  });
                }
              }
            }
          } catch {
            // ignore parse errors
          }
        }
      });

      // ── stderr handler (Python logs) ───────────────────────────────────────
      this.process.stderr.on("data", (chunk: Buffer) => {
        const text = chunk.toString().trim();
        if (text) console.log(`[Python] ${text}`);
      });

      // ── Process exit / crash handler ───────────────────────────────────────
      const finish = (code: number | null, signal: string | null) => {
        if (this.process !== child) return;

        this.process = null;
        this.ready = false;
        this.buffer = "";

        this.rejectReady?.(
          new Error("ML worker exited before startup completed")
        );

        this.failPending("ML worker crashed");

        console.warn(
          "[MLWorker] Python process exited", code, signal
        );

        if (this.stopped || generation !== this.generation) return;

        if (this.restartAttempts >= this.MAX_RESTARTS) {
          console.error("[MLWorker] Max restarts reached");
          return;
        }

        if (this.restartTimer) return;

        this.restartAttempts++;
        const delay = Math.min(1000 * this.restartAttempts, 10000);

        this.restartTimer = setTimeout(() => {
          this.restartTimer = null;
          if (this.stopped) return;

          void this.start().catch(err => {
            console.error("[MLWorker] Restart failed:", err.message);
          });
        }, delay);

        this.restartTimer.unref?.();
      };

      child.once("exit", finish);
      child.once("close", finish);

      const fail = (err: Error) => {
        if (this.process !== child || this.stopped) return;

        this.ready = false;
        this.rejectReady?.(err);
        this.failPending(err.message);

        // A failed spawn emits close even when exit is absent.
        // Do not start another child until termination is observed.
        if (child.pid !== undefined) {
          try { child.kill("SIGTERM"); } catch { /* closing */ }
        }
      };

      child.on("error", fail);
      child.stdin.on("error", fail);

      // Timeout if model doesn't load in 30s — unref'd and cleared on ready
      // so it never keeps the event loop alive after a successful startup.
      const loadTimeout = setTimeout(() => {
        if (!this.ready) {
          this.rejectReady?.(
            new Error("[MLWorker] Timeout: Python server did not become ready in 30s")
          );
          try { child.kill("SIGTERM"); } catch { /* closing */ }
        }
      }, 30000);
      loadTimeout.unref?.();
      this.resolveReady = () => {
        clearTimeout(loadTimeout);
        resolve();
        this.resolveReady = null;
        this.rejectReady = null;
      };
      this.rejectReady = (err: Error) => {
        clearTimeout(loadTimeout);
        reject(err);
        this.resolveReady = null;
        this.rejectReady = null;
      };
    });
  }

  /**
   * Ensure the Python inference server is running.
   * Lazy-start: server.ts calls start() at boot, but tests / library consumers
   * that use the routes directly get an automatic spawn on first predict()
   * instead of a silent `status: "error"` reply.
   */
  ensureStarted(): Promise<void> {
    return this.start();
  }

  /** Predict (async, sub-5ms once model is in RAM) */
  async predict(input: MLPredictionInput, timeoutMs = DEFAULT_PREDICT_TIMEOUT_MS): Promise<MLPredictionResult> {
    if (mlServiceEnabled()) {
      const t0 = Date.now();
      try {
        if (!this.ready) await this.ensureStarted();
        // A cold ML instance pays the model-load cost, so allow more time than
        // the in-process transport needs.
        const result = await mlServicePost<MLPredictionResult>(
          "/predict",
          input,
          Math.max(timeoutMs, 30000)
        );
        if (
          result.status === "not_applicable" ||
          (result.status === "success" &&
            result.applicability === "MODEL_NOT_APPLICABLE")
        ) {
          return {
            ...result,
            status: "not_applicable",
            applicability: "MODEL_NOT_APPLICABLE",
            isAnomaly: false,
            latency_ms: Date.now() - t0
          };
        }

        if (result.status !== "success" || typeof result.isAnomaly !== "boolean") {
          throw new Error("Invalid remote ML prediction");
        }
        return { ...result, latency_ms: Date.now() - t0 };
      } catch (error: any) {
        this.ready = false;
        return { isAnomaly: false, score: 0, status: "error", latency_ms: Date.now() - t0,
          message: error?.message ?? "ML service unreachable" };
      }
    }
    if (!this.ready || !this.process) {
      try {
        await this.ensureStarted();
      } catch (err: any) {
        return { isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: `ML worker failed to start: ${err.message}` };
      }
      if (!this.ready || !this.process) {
        return { isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: "ML worker not ready" };
      }
    }

    return new Promise((resolve, reject) => {
      const id = `req-${++this.reqCounter}`;

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        resolve({ isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: "ML prediction timeout" });
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      const payload = JSON.stringify({ id, ...input }) + "\n";
      try {
        this.process!.stdin.write(payload);
      } catch (err: any) {
        clearTimeout(timeout);
        this.pendingRequests.delete(id);

        resolve({
          isAnomaly: false,
          score: 0,
          status: "error",
          latency_ms: 0,
          message: err.message
        });
      }
    });
  }

  private failPending(message: string): void {
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      this.pendingRequests.delete(id);

      pending.resolve({
        isAnomaly: false,
        score: 0,
        status: "error",
        latency_ms: 0,
        message
      });
    }
  }

  isReady(): boolean {
    return this.ready;
  }

  /**
   * Telemetry lifecycle state (Step 5): ready | starting | unavailable.
   * `starting` = a start is in flight or a live process exists but the ready
   * handshake hasn't completed; `unavailable` = no process / stopped / failed.
   */
  getLifecycleState(): "ready" | "starting" | "unavailable" {
    if (this.ready) return "ready";
    if (mlServiceEnabled()) return this.startPromise ? "starting" : "unavailable";
    if (!this.stopped && (this.startPromise || this.restartTimer)) return "starting";
    return "unavailable";
  }

  stop(): void {
    this.stopped = true;
    this.generation++;
    this.ready = false;

    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }

    this.rejectReady?.(new Error("ML worker stopped"));
    this.startPromise = null;

    this.failPending("ML worker stopped");

    const child = this.process;
    if (!child) return;

    // Keep the child reference until exit/close, preventing
    // overlapping processes during shutdown.
    try { child.stdin?.end(); } catch {}
    try { child.stdin?.destroy(); } catch {}
    try { child.stdout?.destroy(); } catch {}
    try { child.stderr?.destroy(); } catch {}
    try { child.unref?.(); } catch {}
    try { child.kill("SIGTERM"); } catch {}
  }
}

// ─── Singleton export ──────────────────────────────────────────────────────────
export const mlWorker = new MLWorker();
export default mlWorker;
