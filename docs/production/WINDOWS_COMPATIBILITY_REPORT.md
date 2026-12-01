# DeepSea Guardian — Windows Python & ML Compatibility Report (`FPC-014`)

- **Branch:** `fix/critical-stabilization`
- **Issue Status:** `FPC-014` remains **`OPEN`** (`DEFERRED_HARDWARE_OR_FIELD_VALIDATION`) — recommended for formal waiver/closure because Linux Docker is the supported production runtime.

## 1. Host Environment & Resolution Path
- `backend/src/lib/python.ts` resolves Python in order: `PYTHON_BIN` env var -> `.venv`/`venv` -> PATH candidates -> `"python"`, running `import numpy, sklearn, PIL, joblib` (`60000ms` timeout).
- Installed Windows interpreters observed on workstation: `Python 3.14.6` (`C:\Users\Lenovo\AppData\Local\Python\pythoncore-3.14-64\python.exe`) and `Python 3.12`.
- Windows App Control / OS security policies were **preserved and never bypassed**.

## 2. Observed Native Windows vs. Linux Docker ML Checks
| Check | Native Windows (`Python 3.14.6`) | Linux Docker (`deepsea-fpc-backend:v3`) |
|---|---|---|
| **Core ML Dependencies** | `np=2.5.1 sk=1.9.0 jb=1.5.3 pil=12.3.0 torch=2.14.0+cpu` | `torch-2.15.0+cpu`, `torchvision-0.29.2+cpu`, `sklearn 1.9.0` |
| **Anomaly Server (`ml/predict_server.py`)** | `WIN_PREDICT_STATUS: 0`, `isAnomaly: true`, `score: -0.8017`, `473.429 ms` | `DOCKER_V3_PREDICT: 0`, `isAnomaly: true`, `score: -0.8017`, `337.838 ms` |
| **Species Server (`ml/classify_species_server.py`)** | `WIN_SPECIES_STATUS: 0`, `kind=torch`, `23` classes (`loadMs: 15610`), `Turtle_Tortoise` (`0.9694`, `mobilenet_v3_small`, `fallback: false`) | `CONTAINER_ML_PRIMARY: torch 23` (`325.0 MB` RSS), `CONTAINER_MALFORMED: 400 400` |
| **Malformed Base64 Rejection** | Returned `{"status": "error", "message": "Only base64 data is allowed"}` | HTTP `400` (`APP_BAD_B64=400`, `APP_CORRUPT_IMG=400`) |

## 3. Conclusion
Native Windows ML inference works on permissive developer workstations, whereas locked-down Windows App Control / WDAC hosts can block unsigned native Python/C-extension binaries. Linux Docker (and Windows Docker Desktop via WSL2) is the official supported ML runtime (`SUPPORTED_PLATFORM_MATRIX.md`).
