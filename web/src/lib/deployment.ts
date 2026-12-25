export const DEPLOYMENT = {
  version: "2.0.0",
  network: "Stellar Protocol 30 Testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  mainnetHorizonUrl: "https://horizon.stellar.org",
  xlmSacAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  funderAddress: "GBLAYGJEAA4E7WEPABOOYNIYBJJ7LGOUMBO3ILX54MC32YURHPFHUMHB",
  coldSafeHavenAddress: "GDTNVYHD47BRL3QKDQF3FQQZ2LRSBO2RC6DH2ZVPOTBQV2WOKNAUYSWE",
  complianceSinkAddress: "GCLOXFCG4HRQ4KKQB7TEDWVNDYVPMM52KQWBCZMAGOA2N3L3AAA2ASF6",
  hackerDestAddress: "GDNUZ5DYRAHKJCUZAFAMD2R4HXA7FCJNS3GDGFT4XJSTMGKAULD3M6CA",
  detonatorAddress: "GD43O7MY7RP77GNDLPEIB2WTOVXRUFGUP7X7OFDMUN7EPSGV5DIQQUZH",
  publicStolenHotKey: {
    publicKey: "GA2SOT5SOWJFM6SGY72XEK4NDQTQX4YVLV3ANL2PU3Y2MXPOPUD4IPFF",
    secretKey: "SA363CTH46VSPRDO5VTDFHOJE2O35QA5WHXZC3BIC645KCMJSO6ECB7S",
  },
  contracts: {
    scorchedEarth: "CAKMMB7MIBEPKZEK5CB4QDFITDPAMBTUGFYAQ3EH6OFMSA5ZWN47APDE",
    blackHole: "CBR2UIBSGVOYU5RXOLELPPASJVGDAT7RTAZEYXZWIP424BO5ZQOZUY7F",
    madAccount: "CDVL3ZV6EB2E7YKLKWSDN2CWEQHLK4G5KDJF65YEMQXQQDIB37XMFAWV",
    scorchedEarthWasmBytes: 30396,
    blackHoleWasmBytes: 451,
    madAccountWasmBytes: 11770,
  },
  proofTxs: [
    {
      label: "Bind immutable 0-withdraw BlackHole Burn Pit (451 B WASM)",
      hash: "a3c183cc5c4fce5cc33d46bd31ee854c999660357582295a1c0bf752bfb9947b",
      ledger: 6432446,
    },
    {
      label: "Vault #1 (20 XLM): Rational hacker CAPITULATES → 16 XLM (80%) Victim / 4 XLM (20%) Hacker",
      hash: "eb89368a6ae79c36a3fe02e4bb52c4cfe065021c8b90ee2c3813a941708c2e0f",
      ledger: 6432449,
    },
    {
      label: "Vault #2 (10 XLM): Defiant hacker → Detonator Bot INCINERATES 9.90 XLM into BlackHole!",
      hash: "4c4cc17883b21a8ef40f0f8acc794cf116fafbf2020bf2badea02786e1eddfad",
      ledger: 6432453,
    },
    {
      label: "v2.0 Vault #6 (20 XLM): ZERO-BURN Institutional Compliance Sink locks 19.80 XLM (0% burned, 0% hacker!)",
      hash: "632e37fa93dd8a2b5ad8920b3dd7a2f3cce6e5a45cb0fc13f52987c6a3969ea5",
      ledger: 6432461,
    },
    {
      label: "v2.0 Vault #7 (15 XLM): Protocol 30 CAP-87 NIST FIPS-204 ML-DSA-65 (3,309 B) Cold Guardian DISARM!",
      hash: "408998b7f4355472d6d99d2237e6cc099e218683b7cc2b0f821028779aacb1af",
      ledger: 6432464,
    },
    {
      label: "v2.0 MadSmartAccount (__check_auth): Emergency MAD Freeze Activated on Smart Account",
      hash: "16c3a0d0a11b490ebd4d33e3a6996d90f090ce5d4769173d33bfe3fbea4a1309",
      ledger: 6432465,
    },
    {
      label: "v2.0 MadSmartAccount (__check_auth): Disarmed via Native Protocol 30 CAP-87 ML-DSA-65 Signature!",
      hash: "00003d6a52dfdf4bf154ca1b5c98eb8a8b47c5f93057b45015534080a0cf495d",
      ledger: 6432466,
    },
  ],
} as const;

export const VAULT_STATUS_NAMES: Record<number, string> = {
  0: "Active",
  1: "MadArmed",
  2: "Capitulated",
  3: "Incinerated",
  4: "ComplianceLocked",
};
