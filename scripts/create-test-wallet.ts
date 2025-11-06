/**
 * Script to create a test wallet for devnet testing
 * 
 * Usage: bun run scripts/create-test-wallet.ts
 */

import { Keypair } from '@solana/web3.js';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { getConnection, requestAirdrop, getBalance } from '../backend/src/utils/solana.js';

async function main() {
  console.log('🔑 Generating test wallet...\n');

  // Generate new keypair
  const keypair = Keypair.generate();
  const publicKey = keypair.publicKey.toBase58();
  const secretKey = Buffer.from(keypair.secretKey).toString('base64');

  // Create keypairs directory if it doesn't exist
  const keypairsDir = join(process.cwd(), 'keypairs');
  try {
    mkdirSync(keypairsDir, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }

  // Save keypair to file (for testing purposes)
  const keypairPath = join(keypairsDir, `test-wallet-${Date.now()}.json`);
  const keypairData = {
    publicKey,
    secretKey,
    // Also save in Solana CLI format
    solanaFormat: Array.from(keypair.secretKey),
  };

  writeFileSync(keypairPath, JSON.stringify(keypairData, null, 2));

  console.log('✅ Wallet created successfully!\n');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📋 Wallet Details:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`Public Key:  ${publicKey}`);
  console.log(`Secret Key:  ${secretKey.substring(0, 20)}... (hidden)`);
  console.log(`\n💾 Saved to: ${keypairPath}`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Request airdrop
  console.log('💰 Requesting devnet SOL airdrop...');
  try {
    const connection = getConnection();
    const signature = await requestAirdrop(keypair.publicKey, 2); // Request 2 SOL
    console.log(`✅ Airdrop requested! Signature: ${signature}`);
    console.log('⏳ Waiting for confirmation...\n');

    // Wait a bit and check balance
    await new Promise(resolve => setTimeout(resolve, 5000));
    const balance = await getBalance(keypair.publicKey);
    console.log(`💰 Current balance: ${balance.toFixed(4)} SOL\n`);
  } catch (error) {
    console.error('❌ Airdrop request failed:', error);
    console.log('\n💡 You can manually request an airdrop using:');
    console.log(`   solana airdrop 2 ${publicKey} --url devnet`);
    console.log('\n   Or use the API:');
    console.log(`   curl -X POST http://localhost:3000/api/wallets/${publicKey}/airdrop -H "Content-Type: application/json" -d '{"amount": 2}'`);
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📝 Next Steps:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('1. Copy the Public Key above');
  console.log('2. Use it to create markets and place bets');
  console.log('3. The secret key is saved in the keypair file');
  console.log('4. For API testing, use the secret key in base64 format');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Also create a .env.example entry
  console.log('💡 To use this wallet in your .env file:');
  console.log(`   TEST_WALLET_PUBKEY=${publicKey}`);
  console.log(`   TEST_WALLET_SECRET=${secretKey}\n`);
}

main().catch(console.error);

