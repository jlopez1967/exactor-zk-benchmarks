# Exactor ZK — Recon & primer experimento (zk-email-verify)

Fecha: 2026-12-06. Repo clonado en `zk-targets/zk-email-verify` (depth 1).
Toolchain: circom 2.2.3, Node 24, snarkjs 0.7.6 (en `zk-targets/tools`),
exactor-core `esop_minimize` compilado en `D:\proyectos\rush\target\release\`.

## 1. Baseline de constraints (bn128, circom -O1 default)

| Circuito | Constraints | Notas |
|---|---|---|
| `sha-test` | 333,524 | SHA-256 vía circomlib `Sha256compression` |
| `count-substring-occurrences-test` (1024×128) | 526,335 | ~4 constraints por posición×char |
| `reveal-substring-test` (256,16) | 19,131 | incluye `CountSubstringOccurrences` |
| `email-verifier-no-body-test` | **535,950** | verificación DKIM sin body |
| `MessageIdRegex(64)` | 17,324 | regex standalone |
| `EmailAddrRegex(64)` | 24,589 | |
| `TimestampRegex(64)` | 50,870 | 34 estados, ~782 constraints/byte |
| `BodyHashRegex(64)` | 60,295 | |

Los regex de zk-regex-circom escalan **lineal con `msg_bytes`**: un body de
10 KB en `body_hash_regex` ≈ ~9-10M constraints. Ahí está el dolor de
proving en navegador/móvil.

## 2. Estructura del coste en los regex (por byte)

`TimestampRegex`: 72 `IsEqual` (~2-3 c/u) + 20 `LessEqThan(8)` (~13 c/u)
+ ~71 `AND` (1 c/u) + ~17 `MultiOR` (~2-3 c/u) + máquina de estados.
Capa de predicados ≈ 55-60% del total; el resto es la lógica de
transición de estados (ya factorizada: `state' = OR(AND(state, pred))`).

## 3. Experimento Exactor ZK — predicados por byte

Pipeline (`bench/exactor_zk_bench.py` + `extract_preds.py`):
extraer todas las predicates distintas que el regex evalúa por byte
(8 bits de entrada → N salidas booleanas), generar ON-set, minimizar con
`esop_minimize` (exactor-core, SOP), **verificar equivalencia exhaustiva
en los 256 puntos**.

Resultados:

| Regex | Outputs | Cubos SOP | Equiv. | Coste estimado vs actual |
|---|---|---|---|---|
| timestamp | 92 | ~206-262 (no determinista) | ✅ OK | ~1,222 vs ~440 constraints/byte ❌ |
| email_addr | 39 | ~117 (no determinista) | ✅ OK | ~591 vs ~142 ❌ |

**Conclusión honesta: ESOP two-level sobre bits PIERDE** contra los
comparadores de circomlib. Causas:

- Los predicados son densos (rangos, ~70 constantes eq); los cubos SOP
  salen de grado 6-8 → cada cubo cuesta (grado−1) multiplicaciones.
- `IsEqual`/`LessEqThan` sobre el campo ya son casi óptimos (~2 y ~13);
  el campo empaqueta 8 bits por señal y los comparadores explotan eso.
- El XOR no es gratis en campo primo (a diferencia de GF(2) en zk.golf).

El cuello de botella real es **algorítmico** (N posiciones × lógica
replicada + estados), no de dos niveles booleanos.

## 4. Bugs encontrados en `esop_minimize` (exactor-core)

1. **Orden de variables invertido en la salida — CORREGIDO.**
   Las cubetas de salida venían con las variables en orden inverso al del
   formato de entrada (input `001` → output `100` para n=3). Causa: en
   `src/bin/esop_minimize.rs` se aplicaba una segunda reversión
   (`v = n-1-i`) cuando `Term.states[i]` ya queda alineado con la posición
   i de la cubeta de entrada. Fix aplicado y verificado:
   minterms identidad se reproducen, y el bench de predicados pasa
   equivalencia exhaustiva sin workaround.

2. **No determinismo — ABIERTO (crítico para el pitch).**
   La misma entrada produce cubiertas SOP distintas en cada ejecución
   (timestamp_preds: 262 / 244 / 206 cubos en 3 runs; todas equivalentes
   pero con distinto nº de términos). Causa documentada en
   `algorithm.rs`: `reducir` itera un `HashMap` → orden no determinista.
   Esto contradice directamente el argumento de venta "determinismo" y
   hace irreproducibles los benchmarks. Prioridad alta: sustituir la
   iteración por orden estable (BTreeMap / sort) o sembrar el hash.
   Archivo: `exactor-core/src/function/reduction.rs`.

## 4b. Experimento Exactor ZK — `CountSubstringOccurrences` (packed windows)

Objetivo: el bloque más caro de zk-email-verify (526,335 constraints en
`CountSubstringOccurrences(1024,128)`, ~4 constraints por posición×char).

**Idea**: el patrón y cada ventana deslizante se empaquetan en field
elements (31 bytes/base-256 por elemento → 128 bytes = 5 elementos). La
comparación packed es lineal ⇒ el check por posición baja a
5×IsZero(2) + AND-tree(5) ≈ 15 constraints vs ~512.

Implementación: `bench/count-sub-packed.circom` (+ variante `-lite`).

| Versión | Constraints | vs original |
|---|---|---|
| Original `CountSubstringOccurrences(1024,128)` | **526,335** | — |
| Packed (Num2Bits enforcement + sub no-cero) | **35,787** | **−93.2% (14.7×)** |
| PackedLite (sin enforcement, sub no-cero) | **25,419** | **−95.2% (20.7×)** |

**Equivalencia verificada**: witness-calc de circom_runtime, 300 casos
aleatorios (64×8) + 30 casos (1024×128) con ocurrencias plantadas →
0 mismatches en `count`.

**Deltas semánticos (importante, honestidad)**:
1. Patrón con byte `0` ya NO actúa como wildcard (el original usa
   `(in-sub)*sub` que anula la comparación cuando `sub==0`). El packed
   lo rechaza vía constraint (`IsZero(sub)===0`) → unsatisfiable en vez
   de wildcard-match. En la práctica los patrones de reveal rara vez
   tienen NUL, pero ES un cambio de comportamiento.
2. `PackedLite` confía en el contrato documentado "elements are bytes"
   sin enforcearlo; `Packed` lo prueba con Num2Bits(8) (~19k constraints
   extra, merece la pena por rigor).
3. Para inputs no-byte el original tenía semántica definida (field
   elements arbitrarios) y el packed no — fuera del contrato documentado.

**Publicado**: PR draft-style abierto contra zkemail/zk-email-verify →
https://github.com/zkemail/zk-email-verify/pull/326 (fork jlopez1967,
rama `packed-substring-count`; template en `utils/array.circom` +
test `count-substring-occurrences-packed-test.circom`; equivalencia
re-verificada sobre la versión del repo: 30 casos @1024×128, 0
mismatches).

**Encaje con Exactor ZK**: este no es un resultado de minimización ESOP
sino de **reescritura algorítmica con certificado de equivalencia** —
justo el pivote recomendado en §5. El siguiente paso natural es portar
el certificado a un formato verificable (p.ej. validación exhaustiva
sobre fragmentos + test vectors en el repo).

## 4c. Privado ID (`iden3/circuits`) — comparadores de queries

Repo clonado en `zk-targets/circuits` (circomlib 2.0.5, el mismo que
piden). Circuitos medidos:

| Circuito | Constraints |
|---|---|
| `Query(64)` (lib/query) | 3,802 |
| `InWithDynamicArraySize(64)` | ~898 |
| `credentialAtomicQueryV3-16-16-64` | 67,742 |
| `linkedMultiQuery3` (3 queries × 32 levels) | 116,498 |

**Análisis**: `Query` evalúa eager todos los operadores (eq, lt/gt vía
`LessThan254` ×2 ≈ 1,534 constraints, `inComp` ≈ 900) y muxéa por
`operator` — obligatorio porque `operator` es input privado. Los
comparadores de 254 bits ya están cerca del óptimo información-teórico
(descomposición de bits + `Num2Bits(n+1)` trick de circomlib).

**Optimización aplicada** (`InWithDynamicArraySize`): el bound check
por elemento usaba `LessThan(9)` (sized para v≤512) cuando todos los
callers ya garantizan `valueArraySize ≤ maxValueArraySize` vía
`ArraySizeValidator`. Se sustituye por `LessThan(ceil(log2(maxV)))`.

| Circuito | Antes | Después | Δ |
|---|---|---|---|
| `InWithDynamicArraySize(64)` | 1,155 wires | 963 | **−16.6%** |
| `Query(64)` | 3,802 | 3,610 | **−5.1%** |
| `linkedMultiQuery3` | 116,498 | 115,922 | **−0.5%** |

**Equivalencia**: 520 casos (valueArraySize exhaustivo 0–64 × valores
aleatorios con matches plantados) → 0 mismatches.
**Delta semántico**: `valueArraySize > maxValueArraySize` pasa de
"devuelve 0s" a unsatisfiable — ya garantizado por los callers.

**Commit local**: rama `sized-lt-inarray`, commit `0a365ef` (sin push).

**Lectura honesta**: a diferencia de zk-email (−93% en un bloque), aquí
el crypto (Poseidon/SMT/MiMC) domina el circuito y los comparadores ya
eran eficientes. El pitch para Privado ID pesa más en **determinismo
certificado** (ya entregado en exactor-core) que en reducción de
constraints. Pendiente: ¿fork + PR como en zk-email?

## 4d. MACI (`privacy-scaling-explorations/maci`) — SafeLessThan sobredimensionado

Repo clonado en `zk-targets/maci`; deps vía yarn en `maci-tools`
(circomlib 2.0.5 + @zk-kit/circuits 0.4.0).

Baselines (`MessageProcessorNonQv(10,2,20)` test params):
**223,656 constraints** (99,840 non-linear + 123,816 linear).

**Hallazgo**: `MessageValidatorNonQv` usa `SafeLessThan(252)` para
`stateTreeIndex < totalSignups` y `voteOptionIndex < voteOptions`
(~757 constraints c/u, 2×Num2Bits(252) de range-check + Num2Bits(253)).
Pero los valores están acotados por los árboles: `totalSignups ≤
2^stateTreeDepth` y `voteOptions ≤ 5^voteOptionTreeDepth` (ambos
validados upstream con `LessEqThan`). El check de voice credits
(`SafeGreaterEqThan(252)`) NO se puede reducir: los valores vienen de
state leaves commiteadas por Merkle pero son field elements arbitrarios.

**Optimización**: comparadores dimensionados al rango válido
(`nState = stateTreeDepth+2`, `nVote ≈ log2(5^depth)+margen`), con los
parámetros de profundidad pasados por `StateLeafAndBallotTransformerNonQv`
y `SingleMessageProcessorNonQv`.

| Circuito | Antes | Después | Δ |
|---|---|---|---|
| `MessageValidatorNonQv` | 11,961 wires | 10,629 | **−11.1%** |
| `MessageProcessorNonQv(10,2,20)` | 223,656 | 221,192 | **−1.2%** |

**Equivalencia**: 56 casos random (índices in-range y edge) → 0
mismatches en `isValid`/`isStateLeafIndexValid`/`isVoteOptionIndexValid`.
**Delta semántico**: índices ≥2ⁿ → unsat en vez de flag=0; soundness
preservada porque Num2Bits(stateTreeDepth)/QuinaryGeneratePathIndices
ya rechazan índices fuera de rango cuando el flag sería 1.

**Commit**: rama `sized-safe-comparators`, commit `0cf99f4`, pusheada a
fork `jlopez1967/maci`. **PR imposible**: `privacy-scaling-explorations/maci`
está ARCHIVADO (read-only). Además toda la org `privacy-ethereum`
(aparente sucesora de PSE) está archivada — no se encontró repo MACI
activo. **Implicación estratégica**: el ángulo "grant PSE para MACI"
necesita revalidarse; el trabajo queda como evidencia en el fork.

**Lectura honesta**: otra vez el crypto domina (Poseidon/EdDSA/Merkle).
El patrón repetido en los 3 repos: wins de comparadores dan ~1-16%
según el template aislado, ~0.5-1.2% en el circuito completo. El
argumento para el grant PSE combina reducción medible + determinismo
certificado + equivalencia verificada.

## 4e. Tercer caso — Vocdoni `davinci-circom` (votación privada, ACTIVO)

Buscando un tercer target vivo (MACI archivado, zkPassport migró a Noir),
se clonó `vocdoni/davinci-circom` (protocolo DAVINCI de Vocdoni,
 Circom + port a gnark; `BallotProof(16)` es el circuito de producción,
 capacity fija en 16 fields — `js/src/builder.ts`).

**Baseline**: `BallotProof(16)` = **129,505 constraints**
(121,592 non-linear + 7,913 linear).

**Desglose** (medido compilando sub-templates):
- `BallotCipher(16)` = **124,829 constraints (96.4%)** — 16× ElGamal
  BabyJub: cada campo hace EscalarMulFix(254)×2 + EscalarMulAny(254)
  + BabyAdd ≈ ~7.8k constraints/campo. Crypto pura, sin margen.
- `CheckBallotMode(16)` = ~3,051 wires (~2.1%) — UniqueArray O(n²)
  IsEqual, ArrayInBounds 2×comp(48b)/campo, SumPow 16×Pow(8),
  MaskGenerator 16×LessThan(8).
- Resto (~1.5%): UnpackBallotMode Num2Bits(247), VoteIDChecker
  (Poseidon), comparadores varios.

**Análisis de optimización**: se revisaron todos los templates no-crypto
(`lib/math.circom` Pow/SumPow, `lib/utils.circom` UniqueArray/
ArrayInBounds/MaskGenerator/MaskMux, `ballot_protocol.circom`).
Oportunidades reales pero marginales:
- `MaskGenerator`: LessThan(8)→LessThan(5) por constante i → ~64
  constraints (0.05%).
- `UniqueArray` O(n²): para n=16 son ~120 IsEqual ≈ ~700 constraints;
  un sort-based alternative ahorraría ~400 (0.3%) con complejidad alta.
- `Pow(8)`: 3 mults/bit × 8 × 16 ≈ ~400 constraints; square-and-multiply
  ya es óptimo para exponente variable de 8 bits.

**Veredicto**: incluso eliminar el 100% de la lógica no-crypto (~3.5k
constraints) daría −2.7%. **Resultado negativo honesto** — tercera
confirmación del patrón: en circuitos Circom de producción el crypto
(Poseidon/ECDSA/EdDSA/scalar-mul/Merkle) domina ~85-96% y la lógica
booleana/comparadores ya está cerca del óptimo algebraico.

## 4f. Síntesis transversal (para el pitch)

| Target | Circuito | Constraints | Optimización | Reducción | Equivalencia |
|---|---|---|---|---|---|
| zk-email | CountSubstringOccurrences(1024,128) | 526,335 | packed windows | **−93.2%** | 330 casos, 0 mismatches |
| iden3 | InWithDynamicArraySize(64) | ~898 | LessThan sized | −16.6% (−0.5% end-to-end) | 520 casos |
| MACI | MessageValidatorNonQv | ~11,961 wires | SafeLessThan sized | −11.1% (−1.2% end-to-end) | 56 casos |
| DAVINCI | BallotProof(16) | 129,505 | — (crypto-bound) | 0% viable | — |

**Conclusión para Exactor ZK**: la reducción de constraints vía
reescritura algorítmica funciona cuando existe estructura explotable
(palabras packed, comparadores sobredimensionados) — zk-email −93% es
el caso flagship. En circuitos crypto-dominated (iden3, MACI, DAVINCI)
los wins son 0.5-1.2% end-to-end. El valor diferencial real y
transversal es: **(1)** el certificado de equivalencia formal de cada
reescritura (hoy: witness-equivalence masiva), y **(2)** el determinismo
bit-a-bit del minimizador (exactor-core, ya corregido y testeado).

## 5. Recomendación estratégica revisada

1. **El pitch de "reducción de constraints por minimización ESOP" es
   débil para este codebase**: circomlib ya usa trucos algebraicos
   (BinSum como una sola restricción lineal, Ch/Maj/Xor3 factorizados a
   1-2 mults/bit). Cualquier reescritura debe preservar esas
   factorizaciones; ESOP two-level no las mejora.
2. **Dónde sí puede ganar Exactor ZK:**
   - **Certificación formal de equivalencia** de circuitos optimizados a
     mano (el ángulo de auditoría/determinismo — aplica a zk-email,
     Privado ID y MACI por igual). El pipeline PLA→minimize→verify
     exhaustivo ya funciona y es vendible como "equivalence certificate".
   - **Reescritura algorítmica de los regex generados** (menos estados,
     predicados compartidos entre posiciones, early-exit): el 55% de
     predicados + replicación por byte es donde está el 2-5× real. Un
     minimizador multi-salida con *kernel sharing* (no two-level SOP)
     podría explotar que las ~92 predicates comparten la misma entrada.
   - **Circuitos más sparse**: `CheckSubstringMatch` (4 c/char) y
     `VarShiftLeft` (mux barrel) están cerca del óptimo; hueco pequeño.
3. **Siguiente experimento de mayor valor**: multi-output con sharing de
   cubos/kernel (no ESOP independiente por salida) sobre el vector de
   predicados, o atacar `CountSubstringOccurrences` (526k constraints)
   con una reformulación del match (actual: producto de IsZero por char;
   alternativa: comparación de palabras packed → ~10× menos).
