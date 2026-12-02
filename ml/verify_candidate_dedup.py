"""VFD-10 artifact integrity check after deduplication.

Verifies, from disk:
  * the retained candidate loads and its checksum matches the audit record
  * the removed duplicate is genuinely gone and nothing references it
  * production model checksums still match model_registry.json
  * every registry artifact path resolves (no dangling model paths)
"""
import hashlib
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ML = os.path.join(ROOT, "ml")
DEDUP = os.path.join(ROOT, "data", "scientific", "canonical", "candidate_artifact_dedup.json")

fail = []


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for c in iter(lambda: f.read(65536), b""):
            h.update(c)
    return h.hexdigest()


rec = json.load(open(DEDUP, encoding="utf-8"))

# 1. Retained candidate
ret = os.path.join(ROOT, rec["retained"]["path"])
if not os.path.exists(ret):
    fail.append("retained candidate missing")
else:
    actual = sha(ret)
    ok = actual == rec["retained"]["sha256"]
    print(f"[{'ok' if ok else 'FAIL'}] retained candidate  sha={actual[:16]} matches_record={ok}")
    if not ok:
        fail.append("retained candidate checksum mismatch")
    try:
        import joblib
        art = joblib.load(ret)
        print(f"       loads OK, keys={sorted(art.keys())}, threshold={art.get('threshold')}")
    except Exception as exc:
        print(f"[FAIL] retained candidate did not load: {exc}")
        fail.append("retained candidate load failure")

# 2. Removed duplicate
dup = os.path.join(ROOT, rec["removed"]["path"])
gone = not os.path.exists(dup)
print(f"[{'ok' if gone else 'FAIL'}] duplicate removed   {rec['removed']['path']}")
if not gone:
    fail.append("duplicate still present")

# 3. Nothing active references the removed path
import subprocess
r = subprocess.run(["git", "grep", "-n", "fpc016_rc2_comparison_candidate.pkl", "--",
                    ":!data/scientific/canonical/candidate_artifact_dedup.json",
                    ":!data/scientific/fpc016_rc2/fpc016_rc2_model_comparison.json",
                    # This file contains the search string itself.
                    ":!ml/verify_candidate_dedup.py"],
                   cwd=ROOT, capture_output=True, text=True)
if r.returncode not in (0, 1):
    raise SystemExit(f'git grep failed: exit code {r.returncode}')

hits = [l for l in r.stdout.splitlines() if l.strip()]
print(f"[{'ok' if not hits else 'FAIL'}] no active refs to removed path ({len(hits)} hits)")
for h in hits:
    print("      ", h)
if hits:
    fail.append("dangling reference to removed duplicate")

# 4. Registry integrity
reg = json.load(open(os.path.join(ML, "model_registry.json"), encoding="utf-8"))
for m in reg["models"]:
    p = os.path.join(ROOT, m["artifactPath"])
    if m["artifactSha256"] == "in-memory-trained" or m["artifactPath"].endswith(".py"):
        ok = os.path.exists(p)
        print(f"[{'ok' if ok else 'FAIL'}] {m['modelId']:<32} present={ok} (in-memory/script)")
    else:
        if not os.path.exists(p):
            print(f"[FAIL] {m['modelId']:<32} DANGLING {m['artifactPath']}")
            fail.append(f"dangling {m['modelId']}")
            continue
        actual = sha(p)
        ok = actual == m["artifactSha256"]
        print(f"[{'ok' if ok else 'FAIL'}] {m['modelId']:<32} sha_match={ok}")
        if not ok:
            fail.append(f"checksum mismatch {m['modelId']}")

# 5. Production checksums unchanged
for path, expected in rec["productionModelChecksums"].items():
    if path.endswith(".pkl"):
        actual = sha(os.path.join(ROOT, path))
        ok = actual == expected
        print(f"[{'ok' if ok else 'FAIL'}] production unchanged {path} = {actual[:16]}")
        if not ok:
            fail.append(f"production model changed: {path}")

print()
print("RESULT:", "PASS" if not fail else f"FAIL ({fail})")
sys.exit(0 if not fail else 1)
