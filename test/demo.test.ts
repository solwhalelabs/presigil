import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { VersionedTransaction } from '@solana/web3.js';
import { buildAllow, buildDeny } from '../demo/build.ts';
import { run, denies, tx } from './helpers.ts';

test('demo builders are deterministic and match the committed fixtures', () => {
  assert.equal(buildAllow(), tx('allow'));
  assert.equal(buildDeny(), tx('deny'));
});

test('ALLOW: Token-2022 TransferCheckedWithFee within policy', async () => {
  const r = await run('allow');
  assert.equal(r.decision, 'ALLOW');
  assert.equal(r.rules.filter((h: any) => h.result === 'deny').length, 0);
  assert.equal(r.simulation.ok, true);
  const t = r.outflow.token_transfers[0];
  assert.equal(t.name, 'TransferCheckedWithFee');
  assert.equal(t.amount, '10000000');
  assert.equal(t.transfer_fee, '200000'); // 2% of 10 RATCH
  assert.equal(t.recipient_gets, '9800000');
  // Receipt fields
  const msg = VersionedTransaction.deserialize(Buffer.from(tx('allow'), 'base64')).message.serialize();
  assert.equal(r.message_sha256, createHash('sha256').update(msg).digest('hex'));
  assert.equal(r.timestamp, '2026-11-30T12:00:00.000Z');
  assert.equal(r.signature, null);
  assert.match(r.receipt_sha256, /^[0-9a-f]{64}$/);
});

test('DENY: "0.01 SOL payment" that also hands over a delegate and close authority', async () => {
  const r = await run('deny');
  assert.equal(r.decision, 'DENY');
  assert.equal(r.simulation.ok, true, 'simulation alone would not stop this transaction');
  const auth = denies(r, 'PF-AUTH').map((h: any) => h.detail);
  assert.equal(auth.length, 2);
  assert.match(auth[0], /ApproveChecked in instruction 2/);
  assert.match(auth[1], /SetAuthority in instruction 3/);
  assert.equal(r.intent_as_described, null);
});
