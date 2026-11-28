# DeepSea Guardian — Data Adapter Contract (S03-02)

Every ingestion/import path implements ***REMOVED***DataAdapter<TRaw>***REMOVED*** (***REMOVED***backend/src/lib/dataAdapters/types.ts***REMOVED***):

- **Source Identity:** Unique adapter ID (***REMOVED***demo_fixture***REMOVED***, ***REMOVED***deepsea_sim_v2***REMOVED***, ***REMOVED***argo_erddap***REMOVED***, ***REMOVED***physical_esp32_v2***REMOVED***) and ***REMOVED***sourceOrigin***REMOVED*** (***REMOVED***DEMO***REMOVED*** | ***REMOVED***SYNTHETIC***REMOVED*** | ***REMOVED***OBSERVED***REMOVED*** | ***REMOVED***MODELLED***REMOVED*** | ***REMOVED***PHYSICAL***REMOVED***).
- **Trust Levels:** ***REMOVED***UNTRUSTED_DEMO***REMOVED***, ***REMOVED***SYNTHETIC_TEST***REMOVED***, ***REMOVED***SCIENTIFIC_PUBLIC***REMOVED***, ***REMOVED***MODEL_DERIVED***REMOVED***, ***REMOVED***AUTHENTICATED_DEVICE***REMOVED***.
- **Actuator Isolation:** ***REMOVED***canTriggerPhysicalActuators: false***REMOVED*** across all software-first/simulation/replay adapters; simulation and historical replay cannot trigger physical hardware commands.
- **Contract Fields:** ***REMOVED***supportedVariables***REMOVED***, ***REMOVED***inputSchema***REMOVED***, ***REMOVED***outputSchema***REMOVED***, ***REMOVED***units***REMOVED***, ***REMOVED***timestampSemantics***REMOVED***, ***REMOVED***missingValueHandling***REMOVED***, ***REMOVED***qualityIndicators***REMOVED***, ***REMOVED***stableRecordIdentity***REMOVED***, ***REMOVED***errorBehavior***REMOVED***.
- **Registry API:** ***REMOVED***GET /api/datasets/adapters***REMOVED*** exposes all registered adapter descriptors.
