import fs from 'fs';
const WCmod = await import('circom_runtime/js/witness_calculator.js');
const WC = WCmod.default;
const MAXLEN = 1024, SUBLEN = 128;
let seed = 999;
function rng() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
function randInput() {
  const sub = new Array(SUBLEN).fill(0).map(() => 1 + Math.floor(rng() * 255));
  const arr = new Array(MAXLEN).fill(0).map(() => Math.floor(rng() * 256));
  const nplant = Math.floor(rng() * 3);
  for (let p = 0; p < nplant; p++) {
    const pos = Math.floor(rng() * (MAXLEN - SUBLEN + 1));
    for (let j = 0; j < SUBLEN; j++) arr[pos + j] = sub[j];
  }
  return { in: arr, substring: sub };
}
const wasms = {};
for (const name of ['count-orig-big', 'count-packed-big']) {
  const wasm = fs.readFileSync(`./${name}_js/${name}.wasm`);
  wasms[name] = await WC(wasm);
}
let mismatches = 0;
for (let t = 0; t < 30; t++) {
  const inp = randInput();
  const w1 = await wasms['count-orig-big'].calculateWitness(inp, true);
  const w2 = await wasms['count-packed-big'].calculateWitness(inp, true);
  if (w1[1].toString() !== w2[1].toString()) { mismatches++; console.log('MISMATCH', w1[1].toString(), w2[1].toString()); }
}
console.log(`big tested=30 mismatches=${mismatches}`);
