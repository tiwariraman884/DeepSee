/**
 * Inspection AI — simulated camera-frame analysis for drone inspections.
 * ======================================================================
 * Software-only simulation (no physical cameras / RTSP / WebRTC):
 *
 *   1. Picks one local sample frame from frontend/public/species/samples/
 *      (the same images the Species Classifier page uses).
 *   2. Runs it through the EXISTING resident species worker (real ML model,
 *      real label mapping from ml/species_label_map.json).
 *   3. Enriches with conservation data from the existing species DB.
 *
 * Everything the pipeline emits from this module is explicitly tagged
 * ***REMOVED***simulation: true***REMOVED*** so the UI can label detections as SIMULATION /
 * DEMO DETECTION instead of implying production-grade real-world perception.
 * The threat-type findings (oil film, debris, ...) are heuristic demo
 * detections, NOT model outputs — only the species classification below is
 * backed by an actual trained model.
 */

import fs from "fs";
import path from "path";
import { speciesWorker } from "./speciesWorker";
import { dbQueryOne } from "../db/adapter";
import { normaliseConfidence } from "./confidence";

let _labelMap: any = null;
function getLabelMap(): any {
  if (_labelMap) return _labelMap;
  try {
    _labelMap = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "..", "ml", "species_label_map.json"), "utf-8")
    );
  } catch {
    _labelMap = { classToSpecies: {}, displayNames: {} };
  }
  return _labelMap;
}

function getSamplesDir(): string {
  return path.join(process.cwd(), "..", "frontend", "public", "species", "samples");
}

/** Pick a deterministic-ish random sample frame (uniform over available files). */
export function pickSampleFrame(): { file: string; base64: string } | null {
  try {
    const dir = getSamplesDir();
    const files = fs.readdirSync(dir).filter((f) => /\.(webp|png|jpe?g)$/i.test(f));
    if (files.length === 0) return null;
    const file = files[Math.floor(Math.random() * files.length)];
    return { file, base64: fs.readFileSync(path.join(dir, file)).toString("base64") };
  } catch {
    return null;
  }
}

export interface AiDetection {
  kind: "marine_species";
  label: string;
  /**
   * CANONICAL UNIT: fraction in [0, 1], or null when the classifier produced no
   * usable score. Null is deliberate — it means "unknown", which is a different
   * claim from 0 ("certainly not this"). Render with formatConfidencePct().
   */
  confidence: number | null;
  detail: string;
  /** Always true for findings emitted by this simulation module. */
  simulation: boolean;
  conservation?: string;
  frameFile?: string;
  modelId?: string;
  modelVersion?: string;
  actualModel?: string;
  modelFallback?: boolean;
  limitation?: string;
}

/**
 * Analyse one frame with the real species classifier.
 * When ***REMOVED***imageB64***REMOVED*** is provided (normalized vision-pipeline bytes) it is used
 * directly; otherwise one local sample frame is picked (legacy behavior).
 * Returns null when the worker is unavailable — callers must degrade to
 * heuristic findings only rather than fabricating a detection.
 */
export async function analyseFrame(imageB64?: string, frameFile?: string): Promise<AiDetection | null> {
  let file = frameFile ?? null;
  let base64 = imageB64 ?? null;
  if (!base64) {
    const frame = pickSampleFrame();
    if (!frame) return null;
    file = frame.file;
    base64 = frame.base64;
  }

  let raw: any = null;
  try {
    if (!speciesWorker.isReady) {
      try { await speciesWorker.start(); } catch { /* fall through */ }
    }
    if (!speciesWorker.isReady) return null;
    raw = await speciesWorker.classify(base64);
  } catch {
    return null;
  }

  if (raw?.status !== "success" || !raw.species) return null;

  // Do not publish uncertain or unsupported-input predictions as species findings.
  // These states indicate the classifier lacks sufficient confidence to identify
  // the species. Publishing them as inspection findings would misrepresent
  // unvalidated AI suggestions as confirmed identifications.
  if (raw.uncertain === true || raw.uncertaintyState === "UNCERTAIN" ||
      raw.uncertaintyState === "UNSUPPORTED_INPUT") {
    return null;
  }

  const map = getLabelMap();
  const keys = Object.keys(map.classToSpecies || {});
  const lower = String(raw.species).trim().toLowerCase();
  const cls =
    keys.find((k) => k.toLowerCase() === lower) ??
    keys.find((k) => k.toLowerCase().replace(/[\s_]/g, "") === lower.replace(/[\s_]/g, "")) ??
    String(raw.species).trim();

  const speciesIds: string[] = map.classToSpecies?.[cls] ?? [];
  const displayName: string = map.displayNames?.[cls] ?? cls.replace(/_/g, " ");

  // Conservation from the existing species DB (first mapped species).
  let conservation: string | undefined;
  if (speciesIds.length > 0) {
    try {
      const row = await dbQueryOne<any>(
        "SELECT conservation, threat_level FROM species WHERE id = $1",
        [speciesIds[0]]
      );
      if (row) conservation = row.threat_level ?? row.conservation;
    } catch { /* enrichment is best-effort */ }
  }

  // ── Confidence unit ────────────────────────────────────────────────────────
  // CANONICAL UNIT: a fraction in [0, 1]. This function used to return a
  // PERCENT (***REMOVED**** 1000 / 10***REMOVED*** → 95.7) while every other evidence producer stored a
  // fraction (0.72–1.0). One column, two units:
  //   · AVG(confidence) read 950% (impossible)
  //   · LiveCameraFeed / InspectionConsole multiply by 100, so these rows
  //     rendered as "9570%"
  //   · incidentReport.formatConfidence needed a ***REMOVED***> 1***REMOVED*** heuristic to cope
  // The nullable-confidence test also flags a negative or non-finite value.
  const confidence = normaliseConfidence(raw.confidence ?? raw.score);

  return {
    kind: "marine_species",
    label: displayName,
    confidence,
    detail: ***REMOVED***Potential protected species detected in inspection frame (${file ?? "pipeline-frame"})***REMOVED***,
    simulation: true,
    conservation,
    frameFile: file ?? undefined,
    modelId: typeof raw.modelId === "string" ? raw.modelId : undefined,
    modelVersion: typeof raw.modelVersion === "string" ? raw.modelVersion : undefined,
    actualModel: typeof raw.actualModel === "string" ? raw.actualModel : undefined,
    modelFallback: typeof raw.fallback === "boolean" ? raw.fallback : undefined,
    limitation: typeof raw.limitation === "string" ? raw.limitation : undefined,
  };
}
