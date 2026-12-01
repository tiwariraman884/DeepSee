# DeepSea Guardian — Data Adapter Contract (S03-02)

Every ingestion/import path implements `DataAdapter<TRaw>` (`backend/src/lib/dataAdapters/types.ts`):

- **Source Identity:** Unique adapter ID (`demo_fixture`, `deepsea_sim_v2`, `argo_erddap`, `physical_esp32_v2`) and `sourceOrigin` (`DEMO` | `SYNTHETIC` | `OBSERVED` | `MODELLED` | `PHYSICAL`).
- **Trust Levels:** `UNTRUSTED_DEMO`, `SYNTHETIC_TEST`, `SCIENTIFIC_PUBLIC`, `MODEL_DERIVED`, `AUTHENTICATED_DEVICE`.
- **Actuator Isolation:** `canTriggerPhysicalActuators: false` across all software-first/simulation/replay adapters; simulation and historical replay cannot trigger physical hardware commands.
- **Contract Fields:** `supportedVariables`, `inputSchema`, `outputSchema`, `units`, `timestampSemantics`, `missingValueHandling`, `qualityIndicators`, `stableRecordIdentity`, `errorBehavior`.
- **Registry API:** `GET /api/datasets/adapters` exposes all registered adapter descriptors.
