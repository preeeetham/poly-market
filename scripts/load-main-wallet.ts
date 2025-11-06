/**
 * Utility to load and use the main wallet
 * 
 * Usage: bun run scripts/load-main-wallet.ts
 */

import { Keypair, PublicKey } from '@solana/web3.js';
import { readFileSync } from 'fs';
import { join } from 'path';
import { getConnection, getBalance, requestAirdrop } from '../backend/src/utils/solana.js';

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

async function main() {
  console.log('🔑 Loading main wallet...\n');

  try {
    const keypair = loadMainWallet();
    const publicKey = keypair.publicKey.toBase58();

    console.log('✅ Wallet loaded successfully!\n');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 Wallet Details:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`Public Key:  ${publicKey}`);
    console.log(`Secret Key:  ${getMainWalletSecretKey().substring(0, 20)}... (base64)`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Check balance
    console.log('💰 Checking balance...');
    const balance = await getBalance(keypair.publicKey);
    console.log(`Current balance: ${balance.toFixed(4)} SOL\n`);

    if (balance < 0.1) {
      console.log('⚠️  Low balance detected. Requesting airdrop...');
      try {
        const signature = await requestAirdrop(keypair.publicKey, 2);
        console.log(`✅ Airdrop requested! Signature: ${signature}`);
        console.log('⏳ Waiting for confirmation...\n');
        
        await new Promise(resolve => setTimeout(resolve, 5000));
        const newBalance = await getBalance(keypair.publicKey);
        console.log(`💰 New balance: ${newBalance.toFixed(4)} SOL\n`);
      } catch (error) {
        console.error('❌ Airdrop failed:', error);
        console.log('\n💡 You can manually request an airdrop:');
        console.log(`   solana airdrop 2 ${publicKey} --url devnet`);
        console.log(`   Or visit: https://faucet.solana.com`);
      }
    } else {
      console.log('✅ Sufficient balance for testing!\n');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📝 Wallet Ready for Testing:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`Public Key: ${publicKey}`);
    console.log(`Secret Key: ${getMainWalletSecretKey()}`);
    console.log('\n💡 Use these values in your API requests!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  } catch (error) {
    console.error('❌ Error loading wallet:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.main) {
  main().catch(console.error);
}

