# Contributing to Presigil

Thanks for helping. Presigil is a small pre-sign policy check for Solana. Changes are easiest to review when they are small and come with a test.

## Ground rules

- It never signs, never sends and never holds a key. The only RPC methods allowed are the ones in `ALLOWED` in `src/rpc.ts` (reads and `simulateTransaction`). A test (`guard: no signing, sending or key handling in the source`) fails if the source mentions signing, sending or key handling, so keep that code out of `src/` and `demo/`.
- Fail closed. If something cannot be read or decoded, the answer is DENY with a reason, not ALLOW.
- A policy typo must not weaken a rule. Policy parsing rejects unknown keys; new options need validation too.
- Every rule decision goes into the receipt with its rule id (`PF-...`) and a plain reason.
- If you add or change a rule, update the table in `POLICY.md` and add a test for both the pass and the deny case.

## Set up

Needs Node 22.18 or newer. Node runs the TypeScript sources directly, so there is no build step.

```sh
git clone https://github.com/solwhalelabs/presigil.git
cd presigil
npm ci
```

## Run the tests

The tests replay recorded devnet responses from `test/fixtures/*.rpc.json` and do not use the network:

```sh
npm test
```

To try the CLI against devnet, which only reads accounts and simulates:

```sh
sh demo/run.sh
```

Helpers for new tests are in `test/helpers.ts`: `run(name, policy?, rpc?)` evaluates a fixture, `policyWith(patch)` copies the demo policy and applies your change, `rpcFor(name, edit)` edits a recorded response, and `denies(receipt, id)` returns the deny entries for a rule id.

## Pull request checklist

- [ ] The change is small and does one thing.
- [ ] `npm test` passes.
- [ ] New behaviour has a test. Bug fixes have a test that failed before the fix.
- [ ] No signing, sending, keys or new RPC methods.
- [ ] No API keys or endpoint URLs with keys in code, fixtures or docs.
- [ ] `POLICY.md` or `README.md` is updated if a rule, option or output changed.
- [ ] Fixtures you record come from devnet and contain no secrets.

## Reporting a problem

Open an issue with the command, the policy file (remove anything sensitive) and the receipt. For a security concern, email hello@solwhalelabs.com instead of opening an issue.

Good first issues are labelled `good first issue`.
