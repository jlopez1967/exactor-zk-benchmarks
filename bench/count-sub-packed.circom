pragma circom 2.1.6;

include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";

/// @title CountSubstringOccurrencesPacked
/// @notice Optimized variant of CountSubstringOccurrences (zk-targets bench).
/// @notice Packs the sliding window and the pattern into field elements
///         (31 bytes per element, base-256) so the per-position check
///         costs ~5 IsZero + 4 ANDs instead of ~4 constraints per byte.
/// @dev SEMANTIC DELTA vs original: requires all pattern bytes nonzero
///      (the original treats sub[j]==0 as a wildcard). Inputs must be
///      bytes (0-255), which is the documented contract anyway; enforced
///      here via Num2Bits(8) so the packing is injective.
/// @param maxLen The maximum length of the input array
/// @param maxSubstringLen The maximum length of the substring
/// @input in The input array to search in; elements must be bytes
/// @input substring The substring to search for; elements must be nonzero bytes
/// @output count The number of occurrences of the substring in the input
template CountSubstringOccurrencesPacked(maxLen, maxSubstringLen) {
    assert(maxLen >= maxSubstringLen);

    var chunk = 31; // MAX_BYTES_IN_FIELD: 31*8 = 248 bits < 254
    var nBlocks = (maxSubstringLen + chunk - 1) \ chunk;

    signal input in[maxLen];
    signal input substring[maxSubstringLen];
    signal output count;

    // ---- enforce byte domain (documented contract; makes packing injective)
    component inBits[maxLen];
    for (var i = 0; i < maxLen; i++) {
        inBits[i] = Num2Bits(8);
        inBits[i].in <== in[i];
    }
    component subBits[maxSubstringLen];
    component nzCheck[maxSubstringLen];
    for (var j = 0; j < maxSubstringLen; j++) {
        subBits[j] = Num2Bits(8);
        subBits[j].in <== substring[j];
        // nonzero pattern bytes: reject wildcard semantics
        nzCheck[j] = IsZero();
        nzCheck[j].in <== substring[j];
        nzCheck[j].out === 0;
    }

    // ---- pack pattern once: S[b] = sum_j sub[chunk*b+j] * 256^j
    signal packedSub[nBlocks];
    for (var b = 0; b < nBlocks; b++) {
        var acc = 0;
        var jmax = maxSubstringLen - chunk * b;
        if (jmax > chunk) jmax = chunk;
        for (var j = 0; j < jmax; j++) {
            acc += substring[chunk * b + j] * (1 << (8 * j));
        }
        packedSub[b] <== acc;
    }

    // ---- per-position check
    signal wBlock[maxLen][nBlocks];
    signal diffS[maxLen][nBlocks];
    signal andAcc[maxLen][nBlocks + 1];
    signal matches[maxLen];
    component isz[maxLen][nBlocks];

    for (var i = 0; i < maxLen; i++) {
        andAcc[i][0] <== 1;
        for (var b = 0; b < nBlocks; b++) {
            // packed window block: sum over in[i + chunk*b + j] * 256^j,
            // out-of-range bytes contribute 0 (same zero-padding as original)
            var wacc = 0;
            var jmax = maxSubstringLen - chunk * b;
            if (jmax > chunk) jmax = chunk;
            for (var j = 0; j < jmax; j++) {
                var idx = i + chunk * b + j;
                if (idx < maxLen) {
                    wacc += in[idx] * (1 << (8 * j));
                }
            }
            wBlock[i][b] <== wacc;
            diffS[i][b] <== wBlock[i][b] - packedSub[b];
            isz[i][b] = IsZero();
            isz[i][b].in <== diffS[i][b];
            andAcc[i][b + 1] <== andAcc[i][b] * isz[i][b].out;
        }
        matches[i] <== andAcc[i][nBlocks];
    }

    var total = 0;
    for (var i = 0; i < maxLen; i++) {
        total += matches[i];
    }
    count <== total;
}
