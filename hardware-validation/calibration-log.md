# Calibration Log — ESP32 ***REMOVED***esp32_001***REMOVED*** (firmware 0.2.x)

> Real entries only. Each entry must reference a validation session.
> **Current status: NO PHYSICAL CALIBRATION PERFORMED** — the table below
> holds the procedure; rows are added only after observed sessions.

## pH (EZO-pH ***REMOVED*** probe)

| Date | Session | Points (7 / 4 / 10) | Temp °C | Result | Operator | Notes |
|---|---|---|---|---|---|---|
| — | — | NOT PERFORMED | — | — | — | — |

Procedure: ***REMOVED***CAL PH MID 7***REMOVED*** → ***REMOVED***CAL PH LOW 4***REMOVED*** → ***REMOVED***CAL PH HIGH 10***REMOVED*** over serial
(1/2/3-point per Atlas workflow). Verify with ***REMOVED***Cal,?***REMOVED*** (expect ***REMOVED***?CAL,3***REMOVED***).

## Dissolved oxygen (EZO-DO ***REMOVED*** galvanic probe)

| Date | Session | Mode (air / zero) | Temp °C | Salinity in | Pressure source | Result | Operator |
|---|---|---|---|---|---|---|---|
| — | — | NOT PERFORMED | — | — | not_measured | — | — |

Procedure: ***REMOVED***CAL DO***REMOVED*** (air, dripping-wet membrane) and/or ***REMOVED***CAL DO ZERO***REMOVED***
(zero-O₂ solution). Pressure stays ***REMOVED***not_measured***REMOVED*** unless a configured
default is explicitly set.

## Salinity / EC (EZO-EC ***REMOVED*** probe, K = ___)

| Date | Session | Points (dry / low / high) | Reference µS | Temp °C | Result | Operator |
|---|---|---|---|---|---|---|
| — | — | NOT PERFORMED | — | — | — | — |

Probe K value on hand: ___ (K0.1 → 84/1413 µS · K1.0 → 12880/80000 µS · K10 → 12880/150000 µS).
Payload must always be SALINITY (PSU), never raw EC.

## Turbidity (SEN0189 ***REMOVED*** divider, NVS trim)

| Date | Session | Slope | Offset | Reference conditions | Result | Operator |
|---|---|---|---|---|---|---|
| — | — | NOT PERFORMED (factory curve) | — | — | — | — |

Procedure: ***REMOVED***TURB CAL <slope> <offset>***REMOVED*** against known NTU standards.
Untrimmed = ***REMOVED***CALIBRATION_REQUIRED***REMOVED*** in diagnostics (honest by design).

## Temperature (DS18B20)

Factory-set (Maxim ±0.5 °C per datasheet — the limit of what the setup can
claim without a reference comparison). Field verification against a reference
thermometer is recorded in session sheets, not here.
