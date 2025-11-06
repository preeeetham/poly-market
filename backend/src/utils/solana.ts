/**
 * Solana utility functions for RPC operations and transaction handling
 */

import {
  Connection,
  PublicKey,
  Keypair,
  Transaction,
  SystemProgram,
  sendAndConfirmTransaction,
  GetProgramAccountsFilter,
  Commitment,
} from '@solana/web3.js';
import { createHash } from 'crypto';
import { AnchorProvider, Program, Wallet, BN } from '@coral-xyz/anchor';
import { config } from '../config.js';
import IDL from '../../idl/polymarket.json' assert { type: 'json' };

// Connection pool for RPC optimization
let primaryConnection: Connection | null = null;
let fallbackConnection: Connection | null = null;

/**
 * Get primary RPC connection with connection pooling
 */
export function getConnection(): Connection {
  if (!primaryConnection) {
    primaryConnection = new Connection(config.solana.rpcUrl, {
      commitment: config.solana.commitment,
      confirmTransactionInitialTimeout: 60000,
    });
  }
  return primaryConnection;
}

/**
 * Get fallback RPC connection
 */
export function getFallbackConnection(): Connection {
  if (!fallbackConnection) {
    fallbackConnection = new Connection(config.solana.rpcFallbackUrl, {
      commitment: config.solana.commitment,
      confirmTransactionInitialTimeout: 60000,
    });
  }
  return fallbackConnection;
}

/**
 * Retry RPC operation with fallback
 */
export async function retryRpcOperation<T>(
  operation: (conn: Connection) => Promise<T>,
  maxRetries = 3
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation(getConnection());
    } catch (error) {
      lastError = error as Error;
      console.warn(`RPC attempt ${attempt + 1} failed, trying fallback...`);
      
      if (attempt < maxRetries - 1) {
        try {
          return await operation(getFallbackConnection());
        } catch (fallbackError) {
          lastError = fallbackError as Error;
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
    }
  }

  throw lastError || new Error('RPC operation failed after retries');
}

/**
 * Get Anchor program instance
 */
export function getProgram(wallet: Wallet): Program {
  const connection = getConnection();
  const provider = new AnchorProvider(connection, wallet, {
    commitment: config.solana.commitment,
  });
  // Ensure program ID is set correctly - create PublicKey first to validate
  let programId: PublicKey;
  try {
    programId = new PublicKey(config.solana.programId);
  } catch (error) {
    throw new Error(`Invalid program ID: ${config.solana.programId} - ${error}`);
  }
  
  // Remove metadata.address from IDL if it exists to avoid conflicts
  const idlCopy = JSON.parse(JSON.stringify(IDL));
  if (idlCopy.metadata && idlCopy.metadata.address) {
    delete idlCopy.metadata.address;
  }
  
  return new Program(idlCopy as any, programId, provider);
}

/**
 * Derive market PDA
 * Note: Question is hashed to fit within Solana's 32-byte seed limit
 */
export function deriveMarketPDA(
  question: string,
  creator: PublicKey
): [PublicKey, number] {
  // Hash the question to ensure it fits within 32 bytes (Solana's max seed length)
  const questionHash = createHash('sha256').update(question).digest();
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('market'),
      questionHash,
      creator.toBuffer(),
    ],
    new PublicKey(config.solana.programId)
  );
}

/**
 * Derive bet account PDA
 */
export function deriveBetPDA(
  market: PublicKey,
  user: PublicKey
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('bet'),
      market.toBuffer(),
      user.toBuffer(),
    ],
    new PublicKey(config.solana.programId)
  );
}

/**
 * Derive escrow PDA
 */
export function deriveEscrowPDA(market: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('escrow'), market.toBuffer()],
    new PublicKey(config.solana.programId)
  );
}

/**
 * Convert SOL to lamports
 */
export function solToLamports(sol: number): number {
  return Math.floor(sol * 1_000_000_000);
}

/**
 * Convert lamports to SOL
 */
export function lamportsToSol(lamports: number): number {
  return lamports / 1_000_000_000;
}

/**
 * Get recent blockhash with retry
 */
export async function getRecentBlockhash(): Promise<string> {
  return retryRpcOperation(async (conn) => {
    const { blockhash } = await conn.getLatestBlockhash(config.solana.commitment);
    return blockhash;
  });
}

/**
 * Send transaction with retry and confirmation
 */
export async function sendTransactionWithRetry(
  transaction: Transaction,
  signers: Keypair[],
  maxRetries = 3
): Promise<string> {
  return retryRpcOperation(async (conn) => {
    transaction.recentBlockhash = await getRecentBlockhash();
    transaction.feePayer = signers[0].publicKey;

    // Sign transaction
    transaction.sign(...signers);

    // Send and confirm
    const signature = await sendAndConfirmTransaction(
      conn,
      transaction,
      signers,
      {
        commitment: config.solana.commitment,
        skipPreflight: false,
      }
    );

    return signature;
  }, maxRetries);
}

/**
 * Get account balance
 */
export async function getBalance(pubkey: PublicKey): Promise<number> {
  return retryRpcOperation(async (conn) => {
    const balance = await conn.getBalance(pubkey);
    return lamportsToSol(balance);
  });
}

/**
 * Request airdrop for devnet
 */
export async function requestAirdrop(
  pubkey: PublicKey,
  amountSol: number = 1
): Promise<string> {
  return retryRpcOperation(async (conn) => {
    const signature = await conn.requestAirdrop(
      pubkey,
      solToLamports(amountSol)
    );
    await conn.confirmTransaction(signature, config.solana.commitment);
    return signature;
  });
}

/**
 * Check if account exists
 */
export async function accountExists(pubkey: PublicKey): Promise<boolean> {
  try {
    return retryRpcOperation(async (conn) => {
      const accountInfo = await conn.getAccountInfo(pubkey);
      return accountInfo !== null;
    });
  } catch {
    return false;
  }
}

