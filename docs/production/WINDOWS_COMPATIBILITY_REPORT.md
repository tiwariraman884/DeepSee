# DeepSea Guardian — Windows Python & ML Compatibility Report (***REMOVED***FPC-014***REMOVED***)

- **Branch:** ***REMOVED***fix/critical-stabilization***REMOVED***
- **Issue Status:** ***REMOVED***FPC-014***REMOVED*** remains *****REMOVED***OPEN***REMOVED***** (***REMOVED***DEFERRED_HARDWARE_OR_FIELD_VALIDATION***REMOVED***) — recommended for formal waiver/closure because Linux Docker is the supported production runtime.

## 1. Host Environment & Resolution Path
- ***REMOVED***backend/src/lib/python.ts***REMOVED*** resolves Python in order: ***REMOVED***PYTHON_BIN***REMOVED*** env var -> ***REMOVED***.venv***REMOVED***/***REMOVED***venv***REMOVED*** -> PATH candidates -> ***REMOVED***"python"***REMOVED***, running ***REMOVED***import numpy, sklearn, PIL, joblib***REMOVED*** (***REMOVED***60000ms***REMOVED*** timeout).
- Installed Windows interpreters observed on workstation: ***REMOVED***Python 3.14.6***REMOVED*** (***REMOVED***C:\Users\Lenovo\AppData\Local\Python\pythoncore-3.14-64\python.exe***REMOVED***) and ***REMOVED***Python 3.12***REMOVED***.
- Windows App Control / OS security policies were **preserved and never bypassed**.

## 2. Observed Native Windows vs. Linux Docker ML Checks
| Check | Native Windows (***REMOVED***Python 3.14.6***REMOVED***) | Linux Docker (***REMOVED***deepsea-fpc-backend:v3***REMOVED***) |
|---|---|---|
| **Core ML Dependencies** | ***REMOVED***np=2.5.1 sk=1.9.0 jb=1.5.3 pil=12.3.0 torch=2.14.0***REMOVED***cpu***REMOVED*** | ***REMOVED***torch-2.15.0***REMOVED***cpu***REMOVED***, ***REMOVED***torchvision-0.29.2***REMOVED***cpu***REMOVED***, ***REMOVED***sklearn 1.9.0***REMOVED*** |
| **Anomaly Server (***REMOVED***ml/predict_server.py***REMOVED***)** | ***REMOVED***WIN_PREDICT_STATUS: 0***REMOVED***, ***REMOVED***isAnomaly: true***REMOVED***, ***REMOVED***score: -0.8017***REMOVED***, ***REMOVED***473.429 ms***REMOVED*** | ***REMOVED***DOCKER_V3_PREDICT: 0***REMOVED***, ***REMOVED***isAnomaly: true***REMOVED***, ***REMOVED***score: -0.8017***REMOVED***, ***REMOVED***337.838 ms***REMOVED*** |
| **Species Server (***REMOVED***ml/classify_species_server.py***REMOVED***)** | ***REMOVED***WIN_SPECIES_STATUS: 0***REMOVED***, ***REMOVED***kind=torch***REMOVED***, ***REMOVED***23***REMOVED*** classes (***REMOVED***loadMs: 15610***REMOVED***), ***REMOVED***Turtle_Tortoise***REMOVED*** (***REMOVED***0.9694***REMOVED***, ***REMOVED***mobilenet_v3_small***REMOVED***, ***REMOVED***fallback: false***REMOVED***) | ***REMOVED***CONTAINER_ML_PRIMARY: torch 23***REMOVED*** (***REMOVED***325.0 MB***REMOVED*** RSS), ***REMOVED***CONTAINER_MALFORMED: 400 400***REMOVED*** |
| **Malformed Base64 Rejection** | Returned ***REMOVED***{"status": "error", "message": "Only base64 data is allowed"}***REMOVED*** | HTTP ***REMOVED***400***REMOVED*** (***REMOVED***APP_BAD_B64=400***REMOVED***, ***REMOVED***APP_CORRUPT_IMG=400***REMOVED***) |

## 3. Conclusion
Native Windows ML inference works on permissive developer workstations, whereas locked-down Windows App Control / WDAC hosts can block unsigned native Python/C-extension binaries. Linux Docker (and Windows Docker Desktop via WSL2) is the official supported ML runtime (***REMOVED***SUPPORTED_PLATFORM_MATRIX.md***REMOVED***).
