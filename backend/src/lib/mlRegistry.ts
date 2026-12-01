/**
 * S06-06 — Model Registry & Artifact Integrity Verification
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export interface ModelRegistryEntry {
  modelId: string;
  modelVersion: string;
  algorithm: string;
  artifactPath: string;
  artifactSha256: string;
  requiredFeatures: string[];
  deploymentStatus: string;
  limitations: string[];
  verifiedOnDisk?: boolean;
  actualSha256?: string | null;
}

function resolveRepoRoot(): string {
  const candidates = [
    path.resolve(process.cwd(), ".."),
    process.cwd(),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "ml", "model_registry.json"))) return c;
  }
  return path.resolve(process.cwd(), "..");
}

function sha256File(absPath: string): string {
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(absPath, "r");
  try {
    const buf = Buffer.allocUnsafe(65536);
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      h.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return h.digest("hex");
}

export function loadAndVerifyModelRegistry(): {
  registryVersion: string;
  allVerified: boolean;
  models: ModelRegistryEntry[];
} {
  const root = resolveRepoRoot();
  const regPath = path.join(root, "ml", "model_registry.json");
  const raw = JSON.parse(fs.readFileSync(regPath, "utf8"));
  let allVerified = true;

  const models: ModelRegistryEntry[] = (raw.models ?? []).map((m: ModelRegistryEntry) => {
    if (m.artifactSha256 === "in-memory-trained" || m.artifactPath.endsWith(".py")) {
      const exists = fs.existsSync(path.join(root, m.artifactPath));
      if (!exists) allVerified = false;
      return { ...m, verifiedOnDisk: exists, actualSha256: null };
    }
    const abs = path.join(root, m.artifactPath);
    if (!fs.existsSync(abs)) {
      allVerified = false;
      return { ...m, verifiedOnDisk: false, actualSha256: null };
    }
    const actualSha256 = sha256File(abs);
    const ok = actualSha256 === m.artifactSha256;
    if (!ok) allVerified = false;
    return { ...m, verifiedOnDisk: ok, actualSha256 };
  });

  return { registryVersion: raw.registryVersion ?? "1.0.0", allVerified, models };
}
