import { loadAndVerifyModelRegistry } from "../lib/mlRegistry";
import { mlWorker } from "../lib/mlWorker";
import { speciesWorker } from "../lib/speciesWorker";

describe("T06 Coastal Anomaly Domain Applicability, Registry & Species Uncertainty", () => {
  beforeAll(async () => {
    await Promise.all([mlWorker.ensureStarted(), speciesWorker.start()]);
  }, 45000);

  afterAll(() => {
    mlWorker.stop();
    speciesWorker.stop();
  });

  it("verifies both isolation-forest-coastal and isolation-forest-anomaly in model_registry.json", () => {
    const reg = loadAndVerifyModelRegistry();
    expect(reg.allVerified).toBe(true);
    const ids = reg.models.map((m) => m.modelId);
    expect(ids).toContain("isolation-forest-coastal");
    expect(ids).toContain("isolation-forest-anomaly");
    expect(ids).toContain("species-classifier-mobilenet");
    expect(ids).toContain("species-classifier-rf-fallback");
  });

  it("routes deep-ocean vs coastal inputs and returns MODEL_NOT_APPLICABLE for unsupported domains", async () => {
    const deep = await mlWorker.predict({ temperature: 3.1, ph: 8.05, salinity: 34.5, oxygen: 5.2, turbidity: 0.4 });
    expect(deep.status).toBe("success");
    expect(deep.applicability).toBe("APPLICABLE");
    expect(deep.domain).toBe("deep_ocean");
    expect(deep.modelId).toBe("isolation-forest-anomaly");
    expect(deep.isAnomaly).toBe(false);

    const coastal = await mlWorker.predict({ temperature: 25.2, ph: 8.0, salinity: 25.4, oxygen: 6.6, turbidity: 6.0 });
    expect(coastal.status).toBe("success");
    expect(coastal.applicability).toBe("APPLICABLE");
    expect(coastal.domain).toBe("coastal");
    expect(coastal.modelId).toBe("isolation-forest-coastal");
    expect(coastal.isAnomaly).toBe(false);

    const unsupported = await mlWorker.predict({ temperature: 42.0, ph: 8.0, salinity: 44.0, oxygen: 5.0, turbidity: 10.0 });
    expect(unsupported.status).toBe("not_applicable");
    expect(unsupported.applicability).toBe("MODEL_NOT_APPLICABLE");
    expect(unsupported.isAnomaly).toBe(false);
  });

  it("flags flat/uniform OOD image as UNSUPPORTED_INPUT in species classifier", async () => {
    // 1x1 black PNG stretched via valid 24x24 PNG base64
    const { execFileSync } = require("child_process");
    const pyBin = process.platform === "win32" ? "python" : "python3";
    const b64 = execFileSync(pyBin, [
      "-c",
      "import io,base64; from PIL import Image; b=io.BytesIO(); Image.new('RGB',(24,24),(0,0,0)).save(b,'PNG'); print(base64.b64encode(b.getvalue()).decode())",
    ], { encoding: "utf8" }).trim();

    const res = await speciesWorker.classify(b64);
    expect(res.status).toBe("success");
    expect(res.uncertaintyState).toBe("UNSUPPORTED_INPUT");
    expect(res.uncertain).toBe(true);
  }, 30000);
});
