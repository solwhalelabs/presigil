#!/bin/sh
# Devnet demo. Builds two unsigned transactions from existing devnet accounts, then checks them.
# Nothing is signed or sent: the firewall only reads accounts and calls simulateTransaction.
set -u
cd "$(dirname "$0")/.."
mkdir -p demo/out
node src/cli.ts build-demo allow --out demo/out/allow.b64
node src/cli.ts build-demo deny --out demo/out/deny.b64
node src/cli.ts check --policy policies/demo-devnet.json --tx demo/out/allow.b64 \
  --intent "Pay invoice 1042: 10 RATCH" --out demo/out/allow.receipt.json "$@" > /dev/null
echo "allow case: exit $? ($(node -e "console.log(JSON.parse(require('fs').readFileSync('demo/out/allow.receipt.json')).decision)"))"
node src/cli.ts check --policy policies/demo-devnet.json --tx demo/out/deny.b64 \
  --intent "Pay the supplier 0.01 SOL" --out demo/out/deny.receipt.json "$@" > /dev/null
echo "deny case:  exit $? ($(node -e "console.log(JSON.parse(require('fs').readFileSync('demo/out/deny.receipt.json')).decision)"))"
echo "receipts: demo/out/allow.receipt.json demo/out/deny.receipt.json"
