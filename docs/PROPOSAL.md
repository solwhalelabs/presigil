Presigil: Solana Foundation grant proposal (SolWhale Labs)

Solana Foundation standard grant, Developer Tooling category. USD 6,000, to be paid in USDC, with no equity.

1. Applicant Information

Project / Tool Name
Presigil

Applicant / Organization
SolWhale Labs (individual, no company entity)

Primary Contact (name, email, Telegram/X)
SolWhale Labs — support@solwhalelabs.com — X: @solwhalelabs

Total Amount Requested (USD)
$6,000 (to be paid in USDC)

Relevant Experience & Track Record
SolWhale Labs builds small, open Solana tools and already ships other MIT-licensed developer utilities. For this project we have already written a one-page policy language and threat model (POLICY.md), reviewed the closest MIT prior art in detail (REVIEW.md), decided on a TypeScript rewrite rather than an extension, and published a working local devnet prototype at https://github.com/solwhalelabs/presigil (commit ee930ffe, 30 November 2026) with 13 fail-closed rules, 19 offline tests, and two documented receipts, including a Token-2022 fee transfer that was allowed and a disguised authority change that was denied after simulation had succeeded.

We do not hold keys, we do not sign, and we do not submit. We have 0 users and 0 sales on this project, and we have had no professional security review. Our edge is the working prototype and a clearly scoped remaining plan, not a claim of unique insight or of being first. Organisation site: https://solwhalelabs.com. Contact: support@solwhalelabs.com. X: @solwhalelabs.

2. Overview of Ecosystem Impact

How is this project a public good for the Solana community?
This is a standard grant for an open-source contribution to the Solana ecosystem. The repository, policy language, command-line tool, library, tests, receipts and documentation that this grant would pay for would be published under the MIT licence, so another team can run the same check on their own machine, without sending us keys or transactions. That is a community offering anyone can use without payment.

Presigil is a self-hosted, pre-sign policy check for Solana transactions built by automated signers, payment jobs and treasury scripts. An operator writes a reviewable policy. The tool is given the final unsigned transaction bytes — not the builder's description of them — and it returns ALLOW or DENY with a JSON receipt. It holds no keys, does not sign, and does not submit. It only reads accounts and calls simulateTransaction. Solana on-chain data is read via Solana RPC.

It answers the Solana Foundation's 9 November 2026 Request for Startups, "Security for the agentic age." That official brief asks builders to pick a concrete defensive workflow, and lists as a starting point: "Build a firewall with explicit, reviewable intervention policies." Its tooling path includes "simulate proposed transactions before authorization." This project takes that starting point only. It does not claim to do continuous fleet monitoring or stolen-fund tracing, and it does not claim the tool removes residual risk. We were not referred by a Solana Foundation partner. We are applying because the official Request for Startups asked for this class of tool, and because a working prototype is already published to show.

A later paid hosted service, if we ever offer one, is not part of this ask and would not be paid for by this grant. The official brief's tooling path says not to imply that a security agent can remove residual risk. We do not. The tool is a local devnet prototype with residual risk (trusted RPC, time of check versus time of use, simulation showing only the path taken). Those limits will stay in the repository documentation after the stable v1.0 release as well. A tagged v1.0, in this proposal, means a stable release with documentation and tests only. It is not a third-party or professional security review, and it is not a claim that the tool should be relied on for mainnet funds without the operator's own review. We have had no professional security review yet.

Specific benefits to Solana developers
An operator of an automated signer, a payment job or a treasury script can run Presigil on their own machine against a policy they wrote, before any key sees the bytes. The check covers Token-2022 transfer-fee outflow (the fee is counted in the gross amount), inner CPIs seen in simulation, and authority, delegate and close-authority changes even when simulation succeeds. A documented devnet demonstration on 30 November 2026 showed a Token-2022 TransferCheckedWithFee of 10 tokens, at a 2% transfer fee, receiving ALLOW, and a transaction described as a 0.01 SOL payment that also contained ApproveChecked and SetAuthority receiving DENY, even though simulation of those same bytes succeeded. Nothing in the demonstration was signed, sent, airdropped or created. Developers gain a reviewable, fail-closed gate they can run locally, without sending keys or transactions to us.

Relevant metrics about usage
0 users and 0 sales. This is a local devnet prototype. The repository was published on 30 November 2026 and has 0 stars. We are not stating page visits, sign-ups, or any other usage figure for this project.

Competition
We are not the first project in this area. Named prior art, and the specific difference in each case:

FeeeeelixWong/solana-policy-firewall (https://github.com/FeeeeelixWong/solana-policy-firewall, MIT, last pushed 27 July 2026). This is the closest open-source pre-sign policy engine we know of. It also evaluates final unsigned bytes, is fail-closed, holds no keys, and does not sign or submit. Several of its ideas (unknown keys rejected, aggregated caps, lookup-table checks, no signatures yet, hashed receipts) shaped our policy language; no code was copied. The difference: its proven path hard-denies Token-2022 extensions, and its instruction decoding is built around a short top-level allowlist. Our prototype allows a Token-2022 transfer-fee payment when the policy says so, counts the fee in gross outflow, and decodes inner CPIs seen in simulation. It is a standalone TypeScript command-line tool and library, not a Rust/WASM component. That project's README states that a Solana Foundation Developer Tooling grant application is pending and that no grant has been awarded. We are applying for a distinct codebase.

Radmo3/signhold (https://github.com/Radmo3/signhold, Apache-2.0). A transaction guardrail for agents that hold wallets, on EVM chains and on Solana, and broader than this project in scope: it can wrap a signer so that signTransaction and sendTransaction are checked before the key is used, and it can return allow, block or escalate with a numeric risk rating. The difference: Presigil never wraps a signer, never holds keys, never signs and never sends. It only reads unsigned bytes and returns ALLOW or DENY against explicit fail-closed rules, with no numeric risk rating.

solana-foundation/kora (https://github.com/solana-foundation/kora, MIT). Official Solana signing infrastructure for gasless and trusted-signer flows, where a Kora node signs. The difference: Presigil is not signing infrastructure. It never holds keys and never signs.

luisjpf/txgate (https://github.com/luisjpf/txgate, Apache-2.0). A multi-chain transaction signing service with a policy engine and key storage. The difference: Presigil is not a signing service and does not store keys. It is only a pre-sign check in front of a signer the operator already has.

Prflght (https://docs.prflght.xyz/). A hosted simulation and policy product with an SDK, not a self-hosted MIT engine (as of a 30 November 2026 check of the GitHub organisation, which listed a docs repository). The difference: Presigil is self-hosted and published under MIT, with no API-key service in this grant.

NoHands SignGate (https://nohandsai.org/signgate). A hosted decision API that answers ALLOW, REQUIRE_APPROVAL or DENY before an agent pays or triggers a signer, centred on x402/USDC payments on Base. Like Presigil it holds no keys, but it is a hosted, chain-agnostic payment-policy service, while Presigil is a self-hosted check of the final Solana transaction bytes and has no human-approval path. Presigil is not affiliated with NoHands SignGate.

countersign.network (https://github.com/countersign-network/packages). Presented as a kill switch for agents that spend money: one policy compiled to the native controls of several agent-wallet backends, plus a freeze across them. It governs wallets at the vendor level, while Presigil inspects one Solana transaction before signing and cannot freeze or enforce anything itself.

Wallet simulation in end-user wallets, and program monitors such as Solana Microscope, explain or alert. They are not an operator-owned, reviewable policy gate in front of an automated signer. This project also does not overlap SolWhale Watch (wallet reports) or Contract Check (code review).

3. Product Design

Architecture & how it works
The check sits between the code that builds a transaction and the key that signs it. It reads only the final unsigned transaction bytes, the exact wire bytes a signer would sign, and returns ALLOW or DENY against an operator-written JSON policy, plus a hashed JSON receipt. It holds no keys, does not sign and does not submit. A signer should sign only on ALLOW, and only the bytes whose message hash the receipt names.

The published week-1 prototype is under the MIT licence, copyright SolWhale Labs. It implements 13 fail-closed rules, documented in POLICY.md: the bytes must re-serialise exactly; no signature may be present yet; fee payer and required signers must be listed; address lookup tables are resolved on chain; every program, including inner CPIs seen in simulation, must be on the operator's allowlist; authority, delegate, mint, freeze, close and related control changes are denied; unrecognised instructions are denied; SOL and per-mint outflow caps count Token-2022 transfer fees in the gross amount; Token-2022 fee basis points, including the scheduled fee, must stay within the policy; denied mint extensions are rejected; destinations may be allowlisted; and simulation of the exact bytes must succeed. Anything the checker cannot read is a DENY. Unknown policy keys are an error, so a typo cannot quietly weaken a rule.

Residual risks that remain in scope to disclose, and that this grant does not claim to remove, include trust in the RPC endpoint, state changing between the check and landing, and simulation showing only the path taken on that run. This is a local devnet prototype. A later stable v1.0 release, as defined in Milestone 2, means a tagged release with documentation and tests only. It does not remove those residual risks, it is not a third-party or professional security review, and it is not a claim that the tool should be relied on for mainnet funds without the operator's own review. We have had no professional security review yet. Those limits will stay in the repository documentation.

Key features
- Decision from the final unsigned wire bytes, with non-canonical or already-signed bytes denied, and a SHA-256 of the message to be signed on the receipt.
- Inner CPIs reported by simulation held to the same rules as top-level instructions, including program allowlists and look-alike program IDs.
- Token-2022 transfer-fee maths, including a scheduled fee change, counted in gross outflow, and denial of listed mint extensions by type.
- Authority, delegate and close-authority changes denied even when simulation succeeds.
- Hashed JSON receipts, optionally linked with a previous receipt hash. Receipts are hashed, not signed.
- A command-line tool (`presigil`) and a TypeScript library entry (`evaluate`, package `main`). Durable-nonce support, library documentation, and a stable v1.0 release are not in the published prototype; they are the remaining product work in this grant.

Integration into existing developer workflows
An operator installs the package, writes a policy file, and runs the command-line tool on unsigned transaction bytes before their existing signer is used. The same check can be called from a TypeScript signer workflow through the exported `evaluate` function; documenting that entry point is part of Milestone 2. Presigil does not wrap a signer, store keys, or submit transactions.

Technology stack
TypeScript, run directly on Node 22.18 or newer. Dependencies: `@solana/web3.js`, `@solana/spl-token`, and `bs58`. Solana on-chain data is read via Solana RPC (account reads and `simulateTransaction` with signature verification off and recent-blockhash replacement on). There is no hosted service in this ask. Licence: MIT.

Proof-of-Concept
The published repository is the proof of concept: https://github.com/solwhalelabs/presigil (commit ee930ffe). DEMO.md and `demo/receipts/` document the two 30 November 2026 devnet cases described above. `npm test` runs 19 offline tests from that tree by replaying recorded devnet responses. This grant does not cite a CI run: the published repository has no workflow and 0 Actions runs.

4. Budget Breakdown (Milestones)

We are requesting USD 6,000 in USDC, as a standard, milestone-based grant for public goods, with no equity. The amount is for remaining product work on a week-1 prototype that is already published, plus six months of maintenance and an adoption portion paid only if stated targets are met, not for starting from zero, and not for a professional security review. The milestones below sum to the total amount requested: USD 2,000 + USD 1,750 + USD 750 + USD 1,500 = USD 6,000.

4a. Completed First Version — per component
The first version is described here as two components. Each component is one milestone, paid when its evidence is in the published repository. We do not use the template's other wording for this heading. Testing for the already published component is the 19 named offline tests (`npm test`), which replay recorded devnet responses and include a guard that source must not sign, send or hold keys, plus the two documented receipts in the tree. Testing for the second component adds durable-nonce tests and the tests shipped with the stable v1.0 release.

Component 1 — USD 2,000 — already delivered. The MIT repository is published at https://github.com/solwhalelabs/presigil (commit ee930ffe, 30 November 2026) with POLICY.md, DEMO.md, REVIEW.md, the command-line tool, a TypeScript library entry (`evaluate`), 19 offline tests, and the two documented devnet receipts (Token-2022 fee transfer ALLOW; disguised Approve and SetAuthority DENY when simulation succeeded). Evidence: that repository, those receipts in the tree, and that `npm test` runs offline from the published tree (19 tests). This milestone is payable against that already published evidence, not as work still to be done.

Component 2 — USD 1,750. Add durable-nonce support, which is a documented gap in the published prototype relative to the July 2026 MIT prior art; document the existing TypeScript library entry so an operator can call it from a signer workflow without using the command line; and publish a stable v1.0 release. In this proposal, that v1.0 release means a tagged release in the published repository with documentation and tests only. It is not a third-party or professional security review, it does not claim the tool removes residual risk, and it is not a claim that the tool should be relied on for mainnet funds without the operator's own review. Evidence: durable-nonce tests, a documented library entry point, an updated POLICY.md, and a tagged v1.0 release with documentation and tests, all in the published repository.

4b. Maintenance — minimum 6 months
USD 750 in total, for six months of maintenance after the v1.0 tag, paid as six monthly milestones of USD 125. Maintenance covers responding to issues, fixing bugs, and publishing necessary fixes in the public repository. Each month is payable against evidence in that repository: at least one commit and/or one written issue response by the project during that month, visible on the commit history and the issue tracker. The Foundation can verify each month by reading those public records for the period. If a month has no such commit or issue response, that month's USD 125 is not payable until the evidence exists.

4c. User Adoption
USD 1,500, which is 25% of the USD 6,000 total requested. This portion is a target, not a forecast, and is paid only if the target below is met. If it is not met, this USD 1,500 is not paid.

Target (within 6 months of the v1.0 tag): at least one of the following is met:
- At least 3 public repositories not owned by solwhalelabs, and not belonging to the solwhalelabs GitHub organisation, that depend on Presigil (for example a package manifest or lockfile that names `presigil`, or an equivalent declared dependency visible in the source), or
- At least 3 issues or pull requests opened on https://github.com/solwhalelabs/presigil by GitHub accounts that are not solwhalelabs and are not members of the solwhalelabs GitHub organisation.

How the Foundation can verify: we will provide a list of the repository URLs, or the issue and pull-request URLs, at the end of the 6-month period. Dependency can be checked in each listed repository's manifest or lockfile at a stated commit. Issues and pull requests can be checked on the Presigil issue and pull-request lists, by author and by date after the v1.0 tag, excluding accounts in the solwhalelabs organisation. Current usage is 0 users and 0 sales; we are not stating that this target has been met, or that it will be met.

This grant would not pay for marketing, a token, a hosted paid product, or a professional security review.

Milestone Summary Table
Amounts sum to the Total Amount Requested above (USD 2,000 + USD 1,750 + USD 750 + USD 1,500 = USD 6,000).

# | Milestone / Deliverable | Success Criteria | Amount (USD)
1 | 4a Completed First Version, component 1 (already delivered): published MIT repository with POLICY.md, DEMO.md, REVIEW.md, the command-line tool, the TypeScript library entry, 19 offline tests, and the two documented devnet receipts | The repository at https://github.com/solwhalelabs/presigil (commit ee930ffe), those receipts in the tree, and `npm test` run offline from the published tree (19 tests) | $2,000
2 | 4a Completed First Version, component 2: durable-nonce support, documentation of the existing TypeScript library entry, and a stable v1.0 release (a tagged release with documentation and tests only) | Durable-nonce tests, a documented library entry point, an updated POLICY.md, and a tagged v1.0 release with documentation and tests, in the published repository. This v1.0 is not a third-party review and does not claim residual risk is removed. | $1,750
3 | 4b Maintenance, 6 months (six monthly milestones of $125) | For each month after the v1.0 tag: at least one commit and/or one written issue response in the public repository, verifiable on the commit history and the issue tracker. Paid $125 at the end of each month against that evidence. | $750
4 | 4c User adoption (25% of the total ask) | Paid only if, within 6 months of the v1.0 tag, the target in section 4c is met and is verifiable by the method stated there. Not paid if the target is not met. | $1,500
Total | | | $6,000

5. Acknowledgements

Confirm each requirement.

* [ Yes ] The project will release a published production version by the end of the grant agreement.
Yes. For this proposal, that means the stable v1.0 release in Milestone 2: a tagged release in the public repository, with documentation and tests only. It does not mean a third-party or professional security review has been done — we have had no professional security review yet, and we will keep that fact in the repository documentation. It does not claim the tool removes residual risk, and it is not a claim that the tool should be relied on for mainnet funds without the operator's own review.

* [ Yes ] The project will be completely public and open-source.
Yes. The project and every deliverable this grant would pay for would be published under the MIT licence in the public repository https://github.com/solwhalelabs/presigil. A later paid hosted service, if we ever offer one, is not part of this ask.

* [ Yes ] The team agrees to at least 6 months of maintenance.
Yes. See 4b: USD 750 over 6 months, USD 125 each month, paid against commits and issue responses in the public repository.

* [ Yes ] The team agrees to meet quantifiable user-adoption metrics.
Yes, as payment conditions, not as a forecast. The USD 1,500 adoption portion (25% of the total ask) is paid only if the targets in 4c are met and are verifiable as described there. If they are not met, that portion is not paid. See 4c.

Prepared by SolWhale Labs with AI-assisted review. We are not an independent audit firm.
