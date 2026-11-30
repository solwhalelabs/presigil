// Well-known program IDs and instruction classification.
// Every instruction (top level or inner CPI) is classified from its raw bytes.

export const SYSTEM = '11111111111111111111111111111111';
export const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
export const COMPUTE_BUDGET = 'ComputeBudget111111111111111111111111111111';
export const MEMO = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
export const MEMO_V1 = 'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo';
export const UPGRADEABLE_LOADER = 'BPFLoaderUpgradeab1e11111111111111111111111';
export const STAKE = 'Stake11111111111111111111111111111111111111';

export const ALIASES: Record<string, string> = {
  system: SYSTEM,
  token: TOKEN,
  'token-2022': TOKEN_2022,
  'associated-token': ATA,
  'compute-budget': COMPUTE_BUDGET,
  memo: MEMO,
  'memo-v1': MEMO_V1,
};

// What an instruction does, as far as the policy cares.
//   transfer  : moves value; amounts are counted against outflow caps
//   authority : changes who controls an account, mint, program or stake (always denied by default)
//   benign    : no value or control change (compute budget, memo, ATA create, revoke, ...)
//   unknown   : anything not recognised; fail closed
export type Category = 'transfer' | 'authority' | 'benign' | 'unknown';

export interface Ix {
  programId: string;
  accounts: string[]; // resolved account addresses, in instruction order
  data: Uint8Array;
  inner: boolean; // true when seen as a CPI in simulation
  parentProgramId?: string; // top-level program for inner instructions
  index: string; // "2" for top level, "2.1" for the first CPI under instruction 2
}

export interface Classified {
  category: Category;
  name: string;
  // For transfers:
  asset?: 'SOL' | 'token';
  from?: string; // SOL: source wallet; token: source token account
  to?: string; // SOL: destination wallet; token: destination token account
  mint?: string;
  amount?: bigint;
  declaredFee?: bigint; // TransferCheckedWithFee only
  authority?: string; // token transfer authority (owner or delegate)
}

const u32 = (d: Uint8Array, o = 0) => d.length >= o + 4 ? new DataView(d.buffer, d.byteOffset + o, 4).getUint32(0, true) : -1;
const u64 = (d: Uint8Array, o: number) => d.length >= o + 8 ? new DataView(d.buffer, d.byteOffset + o, 8).getBigUint64(0, true) : undefined;

const SYSTEM_NAMES = ['CreateAccount', 'Assign', 'Transfer', 'CreateAccountWithSeed', 'AdvanceNonceAccount', 'WithdrawNonceAccount',
  'InitializeNonceAccount', 'AuthorizeNonceAccount', 'Allocate', 'AllocateWithSeed', 'AssignWithSeed', 'TransferWithSeed', 'UpgradeNonceAccount'];
const SYSTEM_AUTHORITY = new Set([1, 7, 10]); // Assign, AuthorizeNonceAccount, AssignWithSeed

const TOKEN_NAMES: Record<number, string> = {
  0: 'InitializeMint', 1: 'InitializeAccount', 2: 'InitializeMultisig', 3: 'Transfer', 4: 'Approve', 5: 'Revoke',
  6: 'SetAuthority', 7: 'MintTo', 8: 'Burn', 9: 'CloseAccount', 10: 'FreezeAccount', 11: 'ThawAccount', 12: 'TransferChecked',
  13: 'ApproveChecked', 14: 'MintToChecked', 15: 'BurnChecked', 16: 'InitializeAccount2', 17: 'SyncNative', 18: 'InitializeAccount3',
  19: 'InitializeMultisig2', 20: 'InitializeMint2', 21: 'GetAccountDataSize', 22: 'InitializeImmutableOwner', 23: 'AmountToUiAmount',
  24: 'UiAmountToAmount', 25: 'InitializeMintCloseAuthority', 26: 'TransferFeeExtension', 27: 'ConfidentialTransferExtension',
  28: 'DefaultAccountStateExtension', 29: 'Reallocate', 30: 'MemoTransferExtension', 31: 'CreateNativeMint',
  32: 'InitializeNonTransferableMint', 33: 'InterestBearingMintExtension', 34: 'CpiGuardExtension', 35: 'InitializePermanentDelegate',
  36: 'TransferHookExtension', 39: 'MetadataPointerExtension', 40: 'GroupPointerExtension', 41: 'GroupMemberPointerExtension',
  43: 'ScaledUiAmountExtension', 44: 'PausableExtension',
};
// Control changes: delegate, authority, mint, freeze/thaw, close.
const TOKEN_AUTHORITY = new Set([4, 6, 7, 9, 10, 11, 13, 14]);
// Harmless token instructions (used by ATA creation CPIs and read-only helpers).
const TOKEN_BENIGN = new Set([5, 18, 21, 22, 23, 24]);
const TRANSFER_FEE_SUB = ['InitializeTransferFeeConfig', 'TransferCheckedWithFee', 'WithdrawWithheldTokensFromMint',
  'WithdrawWithheldTokensFromAccounts', 'HarvestWithheldTokensToMint', 'SetTransferFee'];

const LOADER_NAMES = ['InitializeBuffer', 'Write', 'DeployWithMaxDataLen', 'Upgrade', 'SetAuthority', 'Close', 'ExtendProgram', 'SetAuthorityChecked'];
const STAKE_AUTHORITY: Record<number, string> = { 1: 'Authorize', 8: 'AuthorizeWithSeed', 10: 'AuthorizeChecked', 11: 'AuthorizeCheckedWithSeed', 6: 'SetLockup', 12: 'SetLockupChecked' };

export function classify(ix: Ix): Classified {
  const d = ix.data;
  const a = ix.accounts;
  switch (ix.programId) {
    case COMPUTE_BUDGET:
      return { category: 'benign', name: 'ComputeBudget' };
    case MEMO:
    case MEMO_V1:
      return { category: 'benign', name: 'Memo' };
    case ATA:
      // 0/empty = Create, 1 = CreateIdempotent, 2 = RecoverNested (moves tokens; treat as unknown)
      if (d.length === 0 || d[0] === 0 || d[0] === 1) return { category: 'benign', name: d[0] === 1 ? 'CreateIdempotent' : 'Create' };
      return { category: 'unknown', name: 'ATA:' + d[0] };
    case SYSTEM: {
      const n = u32(d);
      const name = SYSTEM_NAMES[n] ?? 'System:' + n;
      if (n === 2) return { category: 'transfer', name, asset: 'SOL', from: a[0], to: a[1], amount: u64(d, 4) };
      if (n === 11) return { category: 'transfer', name, asset: 'SOL', from: a[0], to: a[2], amount: u64(d, 4) };
      if (SYSTEM_AUTHORITY.has(n)) {
        // ATA creation CPIs into System Allocate/Assign for the new account; that is expected.
        if (ix.inner && ix.parentProgramId === ATA) return { category: 'benign', name: name + ' (ATA create)' };
        return { category: 'authority', name };
      }
      if ((n === 0 || n === 8) && ix.inner && ix.parentProgramId === ATA) return { category: 'benign', name: name + ' (ATA create)' };
      if (n === 0 || n === 3) return { category: 'transfer', name, asset: 'SOL', from: a[0], to: a[1], amount: u64(d, 4) };
      return { category: 'unknown', name };
    }
    case TOKEN:
    case TOKEN_2022: {
      const t = d[0];
      const name = TOKEN_NAMES[t] ?? 'Token:' + t;
      if (t === 3) return { category: 'transfer', name, asset: 'token', from: a[0], to: a[1], authority: a[2], amount: u64(d, 1) };
      if (t === 12) return { category: 'transfer', name, asset: 'token', from: a[0], mint: a[1], to: a[2], authority: a[3], amount: u64(d, 1) };
      if (t === 26) {
        const sub = d[1];
        const subName = TRANSFER_FEE_SUB[sub] ?? 'TransferFee:' + sub;
        if (sub === 1) {
          return { category: 'transfer', name: subName, asset: 'token', from: a[0], mint: a[1], to: a[2], authority: a[3], amount: u64(d, 2), declaredFee: u64(d, 11) };
        }
        // Fee config changes and withheld-fee withdrawals are control actions.
        return { category: 'authority', name: subName };
      }
      if (TOKEN_AUTHORITY.has(t)) return { category: 'authority', name };
      if (TOKEN_BENIGN.has(t)) {
        if (t === 5) return { category: 'benign', name };
        if (ix.inner && ix.parentProgramId === ATA) return { category: 'benign', name: name + ' (ATA create)' };
        if (t === 21 || t === 23 || t === 24) return { category: 'benign', name };
      }
      // Extension admin instructions (pointer, hook, pausable, ...) change control or behaviour: authority.
      if (t >= 25) return { category: 'authority', name };
      return { category: 'unknown', name };
    }
    case UPGRADEABLE_LOADER: {
      const n = u32(d);
      const name = 'Loader:' + (LOADER_NAMES[n] ?? n);
      return { category: n === 1 || n === 0 ? 'unknown' : 'authority', name };
    }
    case STAKE: {
      const n = u32(d);
      if (STAKE_AUTHORITY[n]) return { category: 'authority', name: 'Stake:' + STAKE_AUTHORITY[n] };
      return { category: 'unknown', name: 'Stake:' + n };
    }
    default:
      return { category: 'unknown', name: 'unrecognised program' };
  }
}

// Unlisted program whose ID shares the first or last 4 characters with a listed one.
export function lookalike(programId: string, allowed: string[]): string | undefined {
  for (const p of allowed) {
    if (p !== programId && (p.slice(0, 4) === programId.slice(0, 4) || p.slice(-4) === programId.slice(-4))) return p;
  }
  return undefined;
}

// Inner instructions from simulateTransaction come back jsonParsed for known programs
// (System, SPL Token, Token-2022, ...). Map those parsed forms onto the same categories.
const PARSED_TOKEN_AUTHORITY = new Set(['approve', 'approveChecked', 'setAuthority', 'mintTo', 'mintToChecked', 'freezeAccount',
  'thawAccount', 'closeAccount', 'setTransferFee', 'withdrawWithheldTokensFromMint', 'withdrawWithheldTokensFromAccounts']);
const PARSED_TOKEN_BENIGN = new Set(['revoke', 'getAccountDataSize', 'amountToUiAmount', 'uiAmountToAmount']);
const PARSED_ATA_SETUP = new Set(['initializeAccount3', 'initializeImmutableOwner', 'createAccount', 'allocate', 'assign']);

export function classifyParsed(programId: string, type: string, info: any, parentProgramId?: string): Classified {
  const big = (v: any) => (v === undefined || v === null ? undefined : BigInt(String(v)));
  const underAta = parentProgramId === ATA && PARSED_ATA_SETUP.has(type);
  if (underAta) return { category: 'benign', name: type + ' (ATA create)' };
  if (programId === SYSTEM) {
    if (type === 'transfer' || type === 'transferWithSeed') return { category: 'transfer', name: type, asset: 'SOL', from: info.source, to: info.destination, amount: big(info.lamports) };
    if (type === 'createAccount' || type === 'createAccountWithSeed') return { category: 'transfer', name: type, asset: 'SOL', from: info.source, to: info.newAccount, amount: big(info.lamports) };
    if (type === 'assign' || type === 'assignWithSeed' || type === 'authorizeNonce') return { category: 'authority', name: type };
    return { category: 'unknown', name: type };
  }
  if (programId === TOKEN || programId === TOKEN_2022) {
    if (type === 'transfer' || type === 'transferChecked' || type === 'transferCheckedWithFee') {
      return {
        category: 'transfer', name: type, asset: 'token', from: info.source, to: info.destination, mint: info.mint,
        authority: info.authority ?? info.multisigAuthority, amount: big(info.amount ?? info.tokenAmount?.amount),
        declaredFee: type === 'transferCheckedWithFee' ? big(info.feeAmount?.amount) : undefined,
      };
    }
    if (PARSED_TOKEN_AUTHORITY.has(type)) return { category: 'authority', name: type };
    if (PARSED_TOKEN_BENIGN.has(type)) return { category: 'benign', name: type };
    return { category: 'unknown', name: type };
  }
  if (programId === COMPUTE_BUDGET || programId === MEMO || programId === MEMO_V1) return { category: 'benign', name: type };
  return { category: 'unknown', name: type };
}
