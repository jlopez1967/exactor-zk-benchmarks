import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const WC = require('circom_runtime/js/witness_calculator.js');

const MAXLEN = 64, SUBLEN = 8;

function randInput(rng) {
  const inp = {};
  const sub = [];
  for (let j = 0; j < SUBLEN; j++) sub.push(1 + Math.floor(rng() * 255)); // nonzero bytes
  // plant the substring at a random position sometimes
  const arr = new Array(MAXLEN).fill(0).map(() => Math.floor(rng() * 256));
  if (rng() < 0.7) {
    const pos = Math.floor(rng() * (MAXLEN - SUBLEN + 1));
    for (let j = 0; j < SUBLEN; j++) arr[pos + j] = sub[j];
  }
  for (let i = 0; i < MAXLEN; i++) inp[`in[${i}]`] = arr[i];
  for (let j = 0; j < SUBLEN; j++) inp[`substring[${j}]`] = sub[j];
  return inp;
}

// simple deterministic rng
let seed = 12345;
function rng() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }

(async () => {
  const wasms = {};
  for (const name of ['count-orig', 'count-packed']) {
    const wasm = fs.readFileSync(path.join(__dirname, `${name}_js`, `${name}.wasm`));
    wasms[name] = await WC(wasm);
  }
  let mismatches = 0, tested = 0;
  for (let t = 0; t < 300; t++) {
    const inp = randInput(rng);
    const w1 = await wasms['count-orig'].calculateWitness(inp, true);
    const w2 = await wasms['count-packed'].calculateWitness(inp, true);
    const c1 = w1[1].toString(), c2 = w2[1].toString();
    tested++;
    if (c1 !== c2) { mismatches++; if (mismatches < 5) console.log('MISMATCH', c1, c2, JSON.stringify(inp).slice(0,200)); }
  }
  console.log(`tested=${tested} mismatches=${mismatches}`);
})();
