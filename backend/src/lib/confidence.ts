/**
 * Canonical confidence units.
 *
 * ── The bug this prevents ────────────────────────────────────────────────────
 * `inspection_evidence.confidence` had ONE column and TWO units:
 *
 *   · threat findings  → 0.72 … 1.0      (fraction)
 *   · marine species   → 50.1 … 100.0    (percent)   ← inspectionAI.ts
 *
 * Consequences found in the live database:
 *   · AVG(confidence) = 950%  (a meaningless number)
 *   · the UI multiplies by 100, so those rows rendered as "9570%"
 *   · readers had to guess with a `value > 1 ? … : …` heuristic
 *
 * ── The rule ────────────────────────────────────────────────────────────────
 * A confidence is ALWAYS a fraction in [0, 1] at rest and in transit. Convert
 * exactly once, at the boundary where a producer hands over a number, using
 * `normaliseConfidence`. Convert to a percentage string only at render time,
 * using `formatConfidencePct`.
 *
 * The classifier returns a fraction today. If it ever returns a percent, the
 * canonical store stays correct instead of silently doubling the unit.
 */

/**
 * Coerce any confidence-like input to a fraction in [0, 1].
 *
 * - `null` / `undefined` / non-finite / negative → `null` (unknown, NOT zero:
 *   zero would mean "certain it is not this", which is a different claim).
 * - A value ≤ 1 is treated as a fraction; > 1 is treated as a percentage.
 */
export function normaliseConfidence(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : raw === null || raw === undefined ? NaN : Number(raw);
  // `!Number.isFinite` catches NaN, ±Infinity and non-numeric strings alike.
  // Note: `Math.min(1, NaN)` returns NaN (not 1), so this guard must come first.
  if (!Number.isFinite(n) || n < 0) return null;

  // A softmax/float artefact can land just above 1 (e.g. 1.0000001). Treat a
  // small overshoot as "certain" and clamp — otherwise it would be misread as a
  // percentage and collapse to 0.01 (a 100x error in the opposite direction).
  // Real percentages from the legacy bug were always ≥ 50, so 1.5 is a safe
  // boundary between "float noise" and "percent".
  if (n <= 1.5) return Math.min(1, n);

  // Above 1.5 → legacy percent. Convert once, then clamp.
  return Math.min(1, n / 100);
}

/** Render a fraction (or a legacy percent value) as a whole-percent string. */
export function formatConfidencePct(raw: unknown): string {
  const fraction = normaliseConfidence(raw);
  if (fraction === null) return "n/a";
  return `${Math.round(fraction * 100)}%`;
}
