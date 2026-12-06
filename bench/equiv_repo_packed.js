import fs from 'fs';
const WCmod = await import('circom_runtime/js/witness_calculator.js');
const WC = WCmod.default;
const MAXLEN = 1024, SUBLEN = 128;
let seed = 4242;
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
const orig = await WC(fs.readFileSync('./count-orig-big_js/count-orig-big.wasm'));
const packed = await WC(fs.readFileSync('C:/Users/jlope/AppData/Local/Temp/circout/count-substring-occurrences-packed-test_js/count-substring-occurrences-packed-test.wasm'));
let mismatches = 0;
for (let t = 0; t < 30; t++) {
  const inp = randInput();
  const w1 = await orig.calculateWitness(inp, true);
  const w2 = await packed.calculateWitness(inp, true);
  if (w1[1].toString() !== w2[1].toString()) { mismatches++; console.log('MISMATCH', w1[1].toString(), w2[1].toString()); }
}
console.log(`repo-packed tested=30 mismatches=${mismatches}`);
