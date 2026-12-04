import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, receiptHash, TOOL, VERSION } from '../src/firewall.ts';
import { loadPolicy } from '../src/policy.ts';
import { run, tx, rpcFor, POLICY, NOW, FX } from './helpers.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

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

const replayCheck = [
  'check', '--policy', POLICY, '--tx', join(FX, 'allow.b64'),
  '--replay', join(FX, 'allow.rpc.json'),
];

for (const [flags, intent] of [
  [['--intent', '-- scheduled payout'], '-- scheduled payout'],
  [['--intent=--out'], '--out'],
  [['--intent=reason=a=b'], 'reason=a=b'],
  [['--intent', ''], ''],
  [['--intent='], ''],
] as const) {
  test(`CLI preserves the intent from ${flags.join(' ')} in a replay receipt`, () => {
    const result = spawnSync(process.execPath, [cli, ...replayCheck, ...flags], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.decision, 'ALLOW');
    assert.equal(receipt.intent_as_described, intent);
  });
}

for (const [flags, message] of [
  [['--polcy', POLICY], 'unknown option --polcy'],
  [['--polcy=example'], 'unknown option --polcy=example'],
  [['--out'], '--out needs a value'],
  [['--out', ''], '--out needs a value'],
  [['--out='], '--out needs a value'],
  [['--out', '--intent=scheduled payout'], '--out needs a value'],
  [['--intent', '--now=2026-11-30 12:00:00Z'], '--intent needs a value'],
  [['--intent', '--polcy=some path'], '--intent needs a value'],
  [['--polcy=some path'], 'unknown option --polcy=some path'],
  [['--rpc'], '--rpc needs a value'],
  [['--out', '--now', NOW.toISOString()], '--out needs a value'],
  [['--now', 'garbage'], '--now must be an ISO date'],
] as const) {
  test(`CLI rejects ${JSON.stringify(flags)}`, (t) => {
    // A regression may treat an option token as the output filename.
    const cwd = mkdtempSync(join(tmpdir(), 'presigil-args-'));
    t.after(() => rmSync(cwd, { recursive: true }));
    const result = spawnSync(process.execPath, [cli, ...replayCheck, ...flags], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr.trimEnd().split('\n').at(-1), `presigil: error: ${message}`);
  });
}

test('CLI --version prints the version and exits successfully', () => {
  const result = spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `presigil ${VERSION}\n`);
});
