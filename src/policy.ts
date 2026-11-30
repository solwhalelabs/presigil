import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ALIASES } from './programs.ts';

// Policy file (JSON). Unknown keys are rejected so a typo cannot silently weaken a rule.
export interface MintRule {
  max_outflow: string; // raw units, per transaction, counted before the transfer fee is taken (what leaves the sender)
  max_fee_bps?: number; // deny if the current or scheduled transfer fee is higher (default 0 = no fee allowed)
}
export interface Policy {
  version: 1;
  allowed_programs: string[]; // IDs or aliases: system, token, token-2022, associated-token, compute-budget, memo, memo-v1
  allowed_signers: string[]; // fee payer and every required signer must be listed
  allowed_recipients?: string[]; // wallet owners (SOL destinations, token-account owners); omit to allow any
  max_sol_outflow_lamports: string; // includes the network fee seen in simulation
  mints: Record<string, MintRule>; // token outflow is denied for any mint not listed
  deny_mint_extensions?: string[]; // spl-token ExtensionType names; default DEFAULT_DENY_EXTENSIONS
  allow_lookup_tables?: boolean; // default true; tables are always resolved and listed in the receipt
  require_simulation_success?: boolean; // default true
}

const KEYS = new Set(['version', 'allowed_programs', 'allowed_signers', 'allowed_recipients', 'max_sol_outflow_lamports',
  'mints', 'deny_mint_extensions', 'allow_lookup_tables', 'require_simulation_success', '$comment']);
const MINT_KEYS = new Set(['max_outflow', 'max_fee_bps']);
export const DEFAULT_DENY_EXTENSIONS = ['TransferHook', 'PermanentDelegate', 'PausableConfig', 'ConfidentialTransferMint', 'DefaultAccountState'];

export interface Loaded {
  policy: Policy;
  programs: string[];
  sha256: string;
}

export function parsePolicy(text: string): Loaded {
  const p = JSON.parse(text);
  for (const k of Object.keys(p)) if (!KEYS.has(k)) throw new Error(`policy: unknown key "${k}"`);
  if (p.version !== 1) throw new Error('policy: version must be 1');
  for (const k of ['allowed_programs', 'allowed_signers']) {
    if (!Array.isArray(p[k]) || p[k].length === 0) throw new Error(`policy: ${k} must be a non-empty list`);
  }
  if (typeof p.max_sol_outflow_lamports !== 'string' || !/^\d+$/.test(p.max_sol_outflow_lamports)) {
    throw new Error('policy: max_sol_outflow_lamports must be a decimal string');
  }
  if (typeof p.mints !== 'object' || p.mints === null) throw new Error('policy: mints must be an object (may be empty)');
  for (const [m, r] of Object.entries<any>(p.mints)) {
    for (const k of Object.keys(r)) if (!MINT_KEYS.has(k)) throw new Error(`policy: mints.${m}: unknown key "${k}"`);
    if (typeof r.max_outflow !== 'string' || !/^\d+$/.test(r.max_outflow)) throw new Error(`policy: mints.${m}.max_outflow must be a decimal string`);
  }
  const programs = p.allowed_programs.map((x: string) => ALIASES[x] ?? x);
  return { policy: p, programs, sha256: createHash('sha256').update(text).digest('hex') };
}

export function loadPolicy(path: string): Loaded {
  return parsePolicy(readFileSync(path, 'utf8'));
}
