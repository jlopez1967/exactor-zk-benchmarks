import fs from 'fs';
const WCmod = await import('circom_runtime/js/witness_calculator.js');
const WC = WCmod.default;
const orig = await WC(fs.readFileSync('./out-maci-mv/mv-orig-main_js/mv-orig-main.wasm'));
const opt = await WC(fs.readFileSync('./out-maci-mv/mv-new-main_js/mv-new-main.wasm'));
let seed = 13;
const rng = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const ri = (n) => Math.floor(rng() * n);
function mkInput() {
  // valid-ish ranges: stateTreeDepth=10 -> totalSignups<=1024, index<1024;
  // voteOptionTreeDepth=20 -> voteOptions<=5^20, index bounded
  const totalSignups = ri(1025);
  const stateTreeIndex = rng() < 0.7 ? ri(1100) : ri(5000); // mostly in-range, some edge
  const voteOptions = ri(1000000);
  const voteOptionIndex = rng() < 0.7 ? ri(1100000) : ri(5000000);
  return {
    stateTreeIndex, totalSignups, voteOptionIndex, voteOptions,
    originalNonce: ri(1000), commandNonce: ri(1000),
    command: [ri(100), ri(100), ri(100), ri(100)],
    publicKey: [ri(1000), ri(1000)],
    signaturePoint: [ri(1000), ri(1000)],
    signatureScalar: ri(1000),
    currentVoiceCreditBalance: ri(10000),
    currentVotesForOption: ri(10000),
    voteWeight: ri(50000),
  };
}
let mismatches = 0, tested = 0, errs = 0;
for (let t = 0; t < 60; t++) {
  const inp = mkInput();
  let w1, w2;
  try { w1 = await orig.calculateWitness(inp, true); } catch(e) { errs++; continue; }
  try { w2 = await opt.calculateWitness(inp, true); } catch(e) { console.log('OPT-ERR', e.message.slice(0,120)); errs++; continue; }
  tested++;
  const o1 = [w1[1],w1[2],w1[3]].join(',');
  const o2 = [w2[1],w2[2],w2[3]].join(',');
  if (o1 !== o2) { mismatches++; console.log('MISMATCH', JSON.stringify(inp.stateTreeIndex), JSON.stringify(inp.voteOptionIndex), o1, o2); }
}
console.log(`tested=${tested} mismatches=${mismatches} errs=${errs}`);
