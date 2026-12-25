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
    scorchedEarth: "CCMHP6I564PTP5BMIDBG7YWJX6US6EW6NKEMNJGKA2WSPLZVC7VVA657",
    blackHole: "CBX4BU2B4HV2JTRQYOA2ZEFT63GJFSQT34VN43NWLMCWJJKN4OJ7ZILB",
    madAccount: "CBCHNFU63P4VNNDBJF2CYSVZ66TPPGNZXGSVEPWQBTZHISXA7DMVLMI5",
    scorchedEarthWasmBytes: 30396,
    blackHoleWasmBytes: 451,
    madAccountWasmBytes: 12237,
  },
  proofTxs: [
    {
      label: "Bind immutable 0-withdraw BlackHole Burn Pit (451 B WASM)",
      hash: "88ace13d3117dd635a1faf31b16a70c94d9c39a331c063e57c6c5a3e81258c54",
      ledger: 6432793,
    },
    {
      label: "Vault #1 (20 XLM): Rational hacker CAPITULATES → 16 XLM (80%) Victim / 4 XLM (20%) Hacker",
      hash: "8e6e0bff5ecc11bdc6d2314bb58792cb4140d85ed6f84983329ef264f7f11d44",
      ledger: 6432796,
    },
    {
      label: "Vault #2 (10 XLM): Defiant hacker → Detonator Bot INCINERATES 9.90 XLM into BlackHole!",
      hash: "53374b53303014ffba911e5a95d9a7d6acf5ce7231c01b0b18dd36e826767060",
      ledger: 6432800,
    },
    {
      label: "v2.0 Vault #6 (20 XLM): ZERO-BURN Institutional Compliance Sink locks 19.80 XLM (0% burned, 0% hacker!)",
      hash: "ef64c3d52bbd2bdc153b37211fa7ee6f365f84da7db490ffb61a2d348c725ed1",
      ledger: 6432808,
    },
    {
      label: "v2.0 Vault #7 (15 XLM): Protocol 30 CAP-87 NIST FIPS-204 ML-DSA-65 (3,309 B) Cold Guardian DISARM!",
      hash: "2c5061c4799e066b9ccc2b0bca238c7591e7e842fbd077c644325bb55ee3261a",
      ledger: 6432811,
    },
    {
      label: "v2.0 MadSmartAccount (__check_auth): Emergency MAD Freeze Activated on Smart Account",
      hash: "34b4f33d98e1a45550fa157c32064398e76a648c61c52d0c2219e99c397bda42",
      ledger: 6432812,
    },
    {
      label: "v2.0 MadSmartAccount (__check_auth): Disarmed via Native Protocol 30 CAP-87 ML-DSA-65 Signature!",
      hash: "b37701c74533e53a8b2d5f01930f7ab8d0ffaf99d1537ec69dd57839d1ecb23a",
      ledger: 6432813,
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
