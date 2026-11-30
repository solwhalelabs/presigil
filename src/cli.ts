#!/usr/bin/env node
// presigil: pre-sign policy check for Solana transactions. Inspects and simulates; never signs or sends.
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluate, receiptHash, VERSION } from './firewall.ts';
import { loadPolicy } from './policy.ts';
import { httpRpc, recordingRpc, replayRpc } from './rpc.ts';
import { buildAllow, buildAtaCreate, buildDeny } from '../demo/build.ts';

const USAGE = `presigil ${VERSION}: pre-sign policy check for Solana transactions (never signs or sends)
  presigil check --policy FILE --tx FILE|BASE64 [--intent TEXT] [--rpc URL] [--out FILE] [--prev-receipt FILE]
                 [--record FILE | --replay FILE] [--now ISO]
  presigil build-demo allow|deny|ata [--out FILE]
--prev-receipt links the new receipt to an earlier one: its receipt_sha256 is recomputed, then stored as prev_receipt_sha256.
Exit codes: 0 ALLOW, 3 DENY, 1 error. Default RPC: https://api.devnet.solana.com`;

function args(argv: string[]) {
  const o: Record<string, string> = {}; const pos: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { o[argv[i].slice(2)] = argv[i + 1]; i++; } else pos.push(argv[i]);
  }
  return { o, pos };
}

async function main() {
  const { o, pos } = args(process.argv.slice(2));
  if (pos[0] === 'build-demo') {
    const tx = pos[1] === 'allow' ? buildAllow() : pos[1] === 'deny' ? buildDeny() : pos[1] === 'ata' ? buildAtaCreate() : null;
    if (!tx) throw new Error('build-demo needs allow or deny');
    if (o.out) writeFileSync(o.out, tx + '\n'); else console.log(tx);
    return 0;
  }
  if (pos[0] !== 'check' || !o.policy || !o.tx) { console.error(USAGE); return 1; }
  const tx = /^[A-Za-z0-9+/=]+$/.test(o.tx) && o.tx.length > 100 ? o.tx : readFileSync(o.tx, 'utf8').trim();
  const url = o.rpc ?? 'https://api.devnet.solana.com';
  const live = o.replay ? replayRpc(o.replay) : httpRpc(url);
  const rpc = o.record ? recordingRpc(live, o.record) : live;
  let prevReceiptSha256: string | undefined;
  if (o['prev-receipt']) {
    const prev = JSON.parse(readFileSync(o['prev-receipt'], 'utf8'));
    if (typeof prev.receipt_sha256 !== 'string' || receiptHash(prev) !== prev.receipt_sha256) throw new Error('--prev-receipt: receipt_sha256 does not match the receipt contents');
    prevReceiptSha256 = prev.receipt_sha256;
  }
  const receipt = await evaluate(tx, loadPolicy(o.policy), rpc, {
    intent: o.intent, prevReceiptSha256, now: o.now ? new Date(o.now) : undefined, rpcHost: new URL(url).hostname,
  });
  if (o.record) (rpc as any).save();
  const text = JSON.stringify(receipt, null, 2);
  if (o.out) writeFileSync(o.out, text + '\n');
  console.log(text);
  return receipt.decision === 'ALLOW' ? 0 : 3;
}

main().then(c => process.exit(c), e => { console.error('presigil: error: ' + (e?.message ?? e)); process.exit(1); });
