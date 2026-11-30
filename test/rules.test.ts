import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PublicKey } from '@solana/web3.js';
import { AuthorityType, TOKEN_2022_PROGRAM_ID, createSetAuthorityInstruction, createTransferCheckedWithFeeInstruction } from '@solana/spl-token';
import { SystemProgram } from '@solana/web3.js';
import { classify, lookalike, TOKEN, TOKEN_2022, SYSTEM, UPGRADEABLE_LOADER, ATA } from '../src/programs.ts';
import { parsePolicy } from '../src/policy.ts';
import { ALLOWED } from '../src/rpc.ts';
import { run, denies, rpcFor, policyWith, simKey } from './helpers.ts';

const K = (n: number) => new PublicKey(new Uint8Array(32).fill(n));
const ixOf = (i: any, extra: any = {}) => ({ programId: i.programId.toBase58(), accounts: i.keys.map((k: any) => k.pubkey.toBase58()), data: Uint8Array.from(i.data), inner: false, index: '0', ...extra });

test('classify: Token-2022 TransferCheckedWithFee amounts', () => {
  const c = classify(ixOf(createTransferCheckedWithFeeInstruction(K(1), K(2), K(3), K(4), 1234n, 6, 25n, [], TOKEN_2022_PROGRAM_ID)));
  assert.equal(c.category, 'transfer');
  assert.equal(c.amount, 1234n);
  assert.equal(c.declaredFee, 25n);
  assert.equal(c.mint, K(2).toBase58());
});

test('classify: authority changes on Token, Token-2022, System and the upgradeable loader', () => {
  for (const pid of [TOKEN, TOKEN_2022]) {
    const c = classify(ixOf(createSetAuthorityInstruction(K(1), K(2), AuthorityType.AccountOwner, K(3), [], new PublicKey(pid))));
    assert.equal(c.category, 'authority');
  }
  assert.equal(classify(ixOf(SystemProgram.assign({ accountPubkey: K(1), programId: K(9) }))).category, 'authority');
  // Assign inside an ATA-create CPI is expected.
  assert.equal(classify(ixOf(SystemProgram.assign({ accountPubkey: K(1), programId: K(9) }), { inner: true, parentProgramId: ATA })).category, 'benign');
  const loaderSetAuth = { programId: UPGRADEABLE_LOADER, accounts: [], data: Uint8Array.from([4, 0, 0, 0]), inner: false, index: '0' };
  assert.equal(classify(loaderSetAuth).category, 'authority');
  // Token-2022 SetTransferFee (26/5) and extension admin (e.g. 36 TransferHook) are control changes.
  assert.equal(classify({ programId: TOKEN_2022, accounts: [], data: Uint8Array.from([26, 5]), inner: false, index: '0' }).category, 'authority');
  assert.equal(classify({ programId: TOKEN_2022, accounts: [], data: Uint8Array.from([36, 1]), inner: false, index: '0' }).category, 'authority');
  assert.equal(classify({ programId: SYSTEM, accounts: [], data: Uint8Array.from([99, 0, 0, 0]), inner: false, index: '0' }).category, 'unknown');
});

test('lookalike program IDs are flagged', () => {
  assert.equal(lookalike('Tokenz1111111111111111111111111111111111uEb', [TOKEN_2022]), TOKEN_2022);
  assert.equal(lookalike('9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin', [TOKEN_2022]), undefined);
});

test('policy: unknown keys and bad caps are rejected', () => {
  const base = { version: 1, allowed_programs: ['system'], allowed_signers: ['x'], max_sol_outflow_lamports: '1', mints: {} };
  assert.doesNotThrow(() => parsePolicy(JSON.stringify(base)));
  assert.throws(() => parsePolicy(JSON.stringify({ ...base, allow_everything: true })), /unknown key/);
  assert.throws(() => parsePolicy(JSON.stringify({ ...base, max_sol_outflow_lamports: 1 })), /decimal string/);
  assert.throws(() => parsePolicy(JSON.stringify({ ...base, allowed_programs: [] })), /non-empty/);
});

test('cap: token outflow above the cap is denied (fee counted in the gross amount)', async () => {
  const p = policyWith(p => { p.mints['3HPn55C7cGVprXCZ6hu9qV8dQQ3m7C2qEvh5xRqKWTwR'].max_outflow = '9999999'; });
  const r = await run('allow', p);
  assert.equal(r.decision, 'DENY');
  assert.match(denies(r, 'PF-OUT-TOKEN')[0].detail, /outflow 10000000 \(fee 200000\) exceeds cap 9999999/);
});

test('fee: a mint whose transfer fee is above policy is denied', async () => {
  const p = policyWith(p => { p.mints['3HPn55C7cGVprXCZ6hu9qV8dQQ3m7C2qEvh5xRqKWTwR'].max_fee_bps = 100; });
  const r = await run('allow', p);
  assert.equal(r.decision, 'DENY');
  assert.match(denies(r, 'PF-FEE')[0].detail, /200 bps/);
});

test('unlisted mint, program, signer and recipient are denied', async () => {
  assert.equal(denies(await run('allow', policyWith(p => { p.mints = {}; })), 'PF-OUT-TOKEN').length, 1);
  assert.equal(denies(await run('allow', policyWith(p => { p.allowed_programs = ['system', 'memo']; })), 'PF-PROG').length, 1);
  assert.equal(denies(await run('allow', policyWith(p => { p.allowed_signers = ['11111111111111111111111111111112']; })), 'PF-SIGNER').length, 1);
  assert.equal(denies(await run('allow', policyWith(p => { p.allowed_recipients = ['11111111111111111111111111111112']; })), 'PF-RECIP').length, 1);
});

test('simulation failure is denied', async () => {
  const rpc = rpcFor('allow', fx => { fx[simKey(fx)].value.err = { InstructionError: [1, 'Custom: 1'] }; });
  const r = await run('allow', undefined, rpc);
  assert.equal(r.decision, 'DENY');
  assert.equal(denies(r, 'PF-SIM').length, 1);
});

test('ATA creation: CPIs are decoded and expected setup steps pass', async () => {
  const p = policyWith(() => {}, new URL('./fixtures/ata-policy.json', import.meta.url).pathname);
  const r = await run('ata', p);
  assert.equal(r.decision, 'ALLOW');
  assert.ok(r.transaction.instructions.filter((i: any) => i.inner).length >= 3);
  assert.ok(BigInt(r.outflow.sol_lamports) > 0n, 'rent paid through a CPI is counted from the simulated balance');
});

test('hidden CPI: an authority change inside an inner instruction is denied (synthetic, edited fixture)', async () => {
  const p = policyWith(() => {}, new URL('./fixtures/ata-policy.json', import.meta.url).pathname);
  const rpc = rpcFor('ata', fx => {
    fx[simKey(fx)].value.innerInstructions[0].instructions.push({
      parsed: { info: { account: 'PcDpZq7qGQNF8uW8bWg44QfoC8zZxzZ7c9eFUm2pWNZ', authorityType: 'accountOwner', newAuthority: 'x' }, type: 'setAuthority' },
      program: 'spl-token', programId: TOKEN_2022, stackHeight: 2,
    });
  });
  const r = await run('ata', p, rpc);
  assert.equal(r.decision, 'DENY');
  assert.match(denies(r, 'PF-AUTH')[0].detail, /setAuthority in instruction 0\.5 \(inner CPI\)/);
});

test('hidden CPI into an unlisted look-alike program is denied (synthetic, edited fixture)', async () => {
  const p = policyWith(() => {}, new URL('./fixtures/ata-policy.json', import.meta.url).pathname);
  const fake = 'Tokenz1111111111111111111111111111111111uEb';
  const rpc = rpcFor('ata', fx => {
    fx[simKey(fx)].value.innerInstructions[0].instructions.push({ programId: fake, accounts: [], data: '', stackHeight: 2 });
  });
  const r = await run('ata', p, rpc);
  assert.equal(r.decision, 'DENY');
  assert.match(denies(r, 'PF-PROG')[0].detail, /looks like allowed program TokenzQd/);
});

test('guard: no signing, sending or key handling in the source', () => {
  assert.deepEqual([...ALLOWED].sort(), ['getAccountInfo', 'getAddressLookupTable', 'getEpochInfo', 'getMultipleAccounts', 'simulateTransaction']);
  const bad = /sendTransaction|sendRawTransaction|requestAirdrop|Keypair|secretKey|\.sign\(|signTransaction|nacl/;
  for (const dir of ['../src/', '../demo/']) {
    for (const f of readdirSync(new URL(dir, import.meta.url))) {
      if (!f.endsWith('.ts')) continue;
      const text = readFileSync(new URL(dir + f, import.meta.url), 'utf8');
      assert.equal(bad.test(text), false, `${dir}${f} must not sign, send or hold keys`);
    }
  }
});

test('already-signed or non-canonical bytes are denied', async () => {
  const { tx: t } = await import('./helpers.ts');
  const { evaluate } = await import('../src/firewall.ts');
  const { loadPolicy } = await import('../src/policy.ts');
  const signed = Buffer.from(t('allow'), 'base64');
  signed[1] = 7; // first signature byte
  const r1 = await evaluate(signed.toString('base64'), loadPolicy(new URL('../policies/demo-devnet.json', import.meta.url).pathname), rpcFor('allow', fx => {
    // re-key the simulate entry for the edited bytes
    const k = simKey(fx); const v = fx[k]; delete fx[k];
    fx[k.replace(t('allow'), signed.toString('base64'))] = v;
  }));
  assert.equal(denies(r1, 'PF-UNSIGNED').length, 1);
  const padded = Buffer.concat([Buffer.from(t('allow'), 'base64'), Buffer.from([0])]).toString('base64');
  // web3.js accepts trailing bytes when parsing; the firewall must not.
  const r2 = await evaluate(padded, loadPolicy(new URL('../policies/demo-devnet.json', import.meta.url).pathname), async () => { throw new Error('no RPC call expected'); });
  assert.equal(r2.decision, 'DENY');
  assert.equal(denies(r2, 'PF-PARSE').length, 1);
});
