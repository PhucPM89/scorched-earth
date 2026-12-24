export const DEPLOYMENT = {
  version: "1.0.0",
  network: "Stellar Protocol 30 Testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  mainnetHorizonUrl: "https://horizon.stellar.org",
  xlmSacAddress: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  funderAddress: "GBLAYGJEAA4E7WEPABOOYNIYBJJ7LGOUMBO3ILX54MC32YURHPFHUMHB",
  coldSafeHavenAddress: "GDTNVYHD47BRL3QKDQF3FQQZ2LRSBO2RC6DH2ZVPOTBQV2WOKNAUYSWE",
  hackerDestAddress: "GDNUZ5DYRAHKJCUZAFAMD2R4HXA7FCJNS3GDGFT4XJSTMGKAULD3M6CA",
  detonatorAddress: "GD43O7MY7RP77GNDLPEIB2WTOVXRUFGUP7X7OFDMUN7EPSGV5DIQQUZH",
  // INTENTIONALLY PUBLIC TESTNET DUEL KEY — ZERO PRIVILEGE — FOR LIVE MAD GAME-THEORY DEMO ONLY
  publicStolenHotKey: {
    publicKey: "GA2SOT5SOWJFM6SGY72XEK4NDQTQX4YVLV3ANL2PU3Y2MXPOPUD4IPFF",
    secretKey: "SA363CTH46VSPRDO5VTDFHOJE2O35QA5WHXZC3BIC645KCMJSO6ECB7S",
  },
  contracts: {
    scorchedEarth: "CCQJ6MNTV3ZAIWKCNXNZ5GM4WWO73QD2IHZO2F77VFFGGW7JDH4FINW2",
    blackHole: "CBGCGEBAOIK7RYUPFYU2R523N3UXVFTMQJZEAJ5VQUAT4BOYZBICRG4O",
    scorchedEarthWasmBytes: 24810,
    blackHoleWasmBytes: 451,
  },
  proofTxs: [
    {
      label: "Bind immutable 0-withdraw BlackHole Burn Pit (451 B WASM)",
      hash: "1121d48459a0e30b428ab200569809516d8cbf6e6d33303baec37202ceecce45",
      ledger: 6418737,
    },
    {
      label: "Vault #1 (20 XLM): Stolen hot key triggers unverified escape → ARMS MAD!",
      hash: "9b6c0cce59f9d2015733931a3ebf69fd8169f764fd1370a47b5157d883283b67",
      ledger: 6418739,
    },
    {
      label: "Vault #1 (20 XLM): Rational hacker CAPITULATES → 16 XLM (80%) Victim / 4 XLM (20%) Hacker",
      hash: "3cb090179e912ad42a91419dc38562e4a3ff232cfde9ac87b4c238f205426419",
      ledger: 6418740,
    },
    {
      label: "Vault #2 (10 XLM): Defiant hacker refuses capitulation → Detonator Bot INCINERATES 9.90 XLM into BlackHole!",
      hash: "352b36eefc832b7b9ecb8ea5d23902114bffdce66225c3fe02a1ee85cc4c6692",
      ledger: 6418744,
    },
    {
      label: "Vault #3 (15 XLM): Live Judge Interactive Duel Vault deployed",
      hash: "fbf9d61c4c88ed7f86abedd83189999b1bc9823a3d0f1d872bed49426ebfb2b5",
      ledger: 6418745,
    },
    {
      label: "Vault #5 (5 XLM): Attack Lab Armed Countdown Guard armed (50,000-ledger window)",
      hash: "deb977fe476e41d0faa6756998b0792447c6d799efeec2fa176a4b7c3afa86f3",
      ledger: 6418748,
    },
  ],
} as const;

export const VAULT_STATUS_NAMES: Record<number, string> = {
  0: "Active",
  1: "MadArmed",
  2: "Capitulated",
  3: "Incinerated",
};
