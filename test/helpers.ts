import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluate } from '../src/firewall.ts';
import { loadPolicy, parsePolicy } from '../src/policy.ts';
import { replayRpc } from '../src/rpc.ts';

export const FX = new URL('./fixtures/', import.meta.url).pathname;
export const POLICY = new URL('../policies/demo-devnet.json', import.meta.url).pathname;
export const NOW = new Date('2026-11-30T12:00:00Z');

export const tx = (name: string) => readFileSync(join(FX, name + '.b64'), 'utf8').trim();

// Replay a recorded fixture, optionally edited (edit gets the parsed fixture object).
export function rpcFor(name: string, edit?: (fx: Record<string, any>) => void) {
  const path = join(FX, name + '.rpc.json');
  if (!edit) return replayRpc(path);
  const fx = JSON.parse(readFileSync(path, 'utf8'));
  edit(fx);
  const tmp = join(mkdtempSync(join(tmpdir(), 'presigil-')), 'fx.json');
  writeFileSync(tmp, JSON.stringify(fx));
  return replayRpc(tmp);
}

export function policyWith(patch: (p: any) => void, base = POLICY) {
  const p = JSON.parse(readFileSync(base, 'utf8'));
  patch(p);
  return parsePolicy(JSON.stringify(p));
}

export const run = (name: string, policy = loadPolicy(POLICY), rpc = rpcFor(name)) => evaluate(tx(name), policy, rpc, { now: NOW, rpcHost: 'api.devnet.solana.com' });
export const denies = (r: any, id: string) => r.rules.filter((h: any) => h.id === id && h.result === 'deny');
export const simKey = (fx: Record<string, any>) => Object.keys(fx).find(k => k.includes('simulateTransaction'))!;
