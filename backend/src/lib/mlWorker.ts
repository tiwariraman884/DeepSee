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
 *   Server start: spawn python once ***REMOVED*** load model into RAM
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
  /** Resolves the current start() promise via the ready handshake. */
  private resolveReady: (() => void) | null = null;

  constructor() {
    super();
    this.mlDir = path.join(process.cwd(), "..", "ml");
    this.scriptPath = path.join(this.mlDir, "predict_server.py");
  }

  /** Start the Python ML server process */
  async start(): Promise<void> {
    // Vercel injects ML_URL at runtime from the backend's private binding.
    if (mlServiceEnabled()) {
      const response = await fetch(new URL("/health", ***REMOVED***${mlServiceUrl()}/***REMOVED***), {
        signal: AbortSignal.timeout(15000), cache: "no-store",
      });
      if (!response.ok) throw new Error(***REMOVED***ML service health returned ${response.status}***REMOVED***);
      const data = await response.json() as { status?: string; modelAvailable?: boolean; anomalyModel?: boolean };
      if (data.status !== "ok" || (data.modelAvailable !== true && data.anomalyModel !== true)) {
        throw new Error("Remote ML anomaly model unavailable");
      }
      this.ready = true;
      this.stopped = false;
      return;
    }
    return new Promise((resolve, reject) => {
      console.log("[MLWorker] Spawning Python inference server...");

      this.process = spawn(getPythonBin(), [this.scriptPath], {
        cwd: this.mlDir,
        stdio: ["pipe", "pipe", "pipe"],
      });

      // ── stdout handler ─────────────────────────────────────────────────────
      this.process.stdout.on("data", (chunk: Buffer) => {
        this.buffer ***REMOVED***= chunk.toString();
        const lines = this.buffer.split("\n");
        this.buffer = lines.pop() ?? "";   // Keep incomplete line in buffer

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const msg = JSON.parse(line);

            if (msg.type === "ready") {
              this.ready = true;
              this.restartAttempts = 0;
              console.log(***REMOVED***[MLWorker] ✅ Python ML Server READY — model loaded in RAM (${msg.model})***REMOVED***);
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
        if (text) console.log(***REMOVED***[Python] ${text}***REMOVED***);
      });

      // ── Process exit / crash handler ───────────────────────────────────────
      this.process.on("exit", (code, signal) => {
        this.ready = false;
        console.warn(***REMOVED***[MLWorker] Python process exited (code=${code}, signal=${signal})***REMOVED***);

        // Reject all pending requests
        for (const [id, pending] of this.pendingRequests) {
          clearTimeout(pending.timeout);
          pending.reject(new Error("ML worker crashed"));
          this.pendingRequests.delete(id);
        }

        // Auto-restart (like a Kubernetes pod restart policy)
        if (this.stopped) return; // explicit shutdown — do not respawn
        if (this.restartAttempts < this.MAX_RESTARTS) {
          this.restartAttempts***REMOVED******REMOVED***;
          const delay = Math.min(1000 * this.restartAttempts, 10000);
          console.log(***REMOVED***[MLWorker] Restarting in ${delay}ms (attempt ${this.restartAttempts}/${this.MAX_RESTARTS})...***REMOVED***);
          // Track the restart in ***REMOVED***startPromise***REMOVED*** exactly as ensureStarted() does.
          // The bare ***REMOVED***this.start().catch(...)***REMOVED*** here left startPromise null, so
          // getLifecycleState() reported "unavailable" while a restart was in
          // flight and a concurrent ensureStarted() could spawn a SECOND Python
          // process — two processes sharing one stdin/stdout protocol.
          setTimeout(() => {
            if (this.stopped) return;
            this.startPromise = this.start()
              .catch((err) => { console.error("[MLWorker] Restart failed:", err?.message ?? err); })
              .finally(() => { this.startPromise = null; });
          }, delay).unref?.();
        } else {
          console.error("[MLWorker] Max restarts reached. Giving up.");
        }
      });

      this.process.on("error", (err) => {
        console.error("[MLWorker] Process error:", err.message);
        reject(err);
      });

      // Timeout if model doesn't load in 30s — unref'd and cleared on ready
      // so it never keeps the event loop alive after a successful startup.
      const loadTimeout = setTimeout(() => {
        if (!this.ready) {
          reject(new Error("[MLWorker] Timeout: Python server did not become ready in 30s"));
        }
      }, 30000);
      loadTimeout.unref?.();
      this.resolveReady = () => {
        clearTimeout(loadTimeout);
        resolve();
      };
    });
  }

  /**
   * Ensure the Python inference server is running.
   * Lazy-start: server.ts calls start() at boot, but tests / library consumers
   * that use the routes directly get an automatic spawn on first predict()
   * instead of a silent ***REMOVED***status: "error"***REMOVED*** reply.
   */
  ensureStarted(): Promise<void> {
    if (this.ready) return Promise.resolve();
    if (!this.startPromise) {
      this.startPromise = this.start().finally(() => { this.startPromise = null; });
    }
    return this.startPromise;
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
        return { isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: ***REMOVED***ML worker failed to start: ${err.message}***REMOVED*** };
      }
      if (!this.ready || !this.process) {
        return { isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: "ML worker not ready" };
      }
    }

    return new Promise((resolve, reject) => {
      const id = ***REMOVED***req-${***REMOVED******REMOVED***this.reqCounter}***REMOVED***;

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        resolve({ isAnomaly: false, score: 0, status: "error", latency_ms: 0, message: "ML prediction timeout" });
      }, timeoutMs);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      const payload = JSON.stringify({ id, ...input }) ***REMOVED*** "\n";
      this.process!.stdin.write(payload);
    });
  }

  isReady(): boolean {
    return this.ready;
  }

  /**
   * Telemetry lifecycle state (Step 5): ready | starting | unavailable.
   * ***REMOVED***starting***REMOVED*** = a start is in flight or a live process exists but the ready
   * handshake hasn't completed; ***REMOVED***unavailable***REMOVED*** = no process / stopped / failed.
   */
  getLifecycleState(): "ready" | "starting" | "unavailable" {
    if (this.ready) return "ready";
    if (mlServiceEnabled()) return this.startPromise ? "starting" : "unavailable";
    if (this.startPromise !== null || (this.process !== null && !this.stopped)) return "starting";
    return "unavailable";
  }

  stop(): void {
    if (mlServiceEnabled()) {
      this.ready = false;
      this.stopped = true;
      return;
    }
    if (this.process) {
      this.stopped = true; // exit handler must not auto-restart
      const child = this.process;
      this.process = null;
      this.ready = false;

      // Order matters on Windows: SIGTERM is emulated as TerminateProcess, and
      // destroying the parent's ends of the pipes first avoids EPIPE noise from
      // the dying child's writes.
      //
      // ***REMOVED***.unref()***REMOVED*** alone was NOT sufficient and is why Jest kept printing
      // "did not exit one second after the test run": unref only removes the
      // handle from the event-loop ref count, it does not close the socket. Two
      // pipe sockets stayed open after every stop(). ***REMOVED***.destroy()***REMOVED*** / ***REMOVED***.end()***REMOVED***
      // actually release them. unref() is kept as a belt-and-braces measure for
      // older Node versions where destroy() is not on the type.
      try { child.stdin?.end(); } catch { /* already closed */ }
      try { child.stdin?.destroy(); } catch { /* already destroyed */ }
      try { child.stdout?.destroy(); } catch { /* already destroyed */ }
      try { child.stderr?.destroy(); } catch { /* already destroyed */ }
      try { child.unref?.(); } catch { /* already unref'd */ }
      try { child.kill("SIGTERM"); } catch { /* already exited */ }
    }
  }
}

// ─── Singleton export ──────────────────────────────────────────────────────────
export const mlWorker = new MLWorker();
export default mlWorker;
