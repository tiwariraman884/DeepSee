/**
 * Database isolation guard regression tests (TASK 1 ***REMOVED*** TASK 2).
 *
 * These tests run jest.setup.ts in a child process with controlled env vars so
 * we can observe throw/pass behaviour without affecting the parent Jest DB.
 */
import { execFileSync, execSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const backendDir = path.resolve(__dirname, "..", "..");
const repoRoot   = path.resolve(backendDir, "..");
const realDataDir = path.resolve(repoRoot, ".data");
const tsxCli     = require.resolve("tsx/cli", { paths: [backendDir] });

/** Run jest.setup.ts with the given env; returns stdout or throws on non-zero exit. */
function runSetupWithEnv(extraEnv: Record<string, string | undefined>) {
  return execFileSync(
    process.execPath,
    [tsxCli, "-e", "import './jest.setup.ts'"],
    {
      cwd: backendDir,
      env: { ...process.env, ...extraEnv },
      encoding: "utf8",
      stdio: "pipe",
    }
  );
}

// ── Helper to get the original DB row count (must not change after tests) ───
function realDbUserCount(): number {
  try {
    // Use the maintenance script in report-only mode so we don't open DB in-process
    const out = execFileSync(
      process.execPath,
      [path.join(repoRoot, "scripts", "db-maintenance.js"), "--report"],
      { encoding: "utf8", stdio: "pipe" }
    );
    // Just check the script can open and report successfully (exit 0)
    return out.includes("file") ? -1 : -2; // sentinel: script ran OK
  } catch {
    return -99; // DB not found or error – that's fine for tests
  }
}

describe("jest.setup.ts fail-closed DB isolation guard", () => {
  // 1. Default dev DB is rejected
  it("refuses to run when DEEPSEA_DATA_DIR points to <repo>/.data", () => {
    expect(() =>
      runSetupWithEnv({ DEEPSEA_DATA_DIR: realDataDir, ALLOW_TEST_ON_REAL_DB: "" })
    ).toThrow(/FAIL-CLOSED|Refusing to run tests against the real database/);
  });

  // 2. Explicit production DB file path inside .data is rejected
  it("refuses when DEEPSEA_DATA_DIR points to a subdirectory of .data", () => {
    const sub = path.join(realDataDir, "subdir");
    expect(() =>
      runSetupWithEnv({ DEEPSEA_DATA_DIR: sub, ALLOW_TEST_ON_REAL_DB: "" })
    ).toThrow(/FAIL-CLOSED|Refusing/);
  });

  // 3. Relative path that resolves to .data is rejected
  it("refuses relative path alias that resolves to .data", () => {
    // process.cwd() inside the child is backendDir, so "../.data" resolves to realDataDir
    expect(() =>
      runSetupWithEnv({ DEEPSEA_DATA_DIR: "../.data", ALLOW_TEST_ON_REAL_DB: "" })
    ).toThrow(/FAIL-CLOSED|Refusing/);
  });

  // 4. Empty DEEPSEA_DATA_DIR is rejected
  it("refuses empty DEEPSEA_DATA_DIR", () => {
    expect(() =>
      runSetupWithEnv({ DEEPSEA_DATA_DIR: "   " })
    ).toThrow(/DEEPSEA_DATA_DIR is set but empty/);
  });

  // 5. A fresh temp dir is accepted
  it("allows running when DEEPSEA_DATA_DIR points to an isolated temp dir", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-iso-test-"));
    try {
      expect(() =>
        runSetupWithEnv({ DEEPSEA_DATA_DIR: tmpDir, ALLOW_TEST_ON_REAL_DB: "" })
      ).not.toThrow();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // 6. When DEEPSEA_DATA_DIR is absent a temp dir is auto-assigned (no throw)
  it("auto-assigns a temp dir when DEEPSEA_DATA_DIR is absent", () => {
    const env: Record<string, string | undefined> = { ...process.env };
    delete env.DEEPSEA_DATA_DIR;
    expect(() =>
      execFileSync(
        process.execPath,
        [tsxCli, "-e", "import './jest.setup.ts'"],
        { cwd: backendDir, env, encoding: "utf8", stdio: "pipe" }
      )
    ).not.toThrow();
  });

  // 7. Test cleanup cannot delete the development database
  it("original .data DB is not modified during test execution", () => {
    const dbFile = path.join(realDataDir, "deepsea.db");
    if (!fs.existsSync(dbFile)) {
      // No real DB present in this environment – skip gracefully
      return;
    }
    const statBefore = fs.statSync(dbFile);
    // Run the setup twice with isolated dirs – should not touch the real DB
    for (let i = 0; i < 2; i***REMOVED******REMOVED***) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-iso-cleanup-"));
      try {
        runSetupWithEnv({ DEEPSEA_DATA_DIR: tmpDir });
      } catch { /* ignore setup errors in this test */ } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }
    const statAfter = fs.statSync(dbFile);
    // mtime and size must be unchanged
    expect(statAfter.mtimeMs).toBe(statBefore.mtimeMs);
    expect(statAfter.size).toBe(statBefore.size);
  });

  // 8. Parallel isolation: two separate temp dirs don't share state
  it("parallel temp dirs are independent (no shared SQLite file)", () => {
    const dir1 = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-par1-"));
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "deepsea-par2-"));
    try {
      runSetupWithEnv({ DEEPSEA_DATA_DIR: dir1 });
      runSetupWithEnv({ DEEPSEA_DATA_DIR: dir2 });
      // Each should have created their own deepsea.db
      expect(fs.existsSync(path.join(dir1, "deepsea.db"))).toBe(true);
      expect(fs.existsSync(path.join(dir2, "deepsea.db"))).toBe(true);
      // The two files are different inodes (completely separate)
      const ino1 = fs.statSync(path.join(dir1, "deepsea.db")).ino;
      const ino2 = fs.statSync(path.join(dir2, "deepsea.db")).ino;
      expect(ino1).not.toBe(ino2);
    } finally {
      fs.rmSync(dir1, { recursive: true, force: true });
      fs.rmSync(dir2, { recursive: true, force: true });
    }
  });
});
