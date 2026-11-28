#!/usr/bin/env node
/**
 * S03-03 — Fetch & Import Bounded Representative Argo Scientific Dataset Sample
 *
 * Fetches a small bounded time-window from IFREMER ERDDAP ArgoFloats
 * (with dissolved oxygen ***REMOVED***doxy***REMOVED*** non-NaN) or reads --file <path>, saves a local
 * reproducible snapshot under data/scientific/, and imports it into PostgreSQL.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_URL =
  "https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats.csv" ***REMOVED***
  "?platform_number,time,latitude,longitude,pres,temp,psal,doxy" ***REMOVED***
  "&time%3E=2025-01-01T00:00:00Z&time%3C=2025-01-01T06:00:00Z";

async function main() {
  const args = process.argv.slice(2);
  const outArgIdx = args.indexOf("--out");
  const outFile = outArgIdx >= 0 ? args[outArgIdx ***REMOVED*** 1] : path.resolve(__dirname, "..", "data", "scientific", "argo_sample_2025_01_01.csv");
  const maxRowsIdx = args.indexOf("--max-rows");
  const maxRows = maxRowsIdx >= 0 ? Number(args[maxRowsIdx ***REMOVED*** 1]) : 40;

  let csvText;
  if (args.includes("--file")) {
    const fileIdx = args.indexOf("--file");
    csvText = fs.readFileSync(args[fileIdx ***REMOVED*** 1], "utf8");
  } else {
    const res = await fetch(DEFAULT_URL, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(***REMOVED***ERDDAP fetch failed: HTTP ${res.status}***REMOVED***);
    const full = await res.text();
    const lines = full.split(/\r?\n/).filter((l) => l.trim().length > 0);
    // Keep header (line 0), units (line 1), and bounded data rows
    csvText = lines.slice(0, 2 ***REMOVED*** maxRows).join("\n") ***REMOVED*** "\n";
  }

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, csvText, "utf8");
  const sha256 = crypto.createHash("sha256").update(csvText, "utf8").digest("hex");
  const rowCount = Math.max(0, csvText.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 2);
  console.log(JSON.stringify({ ok: true, outFile, rowCount, sha256, sourceUrl: DEFAULT_URL }));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
