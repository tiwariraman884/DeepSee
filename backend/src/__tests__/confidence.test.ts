/**
 * Confidence-unit regression suite.
 *
 * ── The defect ───────────────────────────────────────────────────────────────
 * ***REMOVED***inspection_evidence.confidence***REMOVED*** held ONE column with TWO units:
 *
 *   threat findings  → 0.72 … 1.0      (fraction)  ← THREAT_LIBRARY
 *   marine species   → 50.1 … 100.0    (percent)   ← inspectionAI ***REMOVED**** 1000 / 10***REMOVED***
 *
 * Observed in the live database: 2,272 fraction rows, 321 percent rows,
 * ***REMOVED***AVG(confidence)***REMOVED*** = 950%. The UI multiplies by 100, so the percent rows
 * rendered as "9570%".
 *
 * The canonical unit is now a FRACTION in [0, 1] everywhere, enforced by
 * ***REMOVED***src/lib/confidence.ts***REMOVED*** and applied at both persistence boundaries.
 */
import {
  normaliseConfidence,
  formatConfidencePct,
} from "../lib/confidence";
import { formatConfidence } from "../lib/incidentReport";

describe("normaliseConfidence — canonical fraction in [0,1]", () => {
  it("passes a fraction through unchanged", () => {
    expect(normaliseConfidence(0.91)).toBeCloseTo(0.91, 6);
    expect(normaliseConfidence(0)).toBe(0);
    expect(normaliseConfidence(1)).toBe(1);
  });

  it("converts a legacy percent to a fraction", () => {
    expect(normaliseConfidence(95.7)).toBeCloseTo(0.957, 6);
    expect(normaliseConfidence(50.1)).toBeCloseTo(0.501, 6);
    expect(normaliseConfidence(100)).toBe(1);
  });

  it("clamps float overshoot instead of producing > 1", () => {
    expect(normaliseConfidence(1.0000001)).toBe(1);
    expect(normaliseConfidence(100.4)).toBe(1);
  });

  it("returns null for unknown/invalid input rather than 0", () => {
    // 0 would claim "certainly not this"; null means "no score available".
    expect(normaliseConfidence(null)).toBeNull();
    expect(normaliseConfidence(undefined)).toBeNull();
    expect(normaliseConfidence(NaN)).toBeNull();
    expect(normaliseConfidence(Infinity)).toBeNull();
    expect(normaliseConfidence(-1)).toBeNull();
    expect(normaliseConfidence("not-a-number")).toBeNull();
  });

  it("accepts numeric strings from JSON transports", () => {
    expect(normaliseConfidence("0.87")).toBeCloseTo(0.87, 6);
    expect(normaliseConfidence("87")).toBeCloseTo(0.87, 6);
  });

  it("always yields a value inside [0,1] for any finite input", () => {
    for (const v of [0, 0.0001, 0.5, 1, 1.5, 2, 33, 99.9, 100, 250]) {
      const out = normaliseConfidence(v);
      expect(out).not.toBeNull();
      expect(out!).toBeGreaterThanOrEqual(0);
      expect(out!).toBeLessThanOrEqual(1);
    }
  });
});

describe("formatConfidencePct — render-time only", () => {
  it("renders a fraction as a whole percent", () => {
    expect(formatConfidencePct(0.91)).toBe("91%");
    expect(formatConfidencePct(0.957)).toBe("96%");
  });

  it("renders a legacy percent correctly (no 100x error)", () => {
    // The old UI did ***REMOVED***confidence * 100***REMOVED*** → "9570%". That must never happen.
    expect(formatConfidencePct(95.7)).toBe("96%");
  });

  it("renders unknown as n/a", () => {
    expect(formatConfidencePct(null)).toBe("n/a");
    expect(formatConfidencePct(undefined)).toBe("n/a");
  });
});

describe("incidentReport.formatConfidence — legacy rows stay readable", () => {
  it("normalises both units to the same display string", () => {
    // A pre-fix percent row and a post-fix fraction row describing the same
    // confidence must render identically.
    const legacy = formatConfidence(91);
    const current = formatConfidence(0.91);
    expect(legacy.display).toBe("91%");
    expect(current.display).toBe("91%");
    expect(legacy.value).toBeCloseTo(0.91, 6);
    expect(current.value).toBeCloseTo(0.91, 6);
  });

  it("keeps null as n/a", () => {
    expect(formatConfidence(null).display).toBe("n/a");
    expect(formatConfidence(null).value).toBeNull();
  });
});

describe("THREAT_LIBRARY — declared confidences are canonical", () => {
  it("every seeded threat confidence is a fraction in [0,1]", async () => {
    // Read the module so this fails if someone adds a percent literal.
    const src = require("fs").readFileSync(
      require("path").join(__dirname, "..", "lib", "pipeline", "inspectionSimulator.ts"),
      "utf8"
    );
    const literals = [...src.matchAll(/confidence:\s*([0-9]*\.?[0-9]***REMOVED***)/g)].map((m) => Number(m[1]));
    expect(literals.length).toBeGreaterThan(0);
    for (const v of literals) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
