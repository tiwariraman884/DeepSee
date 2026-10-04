/**
 * DeepSee vision camera smoke test (Phase 6E).
 * ============================================================
 * Usage: npm run vision:camera:test [-- --frames 20 --infer|--no-infer --device 0]
 *
 *   1. discover configured camera
 *   2. connect
 *   3. capture N frames through the REAL bounded VisionPipeline
 *   4. measure FPS ***REMOVED*** capture latency (never configured values)
 *   5. optionally run resident MobileNet inference per processed frame
 *   6. report drops/queue, cleanup test artifacts, exit cleanly
 *
 * Exit codes: 0 PASS · 2 NO_CAMERA (or inference skipped path still 0 with
 * note) · 1 FAILURE. Missing hardware exits 2 with a clear error — never a
 * silent fixture fallback.
 */
import { UsbCameraSource } from "../src/lib/vision/sources";
import { VisionPipeline } from "../src/lib/vision/pipeline";
import { LocalVisionFrameStorage } from "../src/lib/vision/storage";
import { analyseFrame } from "../src/lib/inspectionAI";
import { speciesWorker } from "../src/lib/speciesWorker";
import { getDb } from "../src/db";
import fs from "fs";
import os from "os";
import path from "path";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i ***REMOVED*** 1] ? process.argv[i ***REMOVED*** 1] : fallback;
}

async function main(): Promise<number> {
  const frames = Math.max(1, Math.min(200, Number(arg("--frames", "20")) || 20));
  const wantInfer = !process.argv.includes("--no-infer");
  const device = arg("--device", process.env.VISION_CAMERA_DEVICE ?? "0");

  console.log("DeepSee Vision Camera Test");
  console.log("");

  const source = new UsbCameraSource(device);
  const status = await source.connect();
  console.log(***REMOVED***Source: ${status.sourceType}***REMOVED***);
  if (!status.connected) {
    console.log(***REMOVED***Connected: NO (${status.errorCode ?? "unknown"} — ${status.errorDetail ?? ""})***REMOVED***);
    console.log("Status: NO_CAMERA");
    return 2;
  }
  const dev: any = (status as any).deviceInfo ?? {};
  console.log(***REMOVED***Device: ${dev.deviceId ?? device} (${dev.deviceName ?? "?"})***REMOVED***);
  console.log(***REMOVED***Resolution: ${dev.width ?? "?"}x${dev.height ?? "?"}***REMOVED***);
  console.log("Connected: YES");
  console.log("");

  let inferReady = false;
  if (wantInfer) {
    try {
      if (!speciesWorker.isReady) await speciesWorker.start();
      inferReady = speciesWorker.isReady;
    } catch { /* fall through */ }
  }
  console.log(***REMOVED***Inference backend: ${inferReady ? "resident MobileNet (analyseFrame)" : "SKIPPED (worker unavailable)"}***REMOVED***);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-camtest-"));
  const pipe = new VisionPipeline({
    infer: inferReady ? analyseFrame : (async () => null),
    storage: new LocalVisionFrameStorage(tmpDir, 50),
    maxQueue: 3,
    analysisIntervalMs: 500,
  });

  const t0 = Date.now();
  let captured = 0;
  const inspectId = ***REMOVED***camera-smoke-${Date.now().toString(36)}***REMOVED***;
  for (let i = 0; i < frames; i***REMOVED******REMOVED***) {
    try {
      const frame = await source.captureFrame(inspectId, i ***REMOVED*** 1);
      captured ***REMOVED***= 1;
      pipe.submitFrame(frame);
    } catch (e: any) {
      console.log(***REMOVED***capture ${i ***REMOVED*** 1} failed: ${e?.message ?? e}***REMOVED***);
      break;
    }
  }
  await pipe.drain();
  const elapsedS = (Date.now() - t0) / 1000;
  const c = pipe.getCounters();
  const st: any = source.getStatus();
  const measuredFps = elapsedS > 0 ? Math.round((captured / elapsedS) * 100) / 100 : 0;

  console.log("");
  console.log(***REMOVED***Frames captured: ${captured}***REMOVED***);
  console.log(***REMOVED***Elapsed: ${elapsedS.toFixed(2)} s***REMOVED***);
  console.log(***REMOVED***Measured FPS: ${measuredFps}***REMOVED***);
  console.log(***REMOVED***Frames processed: ${c.framesProcessed}***REMOVED***);
  console.log(***REMOVED***Dropped frames: ${c.framesDropped}***REMOVED***);
  console.log(***REMOVED***Queue depth: ${c.queueDepth}***REMOVED***);
  console.log(***REMOVED***Average capture: ${st.captureStats?.avgCaptureMs ?? "n/a"} ms***REMOVED***);
  console.log(***REMOVED***Average inference: ${c.avgInferenceMs ?? "n/a"} ms***REMOVED***);
  console.log(***REMOVED***Last quality: ${c.lastQualityStatus ?? "n/a"}***REMOVED***);

  // Cleanup: test artifacts must not pollute the shared DB or disk.
  try {
    const db = getDb();
    db.prepare("DELETE FROM vision_frames WHERE inspection_id = ?").run(inspectId);
    db.prepare("DELETE FROM inspection_evidence WHERE inspection_id = ?").run(inspectId);
  } catch { /* best-effort */ }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch { /* best-effort */ }
  try {
    await source.disconnect();
  } catch { /* best-effort */ }
  try {
    speciesWorker.stop();
  } catch { /* best-effort */ }

  const pass = captured > 0;
  console.log("");
  console.log(***REMOVED***Status: ${pass ? "PASS" : "FAIL"}***REMOVED***);
  return pass ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error("Camera test failed:", e?.message ?? e);
    process.exit(1);
  });
