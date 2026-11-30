import { createHash } from 'node:crypto';
import { AddressLookupTableAccount, PublicKey, VersionedTransaction } from '@solana/web3.js';
import {
  ExtensionType, calculateEpochFee, getExtensionTypes, getTransferFeeConfig, unpackAccount, unpackMint,
} from '@solana/spl-token';
import bs58 from 'bs58';
import { classify, classifyParsed, lookalike, type Classified, type Ix, SYSTEM, TOKEN, TOKEN_2022, ATA, COMPUTE_BUDGET, MEMO, MEMO_V1, UPGRADEABLE_LOADER, STAKE } from './programs.ts';
import { DEFAULT_DENY_EXTENSIONS, type Loaded } from './policy.ts';
import type { Rpc } from './rpc.ts';

export const VERSION = '0.1.0';
const DECODED = new Set([SYSTEM, TOKEN, TOKEN_2022, ATA, COMPUTE_BUDGET, MEMO, MEMO_V1, UPGRADEABLE_LOADER, STAKE]);
const ADDRESS_LOOKUP_TABLE_PROGRAM = 'AddressLookupTab1e1111111111111111111111111';

export interface RuleHit { id: string; result: 'pass' | 'deny'; detail: string }
export interface Options { now?: Date; intent?: string; network?: string; rpcHost?: string; prevReceiptSha256?: string }


const sha256 = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');
const b64 = (s: string) => Buffer.from(s, 'base64');

export const TOOL = 'presigil';

/** Recompute receipt_sha256 over a receipt as written (every field except receipt_sha256 itself). */
export function receiptHash(receipt: any): string {
  const { receipt_sha256: _omit, ...body } = receipt;
  return sha256(JSON.stringify(body));
}

async function accounts(rpc: Rpc, keys: string[]) {
  const out: Record<string, { owner: string; lamports: bigint; data: Buffer } | null> = {};
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100);
    const r = await rpc('getMultipleAccounts', [chunk, { encoding: 'base64', commitment: 'confirmed' }]);
    r.value.forEach((v: any, j: number) => {
      out[chunk[j]] = v ? { owner: v.owner, lamports: BigInt(v.lamports), data: b64(v.data[0]) } : null;
    });
  }
  return out;
}

function tokenAccount(addr: string, acc: { owner: string; data: Buffer; lamports: bigint } | null) {
  if (!acc || (acc.owner !== TOKEN && acc.owner !== TOKEN_2022)) return undefined;
  try {
    return unpackAccount(new PublicKey(addr), { data: acc.data, owner: new PublicKey(acc.owner), lamports: Number(acc.lamports), executable: false }, new PublicKey(acc.owner));
  } catch { return undefined; }
}

export async function evaluate(txBase64: string, loaded: Loaded, rpc: Rpc, opts: Options = {}) {
  const { policy, programs } = loaded;
  const hits: RuleHit[] = [];
  const deny = (id: string, detail: string) => hits.push({ id, result: 'deny', detail });
  const pass = (id: string, detail: string) => hits.push({ id, result: 'pass', detail });

  const raw = b64(txBase64);
  const tx = VersionedTransaction.deserialize(raw);
  const msg = tx.message;
  const messageBytes = msg.serialize();
  const staticKeys = msg.staticAccountKeys.map(k => k.toBase58());
  const nSigners = msg.header.numRequiredSignatures;
  const signers = staticKeys.slice(0, nSigners);
  const signerSet = new Set(signers);
  const alreadySigned = tx.signatures.some(s => s.some(b => b !== 0));
  // Canonical bytes: re-serialising must give exactly the input (no trailing or padded data).
  if (!Buffer.from(tx.serialize()).equals(raw)) {
    // Stop before any RPC call: the bytes a signer would see are ambiguous.
    deny('PF-PARSE', 'transaction bytes are not canonical (re-serialised bytes differ, e.g. trailing data)');
    const receipt: any = {
      receipt_version: 1, tool: `${TOOL} ${VERSION}`, decision: 'DENY', timestamp: (opts.now ?? new Date()).toISOString(),
      network: opts.network ?? 'devnet', rpc_host: opts.rpcHost, intent_as_described: opts.intent ?? null,
      message_sha256: null, transaction_sha256: sha256(raw), signature: null, policy_sha256: loaded.sha256, simulation: null, rules: hits,
      prev_receipt_sha256: opts.prevReceiptSha256 ?? null,
    };
    receipt.receipt_sha256 = sha256(JSON.stringify(receipt));
    return receipt;
  } else pass('PF-PARSE', `canonical ${msg.version === 'legacy' ? 'legacy' : 'v' + msg.version} message, ${raw.length} bytes`);
  // The check sits before signing; bytes that already carry a signature were approved somewhere else.
  if (alreadySigned) deny('PF-UNSIGNED', 'the transaction already carries a signature');
  else pass('PF-UNSIGNED', 'no signatures present');

  // Signers
  const badSigners = signers.filter(s => !policy.allowed_signers.includes(s));
  if (badSigners.length) deny('PF-SIGNER', `signer(s) not in allowed_signers: ${badSigners.join(', ')}`);
  else pass('PF-SIGNER', `fee payer ${signers[0]} and ${nSigners - 1} other signer(s) are listed`);

  // Address lookup tables: resolve from chain, fail closed if any cannot be read.
  const lookups = msg.addressTableLookups ?? [];
  const loadedW: string[] = [];
  const loadedR: string[] = [];
  const tables: { address: string; writable: number; readonly: number }[] = [];
  let altOk = true;
  if (lookups.length) {
    const accs = await accounts(rpc, lookups.map(l => l.accountKey.toBase58()));
    for (const l of lookups) {
      const addr = l.accountKey.toBase58();
      const a = accs[addr];
      if (!a || a.owner !== ADDRESS_LOOKUP_TABLE_PROGRAM) { altOk = false; deny('PF-ALT', `lookup table ${addr} missing or not owned by the lookup-table program`); continue; }
      const t = new AddressLookupTableAccount({ key: l.accountKey, state: AddressLookupTableAccount.deserialize(a.data) });
      for (const i of l.writableIndexes) { const k = t.state.addresses[i]; if (!k) { altOk = false; deny('PF-ALT', `${addr} has no index ${i}`); } else loadedW.push(k.toBase58()); }
      for (const i of l.readonlyIndexes) { const k = t.state.addresses[i]; if (!k) { altOk = false; deny('PF-ALT', `${addr} has no index ${i}`); } else loadedR.push(k.toBase58()); }
      tables.push({ address: addr, writable: l.writableIndexes.length, readonly: l.readonlyIndexes.length });
    }
    if (policy.allow_lookup_tables === false) { altOk = false; deny('PF-ALT', 'policy does not allow lookup tables'); }
  }
  if (altOk) pass('PF-ALT', lookups.length ? `${lookups.length} lookup table(s) resolved; their accounts are checked like any other` : 'no lookup tables');
  const allKeys = [...staticKeys, ...loadedW, ...loadedR];
  const writable = allKeys.filter((_, i) => msg.isAccountWritable(i));

  // Top-level instructions
  const ixs: Ix[] = msg.compiledInstructions.map((c, i) => ({
    programId: allKeys[c.programIdIndex], accounts: c.accountKeyIndexes.map(k => allKeys[k]), data: Uint8Array.from(c.data), inner: false, index: String(i),
  }));

  // Pre-state of every writable account (balances are compared with the simulated post-state).
  const pre = await accounts(rpc, writable);
  const epoch = BigInt((await rpc('getEpochInfo', [{ commitment: 'confirmed' }])).epoch);

  // Simulate the exact message. No signature check; the blockhash is replaced so old bytes still simulate.
  const sim = await rpc('simulateTransaction', [txBase64, {
    encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, innerInstructions: true, commitment: 'confirmed',
    accounts: { encoding: 'base64', addresses: writable },
  }]);
  const sv = sim.value;
  // Inner (CPI) instructions. Known programs come back jsonParsed; others as raw base58 data.
  const parsedInner = new Map<Ix, Classified>();
  for (const group of sv.innerInstructions ?? []) {
    const parent = ixs[group.index]?.programId;
    group.instructions.forEach((c: any, j: number) => {
      const index = `${group.index}.${j + 1}`;
      if (c.parsed !== undefined) {
        const ix: Ix = { programId: c.programId, accounts: [], data: new Uint8Array(), inner: true, parentProgramId: parent, index };
        ixs.push(ix);
        const t = typeof c.parsed === 'string' ? 'memo' : c.parsed.type;
        parsedInner.set(ix, classifyParsed(c.programId, t, c.parsed.info ?? {}, parent));
      } else {
        const programId = c.programId ?? allKeys[c.programIdIndex];
        const accs = (c.accounts ?? []).map((k: any) => (typeof k === 'number' ? allKeys[k] : k));
        ixs.push({ programId, accounts: accs, data: Uint8Array.from(bs58.decode(c.data ?? '')), inner: true, parentProgramId: parent, index });
      }
    });
  }
  const simOk = sv.err === null;
  if (simOk) pass('PF-SIM', `simulation succeeded at slot ${sim.context.slot} (${sv.unitsConsumed ?? '?'} compute units)`);
  else if (policy.require_simulation_success === false) pass('PF-SIM', `simulation failed (${JSON.stringify(sv.err)}) but policy does not require success`);
  else deny('PF-SIM', `simulation failed: ${JSON.stringify(sv.err)}`);

  // Classify every instruction, top level and CPI.
  const classified = ixs.map(ix => ({ ix, c: parsedInner.get(ix) ?? classify(ix) }));
  const unlisted = [...new Set(classified.filter(x => !programs.includes(x.ix.programId)).map(x => x.ix.programId))];
  if (unlisted.length) {
    for (const p of unlisted) {
      const where = classified.filter(x => x.ix.programId === p).map(x => x.ix.index).join(', ');
      const like = lookalike(p, programs);
      deny('PF-PROG', `program ${p} is not allowed (instruction ${where})` + (like && !/^1+$/.test(p.slice(-4)) ? `; it looks like allowed program ${like}` : ''));
    }
  } else pass('PF-PROG', `all ${new Set(ixs.map(i => i.programId)).size} program(s) are allowed, including CPIs`);

  const auth = classified.filter(x => x.c.category === 'authority');
  for (const x of auth) deny('PF-AUTH', `${x.c.name} in instruction ${x.ix.index}${x.ix.inner ? ' (inner CPI)' : ''} changes control of an account, mint, program or stake`);
  if (!auth.length) pass('PF-AUTH', 'no authority, delegate, mint, freeze, close, assign or upgrade instruction');

  const unknown = classified.filter(x => x.c.category === 'unknown' && DECODED.has(x.ix.programId));
  for (const x of unknown) deny('PF-IX', `unrecognised instruction ${x.c.name} on ${x.ix.programId} (instruction ${x.ix.index})`);
  if (!unknown.length) pass('PF-IX', 'every instruction on a known program was recognised');

  // Post-state from simulation
  const post: Record<string, { owner: string; lamports: bigint; data: Buffer } | null> = {};
  (sv.accounts ?? []).forEach((v: any, i: number) => { post[writable[i]] = v ? { owner: v.owner, lamports: BigInt(v.lamports), data: b64(v.data[0]) } : null; });

  // Mints involved: from transfers and from every writable token account.
  const mintOf: Record<string, string> = {};
  const ownerOf: Record<string, string> = {};
  for (const k of writable) {
    const ta = tokenAccount(k, pre[k]);
    if (ta) { mintOf[k] = ta.mint.toBase58(); ownerOf[k] = ta.owner.toBase58(); }
  }
  const transfers = classified.filter(x => x.c.category === 'transfer');
  const mints = [...new Set([...Object.values(mintOf), ...transfers.map(x => x.c.mint).filter(Boolean) as string[]])];
  const mintAcc = await accounts(rpc, mints);
  const mintInfo: Record<string, any> = {};
  for (const m of mints) {
    const a = mintAcc[m];
    if (!a) continue;
    const mi = unpackMint(new PublicKey(m), { data: a.data, owner: new PublicKey(a.owner), lamports: Number(a.lamports), executable: false }, new PublicKey(a.owner));
    const ext = getExtensionTypes(mi.tlvData).map(e => ExtensionType[e]);
    mintInfo[m] = { info: mi, ext, fee: getTransferFeeConfig(mi) };
  }

  // SOL outflow: the larger of declared transfers and the simulated balance drop of signer wallets.
  let solStatic = 0n;
  for (const x of transfers) if (x.c.asset === 'SOL' && x.c.from && signerSet.has(x.c.from)) solStatic += x.c.amount ?? 0n;
  let solObserved = 0n;
  for (const s of signers) {
    if (pre[s] && post[s] && pre[s]!.lamports > post[s]!.lamports) solObserved += pre[s]!.lamports - post[s]!.lamports;
  }
  const solOut = solStatic > solObserved ? solStatic : solObserved;
  const solCap = BigInt(policy.max_sol_outflow_lamports);
  if (solOut > solCap) deny('PF-OUT-SOL', `SOL outflow ${solOut} lamports exceeds cap ${solCap}`);
  else pass('PF-OUT-SOL', `SOL outflow ${solOut} lamports (declared ${solStatic}, simulated ${solObserved}, network fee included) within cap ${solCap}`);

  // Token outflow per mint, counted gross (the transfer fee is part of what leaves the sender).
  const tokenRows: any[] = [];
  const perMint: Record<string, { declared: bigint; observed: bigint; fee: bigint }> = {};
  for (const x of transfers) {
    if (x.c.asset !== 'token' || !x.c.from) continue;
    const srcOwner = ownerOf[x.c.from];
    if (!(srcOwner && signerSet.has(srcOwner)) && !(x.c.authority && signerSet.has(x.c.authority))) continue;
    const mint = x.c.mint ?? mintOf[x.c.from];
    const amount = x.c.amount ?? 0n;
    const fc = mint ? mintInfo[mint]?.fee : undefined;
    const fee = fc ? calculateEpochFee(fc, epoch, amount) : 0n;
    if (x.c.declaredFee !== undefined && x.c.declaredFee !== fee) deny('PF-FEE', `instruction ${x.ix.index} declares fee ${x.c.declaredFee} but the mint's fee for epoch ${epoch} is ${fee}`);
    const row = { instruction: x.ix.index, name: x.c.name, mint, from: x.c.from, to: x.c.to, amount: String(amount), transfer_fee: String(fee), recipient_gets: String(amount - fee) };
    tokenRows.push(row);
    const pm = (perMint[mint ?? '?'] ??= { declared: 0n, observed: 0n, fee: 0n });
    pm.declared += amount; pm.fee += fee;
  }
  for (const k of writable) {
    const owner = ownerOf[k];
    if (!owner || !signerSet.has(owner)) continue;
    const before = tokenAccount(k, pre[k]);
    const after = post[k] ? tokenAccount(k, post[k]) : undefined;
    const drop = before && after && before.amount > after.amount ? before.amount - after.amount : (before && !after && post[k] === null ? before.amount : 0n);
    if (drop > 0n) (perMint[mintOf[k]] ??= { declared: 0n, observed: 0n, fee: 0n }).observed += drop;
  }
  let tokenDeny = false;
  for (const [mint, v] of Object.entries(perMint)) {
    const out = v.declared > v.observed ? v.declared : v.observed;
    if (out === 0n) continue;
    const rule = policy.mints[mint];
    if (!rule) { tokenDeny = true; deny('PF-OUT-TOKEN', `outflow of ${out} raw units of mint ${mint}, which is not listed in the policy`); continue; }
    const cap = BigInt(rule.max_outflow);
    if (out > cap) { tokenDeny = true; deny('PF-OUT-TOKEN', `mint ${mint}: outflow ${out} (fee ${v.fee}) exceeds cap ${cap}`); }
    else pass('PF-OUT-TOKEN', `mint ${mint}: outflow ${out} raw units, of which transfer fee ${v.fee}, recipient gets ${out - v.fee}; simulated drop ${v.observed}; cap ${cap}`);
    if (v.observed > v.declared) { tokenDeny = true; deny('PF-OUT-TOKEN', `mint ${mint}: simulated balance drop ${v.observed} is larger than the declared transfers ${v.declared}`); }
  }
  if (!Object.keys(perMint).length && !tokenDeny) pass('PF-OUT-TOKEN', 'no token outflow');

  // Fee level and risky extensions of every mint the transaction touches.
  const denyExt = policy.deny_mint_extensions ?? DEFAULT_DENY_EXTENSIONS;
  for (const m of mints) {
    const mi = mintInfo[m];
    if (!mi) continue;
    const bad = mi.ext.filter((e: string) => denyExt.includes(e));
    if (bad.length) deny('PF-EXT', `mint ${m} has extension(s) ${bad.join(', ')}`);
    if (mi.fee && perMint[m]) {
      const maxBps = policy.mints[m]?.max_fee_bps ?? 0;
      const older = mi.fee.olderTransferFee.transferFeeBasisPoints, newer = mi.fee.newerTransferFee.transferFeeBasisPoints;
      if (older > maxBps || newer > maxBps) deny('PF-FEE', `mint ${m} transfer fee ${older} bps (scheduled ${newer} bps from epoch ${mi.fee.newerTransferFee.epoch}) exceeds policy ${maxBps} bps`);
      else pass('PF-FEE', `mint ${m} transfer fee ${older} bps (scheduled ${newer} bps) within policy ${maxBps} bps`);
    }
  }
  if (!hits.some(h => h.id === 'PF-EXT')) pass('PF-EXT', `no mint uses a denied extension (${denyExt.join(', ')})`);

  // Recipients
  if (policy.allowed_recipients) {
    const bad: string[] = [];
    for (const x of transfers) {
      if (!x.c.to) continue;
      const who = x.c.asset === 'SOL' ? x.c.to : (ownerOf[x.c.to] ?? x.c.to);
      if (!policy.allowed_recipients.includes(who)) bad.push(`${who} (instruction ${x.ix.index})`);
    }
    if (bad.length) deny('PF-RECIP', `recipient(s) not in allowed_recipients: ${bad.join(', ')}`);
    else pass('PF-RECIP', 'every recipient is listed');
  }

  const decision = hits.some(h => h.result === 'deny') ? 'DENY' : 'ALLOW';
  const receipt: any = {
    receipt_version: 1,
    tool: `${TOOL} ${VERSION}`,
    decision,
    timestamp: (opts.now ?? new Date()).toISOString(),
    network: opts.network ?? 'devnet',
    rpc_host: opts.rpcHost,
    intent_as_described: opts.intent ?? null,
    intent_note: 'The description is recorded for the log only. The decision comes from the transaction bytes.',
    message_sha256: sha256(messageBytes),
    transaction_sha256: sha256(raw),
    signature: null,
    signature_note: 'presigil never signs, so there is no transaction signature; message_sha256 identifies the bytes to be signed',
    policy_sha256: loaded.sha256,
    simulation: {
      ok: simOk, err: sv.err, slot: sim.context.slot, units_consumed: sv.unitsConsumed ?? null,
      sig_verify: false, replace_recent_blockhash: true, logs_tail: (sv.logs ?? []).slice(-8),
    },
    transaction: {
      version: msg.version, fee_payer: signers[0], signers, lookup_tables: tables,
      instructions: classified.map(x => ({ index: x.ix.index, program: x.ix.programId, name: x.c.name, category: x.c.category, inner: x.ix.inner })),
    },
    outflow: { sol_lamports: String(solOut), token_transfers: tokenRows },
    rules: hits,
    prev_receipt_sha256: opts.prevReceiptSha256 ?? null,
  };
  receipt.receipt_sha256 = sha256(JSON.stringify(receipt));
  return receipt;
}
