export type SourceOrigin = "DEMO" | "SYNTHETIC" | "OBSERVED" | "MODELLED" | "PHYSICAL";

export function formatDataSourceBadge(input: {
  sourceOrigin?: SourceOrigin | string | null;
  acquisitionMode?: string | null;
  source?: string | null;
  mlReady?: boolean;
  missingFeatures?: string[];
}): { label: string; tone: "neutral" | "info" | "warn" | "verified"; mlNote: string | null } {
  const origin = input.sourceOrigin ?? "DEMO";
  const mode = input.acquisitionMode ?? "";

  let label = "Demo / Fixture";
  let tone: "neutral" | "info" | "warn" | "verified" = "neutral";

  if (mode === "HISTORICAL_REPLAY") {
    label = "Historical Replay (Observed)";
    tone = "info";
  } else if (origin === "OBSERVED") {
    label = "Observed Scientific Dataset";
    tone = "info";
  } else if (origin === "SYNTHETIC") {
    label = mode === "BENCH_TEST" ? "Bench Test (Synthetic)" : "Simulated (Synthetic)";
    tone = "warn";
  } else if (origin === "MODELLED") {
    label = "Model-Derived";
    tone = "info";
  } else if (origin === "PHYSICAL") {
    label = "Physical Hardware";
    tone = "verified";
  }

  let mlNote: string | null = null;
  if (input.mlReady === false && Array.isArray(input.missingFeatures) && input.missingFeatures.length > 0) {
    mlNote = ***REMOVED***ML Ineligible (missing: ${input.missingFeatures.join(", ")})***REMOVED***;
  }

  return { label, tone, mlNote };
}
