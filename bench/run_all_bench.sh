#!/usr/bin/env bash
# Reproduce all constraint counts reported in FINDINGS.md / REPORT.md.
# Requires: circom 2.x on PATH. Equivalence harnesses need node + circom_runtime.
set -u
cd "$(dirname "$0")"
OUT=/tmp/bench-r1cs
mkdir -p $OUT

echo "=== zk-email-verify ==="
cd ../../zk-email-verify
LZK=packages/circuits/node_modules
git checkout -q packed-substring-count 2>/dev/null || git checkout -q main
echo "-- CountSubstringOccurrencesPacked(1024,128) --"
(cd packages/circuits && circom tests/test-circuits/count-substring-occurrences-packed-test.circom --r1cs -l node_modules -o $OUT 2>&1 | grep -E "non-linear|linear")
echo "  (original CountSubstringOccurrences(1024,128) = 526,335 — see FINDINGS.md; recompiling takes ~15min)"
cd ../bench

echo "=== iden3/circuits (Query(64)) ==="
cd ../../circuits
git checkout -q sized-lt-inarray 2>/dev/null || git checkout -q master
echo "-- optimized (sized-lt-inarray) --"
circom ../bench/query-bench.circom --r1cs -o $OUT 2>&1 | grep -E "non-linear|linear"
git checkout -q master 2>/dev/null
echo "-- original (master) --"
circom ../bench/query-bench.circom --r1cs -o $OUT 2>&1 | grep -E "non-linear|linear"
git checkout -q sized-lt-inarray 2>/dev/null
cd ../bench

echo "=== maci (MessageProcessorNonQv(10,2,20)) ==="
cd ../../maci
L1=../../maci-tools/node_modules/circomlib/circuits
L2=../../maci-tools/node_modules/@zk-kit/circuits/circom
git checkout -q sized-safe-comparators 2>/dev/null || git checkout -q main
echo "-- optimized --"
circom ../bench/maci-mp.circom --r1cs -l $L1 -l $L2 -o $OUT 2>&1 | grep -E "non-linear|linear"
git checkout -q main 2>/dev/null
echo "-- original (main) --"
circom ../bench/maci-mp.circom --r1cs -l $L1 -l $L2 -o $OUT 2>&1 | grep -E "non-linear|linear"
git checkout -q sized-safe-comparators 2>/dev/null
cd ../bench

echo "Done. Equivalence harnesses: equiv_test.js, equiv_big.js, equiv_repo_packed.js, equiv_iden3.js, equiv_maci_mv.js"
