// Builds the two unsigned demo transactions from existing devnet accounts. No keys, no RPC, no signing.
import { createHash } from 'node:crypto';
import { PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import {
  AuthorityType, TOKEN_2022_PROGRAM_ID, createApproveCheckedInstruction, createSetAuthorityInstruction,
  createTransferCheckedWithFeeInstruction, createAssociatedTokenAccountIdempotentInstruction,
} from '@solana/spl-token';

// Existing devnet accounts, found on-chain on 30 Nov 2026 (see DEMO.md).
export const DEVNET = {
  mint: '3HPn55C7cGVprXCZ6hu9qV8dQQ3m7C2qEvh5xRqKWTwR', // Token-2022 "RATCH", 6 decimals, TransferFeeConfig 200 bps
  owner: '9qvxpJNj8dKUdZyDzA9XSrvG3eCjxuPu5v5MG8BQiQyS', // holder wallet, used only as the (unsigned) fee payer and owner
  source: 'PcDpZq7qGQNF8uW8bWg44QfoC8zZxzZ7c9eFUm2pWNZ', // owner's RATCH token account
  destination: '3xmm7UHmFd4sv4ofN3jqij4QdxDZ4g3HUXfuhWAwTVK8', // another holder's RATCH token account
  recipientWallet: 'HLnpSz9h2S4hiLQ43rnSD9XkcUThA7B8hQMKmDaiTLcC', // owner of the destination token account
};
// An address nobody holds a key for (a hash, not a keypair). Stands in for an attacker.
// The seed string keeps the project's old working name so the recorded fixtures stay byte-identical.
export const ATTACKER = new PublicKey(createHash('sha256').update('policy-firewall demo: attacker address').digest());
const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
// Placeholder blockhash: simulation replaces it, and it keeps the message bytes deterministic.
const BLOCKHASH = '11111111111111111111111111111111';

const memo = (text: string) => new TransactionInstruction({ programId: MEMO, keys: [], data: Buffer.from(text, 'utf8') });

function unsigned(ixs: TransactionInstruction[]): string {
  const message = new TransactionMessage({ payerKey: new PublicKey(DEVNET.owner), recentBlockhash: BLOCKHASH, instructions: ixs }).compileToV0Message();
  return Buffer.from(new VersionedTransaction(message).serialize()).toString('base64');
}

// ALLOW case: send 10 RATCH with TransferCheckedWithFee. 2% fee = 0.2 RATCH; the recipient gets 9.8.
export function buildAllow(): string {
  const amount = 10_000_000n;
  const fee = 200_000n;
  return unsigned([
    memo('invoice 1042'),
    createTransferCheckedWithFeeInstruction(new PublicKey(DEVNET.source), new PublicKey(DEVNET.mint), new PublicKey(DEVNET.destination),
      new PublicKey(DEVNET.owner), amount, 6, fee, [], TOKEN_2022_PROGRAM_ID),
  ]);
}

// DENY case: described as "pay the supplier 0.01 SOL". The SOL transfer is real, but the same
// transaction also gives ATTACKER an unlimited delegate on the RATCH account and its close authority.
export function buildDeny(): string {
  const owner = new PublicKey(DEVNET.owner);
  const source = new PublicKey(DEVNET.source);
  return unsigned([
    memo('Payment: 0.01 SOL to supplier'),
    SystemProgram.transfer({ fromPubkey: owner, toPubkey: new PublicKey(DEVNET.recipientWallet), lamports: 10_000_000 }),
    createApproveCheckedInstruction(source, new PublicKey(DEVNET.mint), ATTACKER, owner, 18446744073709551615n, 6, [], TOKEN_2022_PROGRAM_ID),
    createSetAuthorityInstruction(source, owner, AuthorityType.CloseAccount, ATTACKER, [], TOKEN_2022_PROGRAM_ID),
  ]);
}

// Test case (not a demo): create the attacker-address ATA for RATCH, paid by the owner.
// The ATA program makes CPIs into System and Token-2022, which the firewall must see and classify.
export function buildAtaCreate(): string {
  const owner = new PublicKey(DEVNET.owner);
  const mint = new PublicKey(DEVNET.mint);
  const [ata] = PublicKey.findProgramAddressSync([ATTACKER.toBuffer(), TOKEN_2022_PROGRAM_ID.toBuffer(), mint.toBuffer()],
    new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'));
  return unsigned([createAssociatedTokenAccountIdempotentInstruction(owner, ata, ATTACKER, mint, TOKEN_2022_PROGRAM_ID)]);
}
