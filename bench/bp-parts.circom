pragma circom 2.1.6;
include "../../davinci-circom/circuits/ballot_protocol.circom";
include "../../davinci-circom/circuits/ballot_cipher.circom";
component main = BallotCipher(16);
