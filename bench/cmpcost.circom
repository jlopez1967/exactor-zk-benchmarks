pragma circom 2.1.6;
include "circomlib/circuits/comparators.circom";
template Main() {
  signal input a; signal input b; signal output o1; signal output o2;
  component l = LessEqThan(8); l.in[0] <== a; l.in[1] <== b; o1 <== l.out;
  component e = IsEqual(); e.in[0] <== a; e.in[1] <== 65; o2 <== e.out;
}
component main = Main();
