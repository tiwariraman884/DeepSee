/**
 * S03-03 — Scientific Dataset Importer (Argo GDAC / IFREMER ERDDAP)
 *
 * Imports bounded representative samples into PostgreSQL/SQLite with full
 * dataset provenance, SHA-256 checksum, unit normalization, QC flag checks,
 * and idempotent reading_id deduplication.
 */
import crypto from "crypto";
import { dbExecute } from "../../db/adapter";
import {
  ARGO_DATASET_METADATA,
  ArgoErddapAdapter,
  parseArgoCsvText,
} from "./argoAdapter";
import {
  NOAA_NERRS_METADATA,
  NoaaNerrsAdapter,
  parseNoaaNerrsCsvText,
} from "./noaaNerrsAdapter";
import type { NormalizedAdapterRecord } from "./types";

export interface DatasetImportSummary {
  importId: string;
  provider: string;
  datasetId: string;
  datasetVersion: string;
  sourceUrl: string;
  license: string;
  attribution: string;
  retrievedAt: string;
  checksumSha256: string;
  recordCount: number;
  importedCount: number;
  rejectedCount: number;
  mlReadyCount: number;
  variables: string[];
  missingVariables: string[];
}

export async function importArgoCsvSample(params: {
  csvText: string;
  sourceUrl?: string;
  datasetVersion?: string;
  retrievedAt?: string;
  maxRows?: number;
}): Promise<DatasetImportSummary> {
  const adapter = new ArgoErddapAdapter();
  const rows = parseArgoCsvText(params.csvText).slice(0, params.maxRows ?? 100);
  const retrievedAt = params.retrievedAt ?? new Date().toISOString();
  const datasetVersion = params.datasetVersion ?? retrievedAt.slice(0, 10);
  const sourceUrl = params.sourceUrl ?? ARGO_DATASET_METADATA.sourceUrl;
  const checksumSha256 = crypto.createHash("sha256").update(params.csvText, "utf8").digest("hex");
  const importId = ***REMOVED***imp-argo-${Date.now()}-${checksumSha256.slice(0, 8)}***REMOVED***;

  let importedCount = 0;
  let rejectedCount = 0;
  let mlReadyCount = 0;
  const seenSensors = new Set<string>();

  for (const raw of rows) {
    const rec = adapter.parseAndNormalize(raw, {
      datasetId: ARGO_DATASET_METADATA.datasetId,
      datasetVersion,
      acquisitionMode: "SCIENTIFIC_IMPORT",
      ingestedAt: retrievedAt,
    });

    if (!rec.validation.valid) {
      rejectedCount***REMOVED******REMOVED***;
      continue;
    }

    if (!seenSensors.has(rec.sensorId)) {
      seenSensors.add(rec.sensorId);
      await dbExecute(
        ***REMOVED***INSERT INTO sensors (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
         VALUES ($1, $2, 'temperature', $3, $4, TRUE, 'online', $5, $6)
         ON CONFLICT (id) DO UPDATE SET updated_at = EXCLUDED.updated_at***REMOVED***,
        [
          rec.sensorId,
          rec.sensorName,
          rec.provenance.lat ?? 0,
          rec.provenance.lng ?? 0,
          rec.provenance.observedAt,
          JSON.stringify({
            temp: rec.temperature,
            salinity: rec.salinity,
            oxygen: rec.oxygen,
          }),
        ]
      );
    }

    const res = await dbExecute(
      ***REMOVED***INSERT INTO sensor_readings (
         sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at,
         source, device_id, reading_id, payload_hash,
         source_origin, acquisition_mode, source_provider, dataset_id, dataset_version,
         scenario_id, replay_session_id, observed_at, replayed_at, ingested_at,
         lat, lng, depth_m, unit_system, quality_flags, schema_version,
         ml_ready, missing_features
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         'observed_api', NULL, $8, $9,
         'OBSERVED', 'SCIENTIFIC_IMPORT', $10, $11, $12,
         NULL, NULL, $13, NULL, $14,
         $15, $16, $17, 'SI_MARINE', $18, 2,
         $19, $20
       )
       ON CONFLICT DO NOTHING***REMOVED***,
      [
        rec.sensorId,
        rec.ph,
        rec.temperature,
        rec.salinity,
        rec.oxygen,
        rec.turbidity,
        rec.provenance.observedAt,
        rec.readingId,
        rec.payloadHash,
        rec.provenance.sourceProvider,
        rec.provenance.datasetId,
        rec.provenance.datasetVersion,
        rec.provenance.observedAt,
        retrievedAt,
        rec.provenance.lat,
        rec.provenance.lng,
        rec.provenance.depthM,
        rec.provenance.qualityFlags,
        rec.validation.mlReady,
        rec.validation.missingFeatures,
      ]
    );
    if (res.rowCount > 0) importedCount***REMOVED******REMOVED***;
    if (rec.validation.mlReady) mlReadyCount***REMOVED******REMOVED***;
  }

  const variables = ["temperature", "salinity", "oxygen", "depthM", "lat", "lng"];
  const missingVariables = ["ph", "turbidity"];

  await dbExecute(
    ***REMOVED***INSERT INTO dataset_imports
       (id, provider, dataset_id, dataset_version, source_url, license, attribution,
        retrieved_at, checksum_sha256, record_count, imported_count, rejected_count,
        ml_ready_count, variables_json, missing_vars_json, metadata_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)***REMOVED***,
    [
      importId,
      ARGO_DATASET_METADATA.provider,
      ARGO_DATASET_METADATA.datasetId,
      datasetVersion,
      sourceUrl,
      ARGO_DATASET_METADATA.license,
      ARGO_DATASET_METADATA.attribution,
      retrievedAt,
      checksumSha256,
      rows.length,
      importedCount,
      rejectedCount,
      mlReadyCount,
      variables,
      missingVariables,
      { note: "Bounded representative Argo sample; pH & turbidity not present in subset." },
    ]
  );

  return {
    importId,
    provider: ARGO_DATASET_METADATA.provider,
    datasetId: ARGO_DATASET_METADATA.datasetId,
    datasetVersion,
    sourceUrl,
    license: ARGO_DATASET_METADATA.license,
    attribution: ARGO_DATASET_METADATA.attribution,
    retrievedAt,
    checksumSha256,
    recordCount: rows.length,
    importedCount,
    rejectedCount,
    mlReadyCount,
    variables,
    missingVariables,
  };
}

export async function importNoaaNerrsCsvSample(params: {
  csvText: string;
  sourceUrl?: string;
  datasetVersion?: string;
  retrievedAt?: string;
  maxRows?: number;
}): Promise<DatasetImportSummary> {
  const adapter = new NoaaNerrsAdapter();
  const allRows = parseNoaaNerrsCsvText(params.csvText);
  const rows = typeof params.maxRows === "number" ? allRows.slice(0, params.maxRows) : allRows;
  const retrievedAt = params.retrievedAt ?? new Date().toISOString();
  const datasetVersion = params.datasetVersion ?? "2025-10";
  const sourceUrl = params.sourceUrl ?? NOAA_NERRS_METADATA.sourceUrl;
  const checksumSha256 = crypto.createHash("sha256").update(params.csvText, "utf8").digest("hex");
  const importId = ***REMOVED***imp-noaa-${Date.now()}-${checksumSha256.slice(0, 8)}***REMOVED***;

  let importedCount = 0;
  let rejectedCount = 0;
  let mlReadyCount = 0;
  const seenSensors = new Set<string>();

  for (const raw of rows) {
    const rec: NormalizedAdapterRecord = adapter.parseAndNormalize(raw, {
      datasetId: NOAA_NERRS_METADATA.datasetId,
      datasetVersion,
      acquisitionMode: "SCIENTIFIC_IMPORT",
      ingestedAt: retrievedAt,
    });

    if (!rec.validation.valid) {
      rejectedCount***REMOVED******REMOVED***;
      continue;
    }

    if (!seenSensors.has(rec.sensorId)) {
      seenSensors.add(rec.sensorId);
      await dbExecute(
        ***REMOVED***INSERT INTO sensors (id, name, type, lat, lng, online, status, updated_at, last_reading_json)
         VALUES ($1, $2, 'temperature', $3, $4, TRUE, 'online', $5, $6)
         ON CONFLICT (id) DO UPDATE SET updated_at = EXCLUDED.updated_at***REMOVED***,
        [
          rec.sensorId,
          rec.sensorName,
          rec.provenance.lat ?? 0,
          rec.provenance.lng ?? 0,
          rec.provenance.observedAt,
          JSON.stringify({
            temp: rec.temperature,
            ph: rec.ph,
            salinity: rec.salinity,
            oxygen: rec.oxygen,
            turbidity: rec.turbidity,
          }),
        ]
      );
    }

    const res = await dbExecute(
      ***REMOVED***INSERT INTO sensor_readings (
         sensor_id, ph, temp, salinity, oxygen, turbidity, recorded_at,
         source, device_id, reading_id, payload_hash,
         source_origin, acquisition_mode, source_provider, dataset_id, dataset_version,
         scenario_id, replay_session_id, observed_at, replayed_at, ingested_at,
         lat, lng, depth_m, unit_system, quality_flags, schema_version,
         ml_ready, missing_features
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         'observed_api', NULL, $8, $9,
         'OBSERVED', 'SCIENTIFIC_IMPORT', $10, $11, $12,
         NULL, NULL, $13, NULL, $14,
         $15, $16, $17, 'SI_MARINE', $18, 2,
         $19, $20
       )
       ON CONFLICT DO NOTHING***REMOVED***,
      [
        rec.sensorId,
        rec.ph,
        rec.temperature,
        rec.salinity,
        rec.oxygen,
        rec.turbidity,
        rec.provenance.observedAt,
        rec.readingId,
        rec.payloadHash,
        rec.provenance.sourceProvider,
        rec.provenance.datasetId,
        rec.provenance.datasetVersion,
        rec.provenance.observedAt,
        retrievedAt,
        rec.provenance.lat,
        rec.provenance.lng,
        rec.provenance.depthM,
        rec.provenance.qualityFlags,
        rec.validation.mlReady,
        rec.validation.missingFeatures,
      ]
    );
    if (res.rowCount > 0) importedCount***REMOVED******REMOVED***;
    if (rec.validation.mlReady) mlReadyCount***REMOVED******REMOVED***;
  }

  const variables = ["temperature", "salinity", "oxygen", "ph", "turbidity", "depthM", "lat", "lng"];
  const missingVariables: string[] = [];

  await dbExecute(
    ***REMOVED***INSERT INTO dataset_imports
       (id, provider, dataset_id, dataset_version, source_url, license, attribution,
        retrieved_at, checksum_sha256, record_count, imported_count, rejected_count,
        ml_ready_count, variables_json, missing_vars_json, metadata_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)***REMOVED***,
    [
      importId,
      NOAA_NERRS_METADATA.provider,
      NOAA_NERRS_METADATA.datasetId,
      datasetVersion,
      sourceUrl,
      NOAA_NERRS_METADATA.license,
      NOAA_NERRS_METADATA.attribution,
      retrievedAt,
      checksumSha256,
      rows.length,
      importedCount,
      rejectedCount,
      mlReadyCount,
      variables,
      missingVariables,
      { note: "NOAA NERRS SWMP coastal/estuarine water-quality observations; QAQC flags preserved." },
    ]
  );

  return {
    importId,
    provider: NOAA_NERRS_METADATA.provider,
    datasetId: NOAA_NERRS_METADATA.datasetId,
    datasetVersion,
    sourceUrl,
    license: NOAA_NERRS_METADATA.license,
    attribution: NOAA_NERRS_METADATA.attribution,
    retrievedAt,
    checksumSha256,
    recordCount: rows.length,
    importedCount,
    rejectedCount,
    mlReadyCount,
    variables,
    missingVariables,
  };
}
