import fs from 'fs';
const WCmod = await import('circom_runtime/js/witness_calculator.js');
const WC = WCmod.default;
const MAXV = 64;
const orig = await WC(fs.readFileSync('./out-iden3-opt/inarray-orig-bench_js/inarray-orig-bench.wasm'));
const opt = await WC(fs.readFileSync('./out-iden3-opt/inarray-bench_js/inarray-bench.wasm'));
function mkInput(v, vals, target) {
  const value = new Array(MAXV).fill(0);
  for (let i = 0; i < v; i++) value[i] = vals[i];
  return { in: target, value, valueArraySize: v };
}
let mismatches = 0, tested = 0;
// exhaustive valueArraySize 0..64, random values, planted matches
let seed = 7;
const rng = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let v = 0; v <= MAXV; v++) {
  for (let t = 0; t < 8; t++) {
    const vals = new Array(MAXV).fill(0).map(() => Math.floor(rng() * 1e6));
    const target = rng() < 0.5 && v > 0 ? vals[Math.floor(rng() * v)] : Math.floor(rng() * 1e6);
    const inp = mkInput(v, vals, target);
    const w1 = await orig.calculateWitness(inp, true);
    const w2 = await opt.calculateWitness(inp, true);
    tested++;
    if (w1[1].toString() !== w2[1].toString()) { mismatches++; console.log('MISMATCH v=' + v, w1[1].toString(), w2[1].toString()); }
  }
}
console.log(`tested=${tested} mismatches=${mismatches}`);
