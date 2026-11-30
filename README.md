# policy-firewall (working name)

A self-hosted, pre-sign policy check for Solana transactions built by automated signers, payment jobs and
treasury scripts. Give it the final unsigned transaction and an operator-written policy; it decodes every
instruction (including inner CPIs seen in simulation), simulates the exact bytes, and returns ALLOW or DENY
with a JSON receipt. By SolWhale Labs. MIT licence.

It holds no keys, does not sign, and does not submit. It only reads accounts and calls `simulateTransaction`.

Status: week-1 prototype, devnet only. Not reviewed by any third party. Do not rely on it for mainnet funds yet.

## What it checks

See [POLICY.md](POLICY.md) for the policy language, the rules and the threat model. In short: unknown
programs, authority/delegate/mint/freeze/close changes, outflow above per-mint and SOL caps (Token-2022
transfer fees counted), risky mint extensions, unlisted signers and recipients, unresolvable lookup
tables, non-canonical or already-signed bytes, and failed simulation are all denied.

## Use

```sh
npm install
node src/cli.ts check --policy policies/demo-devnet.json --tx tx.b64 [--intent "what the caller says it does"] \
  [--rpc https://api.devnet.solana.com] [--out receipt.json]
# exit 0 = ALLOW, 3 = DENY, 1 = error
sh demo/run.sh   # the two devnet demo cases, see DEMO.md
npm test         # offline, replays recorded devnet responses
```

Requires Node 22.18 or newer (runs the TypeScript sources directly). Dependencies: `@solana/web3.js`,
`@solana/spl-token`, `bs58`.

## Receipt

`decision`, `timestamp`, `message_sha256` (the bytes a signer would sign), `transaction_sha256`,
`policy_sha256`, `simulation` (ok, err, slot, compute units, last log lines), `transaction` (every
instruction with its category, inner ones marked), `outflow` (SOL, and per token transfer: amount, fee,
recipient gets), `rules` (each rule's pass or deny with a reason) and `receipt_sha256`. There is no
transaction signature, because nothing is signed.

## Limits

- Devnet prototype. The RPC is trusted; state can change between the check and landing; simulation only
  shows the path taken. See "Out of scope and residual risk" in POLICY.md.
- Instructions of an allowlisted custom program are not decoded, only its CPIs and balance effects.
- No durable-nonce support, no signer-side display, no hosted service.

## Prior art

[FeeeeelixWong/solana-policy-firewall](https://github.com/FeeeeelixWong/solana-policy-firewall) (MIT), a
ZeroClaw plugin, shaped several ideas here (fail-closed config, aggregated caps, lookup-table checks,
zero-signature rule, hashed receipts). No code was copied. See [REVIEW.md](REVIEW.md).

Contact: support@solwhalelabs.com
