# Services — Exactor ZK

Deterministic exact boolean minimization engine + formal verification for
Circom circuits and embedded/logic design flows.

## Circuit Audit (fixed scope)

A complete audit of a Circom codebase or a target circuit:

- **Determinism verification** — the same input always produces the same
  circuit/witness; no HashMap-order or solver-dependent drift.
- **Equivalence certification** — proof that an optimized circuit produces
  identical outputs to the original, on an exhaustive or sampled input
  space (randomized witness-campaign harness included).
- **Constraint report** — per-component constraint accounting: where the
  constraints actually are, what's crypto-bound vs. logic-bound, and
  what's realistically compressible.

**Deliverables:** written report, reproducible benchmark harness,
patched circuits where applicable, equivalence test suite.

## Constraint Optimization Engagement

For teams with a proving-time pain (browser/mobile proving, mobile
wallets, large circuits): we identify the compressible blocks, rewrite
them, and ship the equivalence certificate with the patch.

Real results on public repos:

- zk-email-verify `CountSubstringOccurrencesPacked`: **−93.2% constraints**
  (526,335 → 35,787 on 1024×128), equivalence verified — [PR #326](https://github.com/zkemail/zk-email-verify/pull/326)
- iden3/circuits sized comparator: **−16.6%** on the template — [PR #144](https://github.com/iden3/circuits/pull/144)

Full data + reproduction harness:
https://github.com/jlopez1967/exactor-zk-benchmarks

## Engagement models

- **Audit (fixed price)** — scoped per circuit/codebase; report +
  certificates delivered.
- **Optimization retainer** — ongoing circuit-size/proving-time work
  against a target metric.
- **On-prem / air-gapped** — the minimization engine runs locally; no
  circuit data leaves your infrastructure.

Contact: open an issue or reach out via the profile on
https://github.com/jlopez1967 — benchmarks and harnesses are public,
so the claims are independently verifiable.
