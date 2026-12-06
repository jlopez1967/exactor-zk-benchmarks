# Exactor ZK — Circuit Optimization Benchmarks

Mediciones reproducibles de reducción de constraints en circuitos Circom
de producción, con verificación de equivalencia por witness calculation.

## Resultados

| Proyecto | Circuito | Original | Optimizado | Reducción | Equivalencia |
|---|---|---|---|---|---|
| zk-email-verify | `CountSubstringOccurrences(1024,128)` | 526,335 | 35,787 | **−93.2%** | 330 casos, 0 mismatches |
| iden3/circuits | `InWithDynamicArraySize(64)` | ~898 | ~706 | −16.6% template | 520 casos |
| iden3/circuits | `Query(64)` | 3,802 | 3,610 | −5.1% | (incluido arriba) |
| iden3/circuits | `linkedMultiQuery3` | 116,498 | 115,922 | −0.5% | — |
| maci (non-qv) | `MessageValidatorNonQv` | 11,961 wires | 10,629 | −11.1% | 56 casos |
| maci (non-qv) | `MessageProcessorNonQv(10,2,20)` | 223,656 | 221,192 | −1.2% | — |
| davinci-circom (Vocdoni) | `BallotProof(16)` | 129,505 | — | crypto-bound (96% ElGamal) | — |

Ver `FINDINGS.md` para el análisis completo por proyecto y `REPORT.md`
para el resumen publicable.

## Publicaciones

- **zk-email-verify**: PR https://github.com/zkemail/zk-email-verify/pull/326
  (fork `jlopez1967/zk-email-verify`, rama `packed-substring-count`)
- **iden3/circuits**: PR https://github.com/iden3/circuits/pull/144
  (fork `jlopez1967/circuits`, rama `sized-lt-inarray`)
- **maci**: rama `sized-safe-comparators` en fork `jlopez1967/maci`
  (upstream archivado — PR imposible)

## Layout esperado

Los scripts asumen este layout de directorios (los clones NO se incluyen
en este repo por tamaño/licencia):

```
<workspace>/
  exactor-zk-benchmarks/   <- este repo
  zk-email-verify/         <- clone + rama packed-substring-count
  circuits/                <- clone iden3/circuits + rama sized-lt-inarray
  maci/                    <- clone maci + rama sized-safe-comparators
  davinci-circom/          <- clone vocdoni/davinci-circom
  maci-tools/node_modules/ <- yarn add circomlib@2.0.5 @zk-kit/circuits@0.4.0
  tools/node_modules/      <- circom_runtime (para equivalence tests)
```

## Reproducir

```bash
# Toolchain: circom 2.x en PATH, node para equivalence tests
bash bench/run_all_bench.sh
```

Equivalence harnesses (node, `circom_runtime` WitnessCalculator):
- `bench/equiv_test.js`, `equiv_big.js`, `equiv_repo_packed.js` — zk-email
- `bench/equiv_iden3.js` — iden3 `InWithDynamicArraySize`
- `bench/equiv_maci_mv.js` — MACI `MessageValidatorNonQv`

## Notas honestas

- zk-email: la reducción es sobre `CountSubstringOccurrences`, utility
  usada por circuits de "reveal" downstream — NO está en el path del
  email-verifier principal. Delta semántico: patrones con byte 0x00
  (wildcards en el original) son rechazados por la versión packed.
- iden3/MACI: wins modestos end-to-end porque el crypto domina
  (~85-96%). Los porcentajes grandes son a nivel de template.
- DAVINCI: resultado negativo documentado — 96.4% del circuito es
  ElGamal BabyJub; no hay margen en lógica booleana.
- Patrón transversal: la minimización ESOP bit-level no aporta sobre
  la lógica algebraica de circomlib; el valor está en reescritura
  algorítmica + certificado de equivalencia + determinismo.
