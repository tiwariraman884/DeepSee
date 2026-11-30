import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const repoRoot = path.resolve(__dirname, "..", "..", "..");
const scannerScript = path.join(repoRoot, "scripts", "secret-scan.js");

describe("Secret leak prevention scanner", () => {
  it("detects a synthetic secret in a temp git repo and redacts it from output", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-secscan-"));
    try {
      execFileSync("git", ["init"], { cwd: tmp, stdio: "pipe" });
      execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tmp, stdio: "pipe" });
      execFileSync("git", ["config", "user.name", "Test"], { cwd: tmp, stdio: "pipe" });

      // Construct synthetic secret at runtime so no real/synthetic token literal is committed
      const syntheticToken = ["sk", "ant", "synthetic99998888777766665555"].join("-");
      const docPath = path.join(tmp, "LEAK_TEST.md");
      fs.writeFileSync(docPath, ***REMOVED***API_KEY="${syntheticToken}"\n***REMOVED***, "utf8");
      execFileSync("git", ["add", "LEAK_TEST.md"], { cwd: tmp, stdio: "pipe" });

      let failed = false;
      let stderr = "";
      try {
        execFileSync(process.execPath, [scannerScript, "--staged", "--repo", tmp], {
          encoding: "utf8",
          stdio: "pipe",
        });
      } catch (err: any) {
        failed = true;
        stderr = String(err.stderr || "") ***REMOVED*** String(err.stdout || "");
      }

      expect(failed).toBe(true);
      expect(stderr).toContain("LEAK_TEST.md");
      expect(stderr).toContain("anthropic-key");
      expect(stderr).not.toContain(syntheticToken);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
