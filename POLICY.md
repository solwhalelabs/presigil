# Policy language and threat model (v1, one page)

**Where it sits.** The check runs between the code that builds a transaction (an automated signer, a
payment job, a treasury script) and the key that signs it. It reads only the **final unsigned bytes**,
never the builder's description of them. It holds no keys, does not sign and does not submit. It returns
ALLOW or DENY plus a JSON receipt. A signer should sign only on ALLOW, and only the bytes whose
`message_sha256` the receipt names.

## Policy file (JSON, operator-owned)

```json
{ "version": 1,
  "allowed_programs": ["system", "token-2022", "memo", "compute-budget"],
  "allowed_signers":  ["<fee payer>"],
  "allowed_recipients": ["<wallet>"],
  "max_sol_outflow_lamports": "20000000",
  "mints": { "<mint>": { "max_outflow": "25000000", "max_fee_bps": 200 } },
  "deny_mint_extensions": ["TransferHook", "PermanentDelegate", "PausableConfig", "ConfidentialTransferMint", "DefaultAccountState"],
  "allow_lookup_tables": true, "require_simulation_success": true }
```

Unknown keys are an error, so a typo cannot quietly weaken a rule. Amounts are decimal strings in raw
units. Every rule fails closed: anything the checker cannot read or decode is a DENY.

## Default rules

| ID | Rule |
|---|---|
| PF-PARSE | Bytes must re-serialise exactly (no trailing data). Checked before any RPC call. |
| PF-UNSIGNED | No signature may be present yet. |
| PF-SIGNER | Fee payer and every required signer are in `allowed_signers`. |
| PF-ALT | Every address lookup table is read from chain, must be owned by the lookup-table program, and must contain every referenced index. Loaded accounts are checked like static ones. |
| PF-PROG | Every program, **top level and every inner CPI seen in simulation**, is in `allowed_programs` (exact ID). A program sharing the first or last 4 characters with an allowed ID is reported as a look-alike. |
| PF-AUTH | Deny control changes anywhere in the call tree: Token and Token-2022 `SetAuthority`, `Approve`/`ApproveChecked`, `MintTo`/`MintToChecked`, `FreezeAccount`/`ThawAccount`, `CloseAccount`, Token-2022 fee and extension admin (`SetTransferFee`, withheld-fee withdrawals, hook, pointer and pausable updates); System `Assign`, `AssignWithSeed`, `AuthorizeNonceAccount`; upgradeable-loader `SetAuthority`, `SetAuthorityChecked`, `Upgrade`, `Close`; Stake `Authorize*` and `SetLockup*`. Exception: the System and Token setup steps the Associated Token program performs when it creates an account. |
| PF-IX | Any instruction on a program the checker decodes, but does not recognise, is denied. |
| PF-OUT-SOL | SOL leaving signer wallets (the larger of declared transfers and the simulated balance drop, so the network fee, priority fee and rent paid through CPIs count) is within the cap. |
| PF-OUT-TOKEN | Per mint, tokens leaving signer-owned accounts are within `max_outflow`. Outflow is the **gross** amount, so a Token-2022 transfer fee is counted inside it; the receipt shows amount, fee and what the recipient gets. A simulated drop larger than the declared transfers is denied. Any outflow of an unlisted mint is denied. |
| PF-FEE | For each Token-2022 mint with `TransferFeeConfig`: both the current and the scheduled (`newerTransferFee`) basis points are within `max_fee_bps` (default 0); a `TransferCheckedWithFee` must declare exactly the fee the mint charges this epoch. |
| PF-EXT | No touched mint carries a denied extension. |
| PF-RECIP | If `allowed_recipients` is set, SOL destinations and the owners of destination token accounts are listed. |
| PF-SIM | `simulateTransaction` on the exact bytes (`sigVerify:false`, `replaceRecentBlockhash:true`) must succeed. |

## Threats and how they are handled

| Threat | Handling |
|---|---|
| The description says "pay 0.01 SOL" but the bytes also grant a delegate or authority | Decision uses bytes only; PF-AUTH. The description is logged as `intent_as_described`. |
| Control change hidden inside a CPI from an allowed program | Inner instructions from simulation are decoded; PF-AUTH, PF-PROG. |
| Accounts hidden behind a lookup table | PF-ALT resolves every index; balances of loaded writable accounts are compared like static ones. |
| Look-alike program ID | Exact-ID allowlist (PF-PROG), plus a look-alike note. |
| Cap split across several instructions, or moved through a CPI | Aggregated per mint; simulated balance drop must not exceed declared transfers. |
| Token-2022 fee raised, scheduled, or understated | PF-FEE checks current and scheduled fee and the declared fee. |
| Mint with a hook, permanent delegate or pause switch | PF-EXT. |
| Instruction the checker does not understand | PF-IX / PF-PROG deny. |
| Malformed or padded bytes | PF-PARSE. |
| Receipt edited afterwards | `receipt_sha256` over the receipt; `policy_sha256` and `message_sha256` bind policy and bytes. With `--prev-receipt`, `prev_receipt_sha256` links a receipt to the previous one, so removing or editing an earlier receipt breaks the link. Nothing signs the receipts, so anyone who can rewrite the whole sequence can recompute every hash. |

## Out of scope and residual risk (v1)

- **The RPC is trusted.** One endpoint can lie about state or simulation. Use your own node or compare several.
- **Time of check vs time of use.** State can change between simulation and landing. The blockhash is replaced
  for simulation, so the receipt says nothing about blockhash freshness or expiry.
- Simulation only shows the paths taken on this run; a CPI behind a branch that was not taken is not seen.
- Durable-nonce proofs, signer-side display, and an RPC quorum are not built yet.
- An allowlisted custom program's own instructions are not decoded; only its CPIs and balance effects are checked.
