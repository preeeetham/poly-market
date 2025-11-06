/**
 * Wallet management utilities
 */

import { Keypair, PublicKey } from '@solana/web3.js';
import { getBalance, requestAirdrop } from './solana.js';
import { config } from '../config.js';

/**
 * Generate a deterministic keypair from a seed phrase
 */
export function generateKeypairFromSeed(seed: string): Keypair {
  const seedBuffer = Buffer.from(seed, 'utf-8');
  // Use a simple hash-like function (in production, use proper key derivation)
  const keypair = Keypair.fromSeed(seedBuffer.slice(0, 32));
  return keypair;
}

/**
 * Ensure wallet has minimum balance, request airdrop if needed
 */
export async function ensureMinimumBalance(
  pubkey: PublicKey,
  minimumSol: number = 0.1
): Promise<void> {
  const balance = await getBalance(pubkey);
  
  if (balance < minimumSol) {
    console.log(`Balance ${balance} SOL below minimum ${minimumSol} SOL, requesting airdrop...`);
    const airdropAmount = Math.max(1, minimumSol - balance + 0.5); // Request a bit extra
    await requestAirdrop(pubkey, airdropAmount);
    console.log(`Airdrop of ${airdropAmount} SOL requested`);
  }
}

/**
 * Export keypair to JSON format
 */
export function exportKeypair(keypair: Keypair): { publicKey: string; secretKey: string } {
  return {
    publicKey: keypair.publicKey.toBase58(),
    secretKey: Buffer.from(keypair.secretKey).toString('base64'),
  };
}

/**
 * Import keypair from JSON format
 */
export function importKeypair(data: { publicKey: string; secretKey: string }): Keypair {
  return Keypair.fromSecretKey(Buffer.from(data.secretKey, 'base64'));
}

