import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluate, receiptHash, TOOL, VERSION } from '../src/firewall.ts';
import { loadPolicy } from '../src/policy.ts';
import { run, tx, rpcFor, POLICY, NOW, FX } from './helpers.ts';

test('receipt names the tool and its hash recomputes after a JSON round trip', async () => {
  const r = await run('allow');
  assert.equal(r.tool, `${TOOL} ${VERSION}`);
  assert.equal(r.prev_receipt_sha256, null);
  assert.equal(receiptHash(JSON.parse(JSON.stringify(r))), r.receipt_sha256);
});

test('prev_receipt_sha256 links a receipt to the one before it', async () => {
  const first = await run('allow');
  const second = await evaluate(tx('deny'), loadPolicy(POLICY), rpcFor('deny'), { now: NOW, prevReceiptSha256: first.receipt_sha256 });
  assert.equal(second.prev_receipt_sha256, first.receipt_sha256);
  assert.equal(receiptHash(second), second.receipt_sha256);
});

test('CLI --prev-receipt refuses an edited receipt and links an intact one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'presigil-'));
  const cli = new URL('../src/cli.ts', import.meta.url).pathname;
  const base = ['check', '--policy', POLICY, '--tx', join(FX, 'allow.b64'), '--now', NOW.toISOString()];
  const first = join(dir, 'a.json');
  execFileSync('node', [cli, ...base, '--replay', join(FX, 'allow.rpc.json'), '--out', first], { stdio: 'pipe' });
  const a = JSON.parse(readFileSync(first, 'utf8'));
  const out = execFileSync('node', [cli, ...base, '--replay', join(FX, 'allow.rpc.json'), '--prev-receipt', first], { stdio: 'pipe' }).toString();
  assert.equal(JSON.parse(out).prev_receipt_sha256, a.receipt_sha256);
  const edited = join(dir, 'edited.json');
  writeFileSync(edited, JSON.stringify({ ...a, decision: 'DENY' }));
  assert.throws(() => execFileSync('node', [cli, ...base, '--replay', join(FX, 'allow.rpc.json'), '--prev-receipt', edited], { stdio: 'pipe' }),
    (e: any) => e.status === 1 && /does not match/.test(e.stderr.toString()));
});
