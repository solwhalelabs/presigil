# Presigil for Mobile Wallet Adapter: scope of work

By SolWhale Labs. Contact: hello@solwhalelabs.com

Presigil for Mobile Wallet Adapter: a pre-sign policy check for transactions that dapps send to Solana mobile wallets.

On Solana Mobile, a dapp hands unsigned transactions to the wallet through Mobile Wallet Adapter (MWA), and the user approves on a small screen that shows little of what the bytes actually do. Presigil already checks the exact unsigned wire bytes against an operator-written policy and returns ALLOW or DENY with a hashed JSON receipt. It never holds keys and never signs. Today it runs as a Node CLI and library on devnet. This grant brings that check to the mobile signing path.

Deliverables (new work, not yet built):
1. MWA payload adapter: a TypeScript module that takes the base64 payloads of an MWA signTransactions or signAndSendTransactions request and runs the Presigil check on each, returning the decision and receipt before the request reaches the user's approval screen.
2. React Native build of the check core: the policy engine packaged to run inside a React Native wallet or dapp, without Node-only APIs.
3. Reference Android demo on devnet: a small app that sends two devnet transactions through MWA, one allowed and one denied (an unexpected token approval to an outside delegate), with the receipt shown on screen.
4. Test vectors and docs: recorded devnet MWA requests as offline tests, plus an integration guide for wallet and dapp developers.

Impact: wallet and dapp teams on Solana Mobile get an open-source (MIT), self-hosted way to check for authority changes, unknown programs, unlimited approvals and outflow above set caps, and deny them by policy, before the user is asked to sign. Devnet only during the grant; no mainnet claims.

## Timeline

About 8 weeks from start to completion.
- Weeks 1-2: MWA payload adapter and offline tests from recorded devnet requests.
- Weeks 3-5: React Native build of the check core.
- Weeks 6-7: reference Android demo on devnet.
- Week 8: integration guide, tagged release and a write-up.
After that we plan to maintain it and answer issues from wallet and dapp teams.

## Budget

Requested: USD 5,000 equivalent, paid in crypto.
- Adapter and tests: USD 1,250
- React Native build: USD 1,750
- Android devnet demo: USD 1,250
- Docs, release and write-up: USD 750
