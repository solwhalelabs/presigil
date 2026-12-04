# Presigil

Presigil is a pre-sign policy check for Solana. It holds no keys and has no custody: it reads the final
unsigned transaction bytes, the exact wire bytes a signer would sign, and returns ALLOW or DENY against an
operator-written policy before any signer sees them.

- **Final wire bytes.** The decision comes from the bytes alone. Non-canonical bytes (for example trailing
  data) and bytes that already carry a signature are denied, and the receipt records the SHA-256 of the
  message to be signed.
- **Inner calls.** Instructions run through CPI, as reported by simulation, are decoded and held to the same
  rules as top-level ones, including program allowlists and look-alike program IDs.
- **Token-2022.** Transfer fees are computed for the current epoch and checked against per-mint caps,
  including a scheduled fee change. Mints with risky extensions (TransferHook, PermanentDelegate,
  PausableConfig, ConfidentialTransferMint, DefaultAccountState by default) are denied by extension type;
  hook programs are not analysed.
- **Beyond simulation.** Outflow is the larger of the declared transfers and the simulated balance drop, and
  authority, delegate and close-authority changes are denied even when simulation succeeds (see demo case 2).
- **Receipts.** Every check writes a JSON receipt with SHA-256 hashes of the message, transaction, policy and
  receipt. `--prev-receipt` links a receipt to the previous one through `prev_receipt_sha256`.

Self-hosted CLI and TypeScript library. By SolWhale Labs. MIT licence.

## Install and quick start

Presigil runs from a clone: Node runs the TypeScript sources directly, so there is no build step. Needs Node 22.18 or newer. The package is not on npm, and `npx github:solwhalelabs/presigil` does not work yet, because Node will not run TypeScript files from inside `node_modules`.

```sh
git clone https://github.com/solwhalelabs/presigil.git && cd presigil && npm ci
npm test
sh demo/run.sh 2>/dev/null
grep -B1 -A1 '"result": "deny"' demo/out/deny.receipt.json
```

`npm test` runs offline against recorded devnet responses. `sh demo/run.sh` builds two unsigned devnet transactions, checks them with `policies/demo-devnet.json` and writes a receipt for each: the first is allowed, the second is denied. The `2>/dev/null` hides a harmless `bigint: Failed to load bindings, pure JS will be used` line that a dependency prints when its optional native part is not built. The `grep` shows which rule denied the second transaction.

![Terminal output of the Presigil demo: the allow case exits 0, the deny case exits 3, and the receipt lists the two authority changes that were denied](docs/quickstart.png)

The screenshot is the real output of those commands. Contributing: see [CONTRIBUTING.md](CONTRIBUTING.md).

## What it checks

See [POLICY.md](POLICY.md) for the policy language, the rules and the threat model. In short: unknown
programs, authority/delegate/mint/freeze/close changes, outflow above per-mint and SOL caps (Token-2022
transfer fees counted), denied mint extensions, unlisted signers and recipients, unresolvable lookup
tables, non-canonical or already-signed bytes, and failed simulation are all denied. It does not sign or
submit; it only reads accounts and calls `simulateTransaction` (`sigVerify:false`, `replaceRecentBlockhash:true`).

## Use

```sh
npm install
node src/cli.ts --version
node src/cli.ts check --policy policies/demo-devnet.json --tx tx.b64 [--intent "what the caller says it does"] \
  [--rpc https://api.devnet.solana.com] [--out receipt.json] [--prev-receipt previous.json]
# exit 0 = ALLOW, 3 = DENY, 1 = error
sh demo/run.sh   # the two devnet demo cases, see DEMO.md
npm test         # offline, replays recorded devnet responses
```

The package declares a `presigil` command, but it cannot be run from a `node_modules` install yet (see above); use `node src/cli.ts` from a clone. Requires Node 22.18 or newer (runs the TypeScript
sources directly). Dependencies: `@solana/web3.js`, `@solana/spl-token`, `bs58`.

Unknown options and options missing a value exit with an error. Use `--option=VALUE`
for a literal value that looks like a flag, such as `--intent=--out`. Use an ISO date such as
`2026-11-30T12:00:00Z` for `--now`.

## Receipt

`tool`, `decision`, `timestamp`, `message_sha256` (the bytes a signer would sign), `transaction_sha256`,
`policy_sha256`, `simulation` (ok, err, slot, compute units, last log lines), `transaction` (every
instruction with its category, inner ones marked), `outflow` (SOL, and per token transfer: amount, fee,
recipient gets), `rules` (each rule's pass or deny with a reason), `prev_receipt_sha256` (null unless
`--prev-receipt` is given; the previous receipt's hash is recomputed first and a mismatch is an error) and
`receipt_sha256`. There is no transaction signature, because nothing is signed. Receipts are hashed, not
signed: whoever can rewrite every receipt can recompute every hash.

## Limits

- The RPC is trusted; state can change between the check and landing; simulation only shows the path taken.
  See "Out of scope and residual risk" in POLICY.md.
- Transfer hooks are handled only by denying the TransferHook extension; a policy that removes it from the
  deny list accepts whatever the hook program does.
- Instructions of an allowlisted custom program are not decoded, only its CPIs and balance effects.
- No durable-nonce support, no signer-side display, no human-approval flow, no hosted service.

## Prior art and comparable projects

[FeeeeelixWong/solana-policy-firewall](https://github.com/FeeeeelixWong/solana-policy-firewall) (MIT), a
ZeroClaw plugin, shaped several ideas here (fail-closed config, aggregated caps, lookup-table checks,
zero-signature rule, hashed receipts). No code was copied. [REVIEW.md](REVIEW.md) covers it, and compares
Presigil with Signhold, Kora and TxGate.

## Status

Week-1 devnet prototype, not for mainnet funds. Not reviewed by any third party.

Contact: support@solwhalelabs.com
