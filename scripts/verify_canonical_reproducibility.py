"""VFD-03 reproducibility gate: re-derive partitions and prove byte-identical output."""
import hashlib, json, os, subprocess, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CANON = os.path.join(ROOT, "data", "scientific", "canonical")
FILES = [
    "canonical_dev_train.csv", "canonical_dev_val.csv", "canonical_dev_test.csv",
    "canonical_eval_holdout.csv", "canonical_synthetic_labelled.csv",
]

def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for c in iter(lambda: f.read(65536), b""):
            h.update(c)
    return h.hexdigest()

def snapshot():
    return {f: sha(os.path.join(CANON, f)) for f in FILES}

before = snapshot()
before_manifest = json.load(open(os.path.join(CANON, "canonical_manifest.json")))

# Re-run the builder in a separate process (simulates a fresh checkout).
r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "build_canonical_eval_manifest.py")],
                   capture_output=True, text=True)
if r.returncode != 0:
    print(r.stdout); print(r.stderr, file=sys.stderr); sys.exit(1)

after = snapshot()
after_manifest = json.load(open(os.path.join(CANON, "canonical_manifest.json")))

ok = True
print("=== Partition reproducibility (byte-identical CSVs) ===")
for f in FILES:
    same = before[f] == after[f]
    ok &= same
    print(f"  {f:38s} {'IDENTICAL' if same else 'DIFFERS'}  {before[f][:16]}")

print("\n=== Manifest reproducibility (checksums unchanged) ===")
for name, meta in before_manifest["partitions"].items():
    a = meta["sha256"]; b = after_manifest["partitions"][name]["sha256"]
    same = a == b
    ok &= same
    print(f"  {name:14s} {'STABLE' if same else 'CHANGED'}  {a[:16]}")

print("\n=== Manifest matches its own CSVs ===")
for name, meta in after_manifest["partitions"].items():
    actual = sha(os.path.join(ROOT, meta["file"]))
    same = actual == meta["sha256"]
    ok &= same
    print(f"  {name:14s} rows={meta['rows']:5d} sha_match={same}")
syn = after_manifest["synthetic"]
same = sha(os.path.join(ROOT, syn["file"])) == syn["sha256"]
ok &= same
print(f"  {'synthetic':14s} rows={syn['rows']:5d} sha_match={same}")

print("\n=== Leakage ===")
print(" ", json.dumps(after_manifest["leakage"]["rowOverlap"]))
print(" ", json.dumps(after_manifest["leakage"]["stationOverlap"]))
print("  noLeakage:", after_manifest["leakage"]["noLeakage"])
ok &= after_manifest["leakage"]["noLeakage"] is True

print("\nRESULT:", "PASS" if ok else "FAIL")
sys.exit(0 if ok else 1)
