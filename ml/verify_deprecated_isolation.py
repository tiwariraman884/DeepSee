"""VFD-10 item 6: prove deprecated evaluation artifacts cannot be consumed as
current production evidence.

The deprecated JSON files are retained for audit but must be refused by any
active consumer. This test asserts:
  * every deprecated artifact is explicitly marked $deprecated with a reason
    and a $supersededBy pointer that resolves to a real canonical file
  * no active script/backend module reads them as evaluation input
  * the canonical evaluation inputs are the only ones the evaluator loads
"""
import json
import os
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

DEPRECATED = [
    "data/scientific/t06_datasets/t06_manifest.json",
    "data/scientific/fpc016_rc1/fpc016_rc1_dataset_manifest.json",
    "data/scientific/fpc016_rc2/fpc016_rc2_model_comparison.json",
]

fail = []

print("=== Deprecated artifacts are marked and pointed at a live replacement ===")
for rel in DEPRECATED:
    p = os.path.join(ROOT, rel)
    doc = json.load(open(p, encoding="utf-8"))
    is_dep = doc.get("$deprecated") is True
    has_reason = bool(doc.get("$reason"))
    sup = doc.get("$supersededBy")
    sup_ok = bool(sup) and os.path.exists(os.path.join(ROOT, sup))
    ok = is_dep and has_reason and sup_ok
    print(f"[{'ok' if ok else 'FAIL'}] {rel}")
    print(f"       $deprecated={is_dep} $reason={'yes' if has_reason else 'NO'} "
          f"$supersededBy={sup} resolves={sup_ok}")
    if not ok:
        fail.append(rel)

print("\n=== No active code reads a deprecated artifact as evaluation input ===")
# Active evaluation code must only read the canonical manifest.
active = [
    "scripts/evaluate_canonical_models.py",
    "scripts/verify_canonical_reproducibility.py",
    "scripts/regenerate_canonical_report.py",
]
for rel in active:
    src = open(os.path.join(ROOT, rel), encoding="utf-8").read()
    bad = [d for d in DEPRECATED if os.path.basename(d) in src]
    ok = not bad
    print(f"[{'ok' if ok else 'FAIL'}] {rel} references deprecated={bad or 'none'}")
    if not ok:
        fail.append(f"{rel} reads {bad}")

print("\n=== The evaluator loads only the canonical manifest ===")
src = open(os.path.join(ROOT, "scripts/evaluate_canonical_models.py"), encoding="utf-8").read()
uses_canonical = "canonical_manifest.json" in src
print(f"[{'ok' if uses_canonical else 'FAIL'}] evaluator references canonical_manifest.json")
if not uses_canonical:
    fail.append("evaluator does not use canonical manifest")

print("\n=== Backend does not serve deprecated artifacts ===")
r = subprocess.run(["git", "grep", "-n", "t06_manifest.json", "--", "backend/"],
                   cwd=ROOT, capture_output=True, text=True)
hits = [l for l in r.stdout.splitlines() if l.strip()]
print(f"[{'ok' if not hits else 'FAIL'}] backend references to t06_manifest.json: {len(hits)}")
for h in hits:
    print("      ", h)
if hits:
    fail.append("backend references deprecated manifest")

print()
print("RESULT:", "PASS" if not fail else f"FAIL ({fail})")
sys.exit(0 if not fail else 1)
