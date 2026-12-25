export const DEPLOYMENT = {
  version: "3.0.0",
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
    scorchedEarth: "CBG3FPXWBL53EUQML37F3DQEKC53EQFQ6VCCV43ZPO3LXPQMCFOANQ2E",
    blackHole: "CCGSMVA32VCGHSR4U2YHF4HLYFFMLXXEOVQEEO74JTZGXMVOZGJFBLN7",
    madAccount: "CBANSCNVDBWMHUIIDKTDYUY6DKCHIQUHLP4WAHVE3WF6KKVBUTF3AYXC",
    scorchedEarthWasmBytes: 39427,
    blackHoleWasmBytes: 451,
    madAccountWasmBytes: 13991,
  },
  proofTxs: [
    {
      label: "Bind immutable 0-withdraw BlackHole Burn Pit (451 B WASM)",
      hash: "1404ce08be58510e2b862f0b16143ed0e8244785ec7f24a3172d30e97f0ae9fe",
      ledger: 6433381,
    },
    {
      label: "Vault #1 (20 XLM): Rational hacker CAPITULATES → 16 XLM (80%) Victim / 4 XLM (20%) Hacker",
      hash: "ed8c5c3c7d28bbd8ef58d12470756a5438f2d6ce3e0af3dfc318b23be70f614b",
      ledger: 6433384,
    },
    {
      label: "Vault #2 (10 XLM): Defiant hacker → Detonator Bot INCINERATES 9.90 XLM into BlackHole!",
      hash: "a632356f922126d0d2b2e702a8bcf9a9de72f3570665f053ab7d7ba2f99b57f0",
      ledger: 6433388,
    },
    {
      label: "v2.0 Vault #6 (20 XLM): ZERO-BURN Institutional Compliance Sink locks 19.80 XLM (0% burned, 0% hacker!)",
      hash: "0f1c7742e90907de6f4ce2901490d80b5b4f68ece0c24f85a5b9eec1d2670d9c",
      ledger: 6433396,
    },
    {
      label: "v3.0 Vault #8: LIVE Zero-Mempool-Leak Native secp256r1 Hardware Passkey Withdrawal (5.00 XLM, 0 Preimage On-Chain!)",
      hash: "521ad13d37cea9801205fbb107f240667cdc5aa38eaa3097b74b2c2da6b209bc",
      ledger: 6433402,
    },
    {
      label: "v3.0 Vault #8: SEAL-911 Legal Safe-Harbor Return (18.00 XLM Cold Safe Haven + 2.00 XLM Compliance Escrow) + CAP-87 Approval!",
      hash: "bae37fdb707dab213e3e744262cf89b65c5ccf42be9d359f1c4c3be20645f6e1",
      ledger: 6433405,
    },
    {
      label: "v3.0 MadSmartAccount (__check_auth): Disarmed & Rotated secp256r1 Passkey via Native Protocol 30 CAP-87 ML-DSA-65!",
      hash: "ba17e2aa0c74d65e3fbd88fd95c010e7d8e953a13d10bb0bc0de10d4bc98e7a2",
      ledger: 6433407,
    },
  ],
} as const;

export const VAULT_STATUS_NAMES: Record<number, string> = {
  0: "Active",
  1: "MadArmed",
  2: "Capitulated",
  3: "Incinerated",
  4: "ComplianceLocked",
  5: "SafeHarborPending",
  6: "SafeHarborSettled",
};
