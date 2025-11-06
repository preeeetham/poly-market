/**
 * Wallet loader utility for backend use
 */

import { Keypair, PublicKey } from '@solana/web3.js';
import { readFileSync } from 'fs';
import { join } from 'path';

interface WalletData {
  name: string;
  public_key: string;
  private_key?: string;
  secret_key: string;
}

/**
 * Load the main wallet from keypairs directory
 */
export function loadMainWallet(): Keypair {
  const walletPath = join(process.cwd(), 'keypairs', 'main_wallet.json');
  
  try {
    const walletData: WalletData = JSON.parse(readFileSync(walletPath, 'utf-8'));

    // Convert secret key from hex string to Uint8Array
    const secretKeyBytes = Uint8Array.from(
      Buffer.from(walletData.secret_key, 'hex')
    );

    // Create keypair from secret key
    const keypair = Keypair.fromSecretKey(secretKeyBytes);

    // Verify public key matches
    if (keypair.publicKey.toBase58() !== walletData.public_key) {
      throw new Error('Public key mismatch! Wallet file may be corrupted.');
    }

    return keypair;
  } catch (error) {
    throw new Error(`Failed to load main wallet: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Get main wallet public key
 */
export function getMainWalletPubkey(): PublicKey {
  const keypair = loadMainWallet();
  return keypair.publicKey;
}

/**
 * Get main wallet as base64 secret key (for API use)
 */
export function getMainWalletSecretKey(): string {
  const keypair = loadMainWallet();
  return Buffer.from(keypair.secretKey).toString('base64');
}

