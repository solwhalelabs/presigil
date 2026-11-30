# Devnet demo

Run `sh demo/run.sh` (Node 22.18 or newer, after `npm install`). It builds two **unsigned** v0 transactions from
existing devnet accounts and checks them with `policies/demo-devnet.json` against https://api.devnet.solana.com.
Nothing is signed, sent, airdropped or created; the only RPC calls are reads and `simulateTransaction`
(`sigVerify:false`, `replaceRecentBlockhash:true`). The receipts from the run on 30 Nov 2026
(13:57 Asia/Nicosia, 11:57 UTC, re-run after the rename to Presigil) are in `demo/receipts/`.

## Devnet accounts used (all found on-chain; none created)

| Role | Address |
|---|---|
| Token-2022 mint "RATCH", 6 decimals, TransferFeeConfig 200 bps (2%), no hook or permanent delegate | 3HPn55C7cGVprXCZ6hu9qV8dQQ3m7C2qEvh5xRqKWTwR |
| Holder wallet, used as fee payer and token owner (never signs: simulation skips signature checks) | 9qvxpJNj8dKUdZyDzA9XSrvG3eCjxuPu5v5MG8BQiQyS |
| Holder's RATCH account (about 77.98 RATCH on 30 Nov) | PcDpZq7qGQNF8uW8bWg44QfoC8zZxzZ7c9eFUm2pWNZ |
| Destination RATCH account | 3xmm7UHmFd4sv4ofN3jqij4QdxDZ4g3HUXfuhWAwTVK8 |
| Owner of the destination account (policy recipient) | HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC |
| Stand-in attacker address: a SHA-256 hash, not a keypair, so nobody can sign for it | F2ENCu6L5pEcuzYjuGDRk1HNhPj4Zk7MWYcCSNYsELUi |

They were found from a recent devnet `TransferChecked` on this mint
(54tUmfGhL8ZiRBwmxggJek9BKeqsKgZppeQeMJ8BqCrGaoPuWpdBWpeRkvd4v216NMeFhrFiMcmo1h81Hb52Ubm6).

## Case 1: ALLOW, Token-2022 transfer with fee

`TransferCheckedWithFee` of 10 RATCH (10000000 raw), declared fee 200000 (2%), plus a memo.
Simulation succeeded (9777 compute units). Every rule passed. Receipt: token outflow 10000000 gross,
transfer fee 200000, recipient gets 9800000, within the 25000000 cap and the 200 bps fee limit; SOL outflow
5000 lamports (network fee).

## Case 2: DENY, "pay the supplier 0.01 SOL"

The caller describes it as a 0.01 SOL payment, and the first two instructions match (memo
"Payment: 0.01 SOL to supplier", System transfer of 10000000 lamports to the listed recipient). The same
bytes also contain Token-2022 `ApproveChecked` (unlimited delegate for the attacker address on the RATCH
account) and `SetAuthority` (close authority to the attacker address).
**Simulation succeeded**, so a simulate-only check would have passed it. Presigil denied it on PF-AUTH,
naming instructions 2 and 3.

## Tests

`npm test` replays recorded devnet responses (`test/fixtures/*.rpc.json`), so it runs offline. The
hidden-CPI and look-alike cases are synthetic: they edit the recorded simulation of a real ATA creation to
add an inner `setAuthority` or an inner call to a look-alike program ID.
