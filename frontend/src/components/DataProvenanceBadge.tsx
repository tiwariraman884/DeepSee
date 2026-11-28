"use client";

import React from "react";
import { formatDataSourceBadge, SourceOrigin } from "@/lib/provenanceLabel";

export interface DataProvenanceBadgeProps {
  sourceOrigin?: SourceOrigin | string | null;
  acquisitionMode?: string | null;
  source?: string | null;
  mlReady?: boolean;
  missingFeatures?: string[];
}

const TONE_CLASSES: Record<string, string> = {
  neutral: "bg-slate-800/80 text-slate-300 border-slate-600/60",
  info: "bg-cyan-950/80 text-cyan-300 border-cyan-500/40",
  warn: "bg-amber-950/80 text-amber-300 border-amber-500/40",
  verified: "bg-emerald-950/80 text-emerald-300 border-emerald-500/40",
};

export function DataProvenanceBadge(props: DataProvenanceBadgeProps) {
  const { label, tone, mlNote } = formatDataSourceBadge(props);
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
      <span className={***REMOVED***px-2 py-0.5 rounded border ${TONE_CLASSES[tone]}***REMOVED***}>{label}</span>
      {mlNote && (
        <span
          className="px-2 py-0.5 rounded border bg-rose-950/60 text-rose-300 border-rose-500/40"
          title={mlNote}
        >
          {mlNote}
        </span>
      )}
    </span>
  );
}
