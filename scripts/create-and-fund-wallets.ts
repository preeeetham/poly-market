/**
 * Create 8 new wallets and fund them with 1 SOL each from main wallet
 * Stores all secret keys for future use
 */

import { Keypair, Transaction, sendAndConfirmTransaction, SystemProgram, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { getConnection, getBalance } from '../backend/src/utils/solana.js';
import { loadMainWallet } from './load-main-wallet.js';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
};

function log(message: string, color: string = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logSection(title: string) {
  console.log('\n' + '═'.repeat(70));
  log(title, colors.bright + colors.cyan);
  console.log('═'.repeat(70) + '\n');
}

interface WalletData {
  name: string;
  publicKey: string;
  secretKey: string; // base64 encoded
  solanaFormat: number[]; // Array format for Solana CLI
}

/**
 * Transfer SOL from main wallet to user wallet
 */
async function transferSOL(from: Keypair, to: Keypair, amountSOL: number) {
  const connection = getConnection();
  const amount = amountSOL * LAMPORTS_PER_SOL;
  
  const transaction = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: from.publicKey,
      toPubkey: to.publicKey,
      lamports: amount,
    })
  );

  const { blockhash } = await connection.getLatestBlockhash('confirmed');
  transaction.recentBlockhash = blockhash;
  transaction.feePayer = from.publicKey;
  transaction.sign(from);

  const signature = await sendAndConfirmTransaction(
    connection,
    transaction,
    [from],
    { commitment: 'confirmed' }
  );

  await new Promise(resolve => setTimeout(resolve, 2000)); // Wait for confirmation
  return signature;
}

async function main() {
  console.clear();
  log('╔══════════════════════════════════════════════════════════════════════╗', colors.bright);
  log('║     Create and Fund 8 Test Wallets                                    ║', colors.bright);
  log('╚══════════════════════════════════════════════════════════════════════╝', colors.bright);

  // Check main wallet balance
  logSection('💰 Checking Main Wallet');
  const mainWallet = loadMainWallet();
  const mainBalance = await getBalance(mainWallet.publicKey);
  log(`Main Wallet: ${mainWallet.publicKey.toBase58()}`, colors.cyan);
  log(`Balance: ${mainBalance.toFixed(4)} SOL`, colors.cyan);
  
  if (mainBalance < 8.1) {
    log(`\n⚠️  Warning: Main wallet has less than 8.1 SOL`, colors.yellow);
    log(`Need 8 SOL for transfers + ~0.1 SOL for transaction fees`, colors.yellow);
    log(`Current balance: ${mainBalance.toFixed(4)} SOL`, colors.yellow);
    return;
  }

  // Create 8 wallets
  logSection('👥 Creating 8 Test Wallets');
  const wallets: WalletData[] = [];
  
  for (let i = 1; i <= 8; i++) {
    const keypair = Keypair.generate();
    const publicKey = keypair.publicKey.toBase58();
    const secretKey = Buffer.from(keypair.secretKey).toString('base64');
    
    wallets.push({
      name: `User${i}`,
      publicKey,
      secretKey,
      solanaFormat: Array.from(keypair.secretKey),
    });
    
    log(`${wallets[i - 1].name}: ${publicKey}`, colors.cyan);
  }

  // Save wallets to file
  logSection('💾 Saving Wallet Secrets');
  const keypairsDir = join(process.cwd(), 'keypairs');
  try {
    mkdirSync(keypairsDir, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }

  const walletsData: Record<string, WalletData> = {};
  wallets.forEach((wallet, index) => {
    walletsData[`user${index + 1}`] = wallet;
  });

  const walletsPath = join(keypairsDir, 'test-wallets.json');
  writeFileSync(walletsPath, JSON.stringify(walletsData, null, 2));
  log(`✅ Saved all wallet secrets to: ${walletsPath}`, colors.green);
  log(`   This file contains secret keys - keep it secure!`, colors.yellow);

  // Transfer 1 SOL to each wallet
  logSection('💸 Transferring 1 SOL to Each Wallet');
  log(`Transferring from main wallet to 8 wallets...`, colors.cyan);
  
  for (let i = 0; i < wallets.length; i++) {
    const wallet = wallets[i];
    const keypair = Keypair.fromSecretKey(Buffer.from(wallet.secretKey, 'base64'));
    
    try {
      log(`\nTransferring 1 SOL to ${wallet.name}...`, colors.cyan);
      const signature = await transferSOL(mainWallet, keypair, 1.0);
      const balance = await getBalance(keypair.publicKey);
      log(`  ✅ Transferred! Signature: ${signature.substring(0, 20)}...`, colors.green);
      log(`  ✅ ${wallet.name} balance: ${balance.toFixed(4)} SOL`, colors.green);
    } catch (error) {
      log(`  ❌ Transfer failed: ${error}`, colors.red);
    }
  }

  // Verify final balances
  logSection('📊 Final Balances');
  const finalMainBalance = await getBalance(mainWallet.publicKey);
  log(`Main Wallet: ${finalMainBalance.toFixed(4)} SOL`, colors.cyan);
  log(`Total Transferred: ${(mainBalance - finalMainBalance).toFixed(4)} SOL`, colors.cyan);
  
  log(`\nUser Wallets:`, colors.cyan);
  for (const wallet of wallets) {
    const keypair = Keypair.fromSecretKey(Buffer.from(wallet.secretKey, 'base64'));
    const balance = await getBalance(keypair.publicKey);
    log(`  ${wallet.name}: ${balance.toFixed(4)} SOL`, balance >= 0.99 ? colors.green : colors.red);
  }

  logSection('✅ Complete');
  log('All 8 wallets created, funded, and secrets saved!', colors.green);
  log(`\nWallet secrets saved to: ${walletsPath}`, colors.cyan);
  log('You can now use these wallets in your tests.', colors.green);
}

main().catch(console.error);

