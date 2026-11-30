# Review of FeeeeelixWong/solana-policy-firewall (MIT), the decision, and comparable projects

The project was renamed from the working name policy-firewall to Presigil on 30 Nov 2026. The rule IDs keep
their `PF-` prefix.

Reviewed 30 Nov 2026, read-only clone of https://github.com/FeeeeelixWong/solana-policy-firewall at
commit c6de446683cd85cd5a40a5da758ed6bca9b797b5 (27 Jul 2026). Licence: MIT, "Copyright (c) 2026 Felix Wong".

## What it is

- A ZeroClaw `tool-plugin`: Rust compiled to WASM against ZeroClaw's WIT host interface
  (`wit/v0`, `manifest.toml` with `http_client` and `config_read` permissions). About 2,300 lines of
  Rust in `plugins/solana-policy-firewall/src`, with 46 test functions.
- Strict own parser for legacy and v0 messages (canonical lengths, no trailing bytes), lookup-table
  resolution with owner and index checks, durable-nonce proof, aggregate SOL and SPL caps, exact fee and
  ATA-rent accounting, zero-signature requirement, and SHA-256 receipts over bytes, policy and verdict.
- A narrow "proven" set: System Transfer and nonce advance, SPL Token Transfer/TransferChecked, ATA create,
  Compute Budget, Memo. Everything else is denied.
- **Token-2022 is denied outright** ("transfer hooks, permanent delegates, fees, and other extensions require
  separate proof and are denied"). Only top-level instructions are decoded; it does not look at inner CPIs.
- Simulation uses the real blockhash (`replaceRecentBlockhash` off), so it expects fresh or nonce-backed bytes.

## Strengths worth keeping (as ideas)

Fail-closed config with unknown keys rejected; policy never taken from the caller; aggregation across
instructions; lookup-table index checks; zero-signature requirement; canonical-bytes check; hashed receipts.
These ideas are carried into POLICY.md (PF-PARSE, PF-UNSIGNED, PF-ALT, aggregation, receipts).

## Gaps for this project

1. The core feature we need, Token-2022 with transfer fees, is a hard deny, and its proof model is built
   around a short top-level allowlist with no CPI view. Adding fee maths, mint extensions, inner-instruction
   decoding and simulated balance deltas touches most of `firewall.rs` and `programs.rs`.
2. It is tied to the ZeroClaw plugin host. A standalone CLI or library for TypeScript signer stacks would
   mean removing the WIT bindings, the host config injection and the host HTTP client anyway.
3. Build weight: Rust plus WASM toolchain, versus a small TypeScript package on the standard Solana JS libraries.

## Decision: rewrite (TypeScript), crediting the alpha as prior art

One line: the alpha's host binding (ZeroClaw WASM) and its Token-2022 hard-deny are the two parts we would
have to replace, so a small standalone TypeScript rewrite is less work than an extension and easier for
TypeScript signer stacks to embed.

No code was copied from the alpha, so its MIT notice is not required in this repository. It is credited in
README.md as prior art. If any of its code is ported later, its copyright line and MIT notice will be added
next to ours in LICENSE.

## Things the alpha does that this v1 does not (yet)

- Its own strict parser (we use `@solana/web3.js` and add a re-serialise check, PF-PARSE).
- Durable-nonce proof and simulation without blockhash replacement (we replace the blockhash, as the demo
  brief requires; see the residual-risk note in POLICY.md).
- Explicit priority-fee and per-transaction fee bounds (we cap total SOL outflow from simulation instead).

## Comparable projects (read 30 Nov 2026)

One line each, from each repository's README and, for Signhold, its Solana adapter, policy rules and log code.

- **[Radmo3/signhold](https://github.com/Radmo3/signhold)** (Apache-2.0, created 5 Nov 2026, read at 13c1041):
  the closest project and much broader than Presigil: EVM and Solana, simulation plus policy, a contract
  reputation layer, human approval signed by registered devices, an on-chain EVM guard contract, an SDK that wraps
  existing signers, and a hash-chained, optionally Ed25519-signed decision log; its Solana adapter decodes
  top-level instructions (Token and Token-2022 program IDs) and diffs simulated balances, but we found no
  inner-instruction decoding or Token-2022 transfer-fee or extension checks in `packages/sim-solana` or
  `packages/policy`, which is where Presigil is narrower and deeper.
- **[solana-foundation/kora](https://github.com/solana-foundation/kora)** (MIT): a Solana relayer and
  paymaster with configurable validation rules and Token-2022 extension filtering; it signs as the fee payer
  with keys it manages (a local keypair, Turnkey, Privy and others), so its rules protect the operator's fee payer
  rather than acting as a pre-sign check in front of an arbitrary signer; the two could sit side by side.
- **[luisjpf/txgate](https://github.com/luisjpf/txgate)** (MIT or Apache-2.0): a self-hosted multi-chain
  signing server (Ethereum, Bitcoin, Solana) whose policy engine (amount limits, address allowlists) guards
  keys it stores itself in encrypted files; Presigil holds no keys and sits before whatever signer is already
  in use, at the cost of not being able to enforce anything on its own.
- **SignGate by NoHands ([nohandsai.org/signgate](https://nohandsai.org/signgate), code at
  [lukekwan/agent-payment-guard](https://github.com/lukekwan/agent-payment-guard), MIT)**: a hosted decision
  API that answers ALLOW, REQUIRE_APPROVAL or DENY before an agent pays or triggers a signer, with budgets,
  recipient lists, merchant and domain evidence and optional EVM intent decoding, centred on x402/USDC
  payments on Base; like Presigil it holds no keys, but it is a hosted, chain-agnostic payment-policy service,
  while Presigil is a self-hosted check of the final Solana transaction bytes and has no human-approval path.
- **[countersign.network](https://countersign.network/)** (`@countersign/sdk`, `@countersign/mcp`, Apache-2.0
  open core): presented as a kill switch for agents that spend money: one policy compiled to the native controls of
  several agent-wallet backends (Coinbase, Turnkey, Openfort, a Visa card rail) plus a freeze across all of
  them and a signed ledger; it governs wallets at the vendor level, while Presigil inspects one Solana
  transaction before signing and cannot freeze or enforce anything itself.
