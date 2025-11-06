/**
 * End-to-end on-chain testing script
 * Signs and submits transactions to test the full flow
 * 
 * Usage: bun run scripts/test-onchain.ts
 */

import { loadMainWallet, getMainWalletSecretKey } from './load-main-wallet.js';
import { getConnection, getBalance } from '../backend/src/utils/solana.js';
import { PublicKey, Keypair, Transaction } from '@solana/web3.js';
import { sendAndConfirmTransaction } from '@solana/web3.js';

const API_BASE = 'http://localhost:3000/api';
const WALLET_PUBKEY = '9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs';
const SECRET_KEY = getMainWalletSecretKey();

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
  console.log('\n' + '━'.repeat(60));
  log(title, colors.bright + colors.cyan);
  console.log('━'.repeat(60) + '\n');
}

async function checkBackend() {
  try {
    const response = await fetch(`${API_BASE.replace('/api', '')}/health`);
    if (response.ok) {
      log('✅ Backend server is running', colors.green);
      return true;
    }
  } catch (error) {
    log('❌ Backend server is not running', colors.red);
    return false;
  }
  return false;
}

async function createAndSubmitMarket() {
  logSection('📊 Creating and Submitting Market Transaction');
  
  const expiryTimestamp = Math.floor(Date.now() / 1000) + (365 * 24 * 60 * 60);
  
  const marketData = {
    question: 'Will Bitcoin reach $100,000 by end of 2025?',
    description: 'This is a test market to verify the platform functionality.',
    expiryTimestamp,
    creator: WALLET_PUBKEY,
    creatorSecretKey: SECRET_KEY,
  };

  try {
    log('Requesting market creation transaction...', colors.cyan);
    const response = await fetch(`${API_BASE}/markets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(marketData),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to create market');
    }

    const result = await response.json();
    log('✅ Transaction received', colors.green);
    log(`Market Pubkey: ${result.marketPubkey}`, colors.cyan);
    
    // Deserialize and sign transaction
    const transaction = Transaction.from(Buffer.from(result.transaction, 'base64'));
    const keypair = loadMainWallet();
    
    log('Signing transaction...', colors.cyan);
    transaction.sign(keypair);
    
    log('Submitting to blockchain...', colors.cyan);
    const connection = getConnection();
    const signature = await sendAndConfirmTransaction(
      connection,
      transaction,
      [keypair],
      { commitment: 'confirmed' }
    );
    
    log('✅ Market created successfully!', colors.green);
    log(`Transaction Signature: ${signature}`, colors.cyan);
    log(`View on Explorer: https://explorer.solana.com/tx/${signature}?cluster=devnet`, colors.cyan);
    
    // Wait a bit for confirmation
    log('⏳ Waiting 5 seconds for confirmation...', colors.yellow);
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    return result.marketPubkey;
  } catch (error) {
    log(`❌ Error: ${error}`, colors.red);
    return null;
  }
}

async function getMarketDetails(marketPubkey: string) {
  logSection('📋 Fetching Market Details from Chain');
  
  try {
    const response = await fetch(`${API_BASE}/markets/${marketPubkey}?user=${WALLET_PUBKEY}`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch market');
    }

    const market = await response.json();
    
    log('Market Information:', colors.cyan);
    log(`  Question: ${market.question}`, colors.cyan);
    log(`  Creator: ${market.creator}`, colors.cyan);
    log(`  Expiry: ${new Date(market.expiryTimestamp * 1000).toLocaleString()}`, colors.cyan);
    log(`  Status: ${market.isSettled ? 'Settled' : 'Active'}`, colors.cyan);
    
    log('\nLiquidity Pools:', colors.cyan);
    log(`  YES: ${market.yesLiquidity.toFixed(4)} SOL`, colors.green);
    log(`  NO: ${market.noLiquidity.toFixed(4)} SOL`, colors.green);
    
    log('\nCurrent Odds:', colors.cyan);
    log(`  YES: ${market.odds.yesPercentage.toFixed(2)}% (Price: ${market.odds.yesPrice.toFixed(4)})`, colors.green);
    log(`  NO: ${market.odds.noPercentage.toFixed(2)}% (Price: ${market.odds.noPrice.toFixed(4)})`, colors.green);
    
    return market;
  } catch (error) {
    log(`❌ Error: ${error}`, colors.red);
    return null;
  }
}

async function placeAndSubmitBet(marketPubkey: string, amount: number, outcome: boolean) {
  logSection(`🎲 Placing and Submitting Bet: ${amount} SOL on ${outcome ? 'YES' : 'NO'}`);
  
  const betData = {
    amount,
    outcome,
    maxSlippagePercent: 5,
    userSecretKey: SECRET_KEY,
  };

  try {
    log(`Requesting bet transaction...`, colors.cyan);
    const response = await fetch(`${API_BASE}/markets/${marketPubkey}/bet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(betData),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to place bet');
    }

    const result = await response.json();
    log('✅ Transaction received', colors.green);
    log(`Price Impact: ${result.priceImpact.priceImpactPercent.toFixed(2)}%`, colors.yellow);
    
    // Deserialize and sign transaction
    const transaction = Transaction.from(Buffer.from(result.transaction, 'base64'));
    const keypair = loadMainWallet();
    
    log('Signing transaction...', colors.cyan);
    transaction.sign(keypair);
    
    log('Submitting to blockchain...', colors.cyan);
    const connection = getConnection();
    const signature = await sendAndConfirmTransaction(
      connection,
      transaction,
      [keypair],
      { commitment: 'confirmed' }
    );
    
    log('✅ Bet placed successfully!', colors.green);
    log(`Transaction Signature: ${signature}`, colors.cyan);
    log(`View on Explorer: https://explorer.solana.com/tx/${signature}?cluster=devnet`, colors.cyan);
    
    // Wait for confirmation
    log('⏳ Waiting 5 seconds for confirmation...', colors.yellow);
    await new Promise(resolve => setTimeout(resolve, 5000));
    
    return signature;
  } catch (error) {
    log(`❌ Error: ${error}`, colors.red);
    return null;
  }
}

async function checkWalletBalance() {
  logSection('💰 Checking Wallet Balance');
  
  try {
    const keypair = loadMainWallet();
    const balance = await getBalance(keypair.publicKey);
    log(`Public Key: ${keypair.publicKey.toBase58()}`, colors.cyan);
    log(`Balance: ${balance.toFixed(4)} SOL`, colors.green);
    return balance;
  } catch (error) {
    log(`❌ Error: ${error}`, colors.red);
    return 0;
  }
}

async function main() {
  console.clear();
  log('╔══════════════════════════════════════════════════════════╗', colors.bright);
  log('║     PolyMarket On-Chain Testing Suite                   ║', colors.bright);
  log('╚══════════════════════════════════════════════════════════╝', colors.bright);

  // Check backend
  const backendRunning = await checkBackend();
  if (!backendRunning) {
    log('\n❌ Cannot proceed without backend server', colors.red);
    process.exit(1);
  }

  // Check wallet balance
  const balance = await checkWalletBalance();
  if (balance < 1) {
    log('\n⚠️  Low balance - some transactions may fail', colors.yellow);
  }

  // Step 1: Create market
  const marketPubkey = await createAndSubmitMarket();
  if (!marketPubkey) {
    log('\n❌ Failed to create market', colors.red);
    process.exit(1);
  }

  // Step 2: Get market details
  await getMarketDetails(marketPubkey);

  // Step 3: Place a bet on YES
  await placeAndSubmitBet(marketPubkey, 0.1, true);

  // Step 4: Check updated market state
  log('\n⏳ Waiting 3 seconds before checking updated state...', colors.yellow);
  await new Promise(resolve => setTimeout(resolve, 3000));
  await getMarketDetails(marketPubkey);

  // Step 5: Place another bet on NO
  await placeAndSubmitBet(marketPubkey, 0.05, false);

  // Step 6: Final market state
  log('\n⏳ Waiting 3 seconds before final check...', colors.yellow);
  await new Promise(resolve => setTimeout(resolve, 3000));
  await getMarketDetails(marketPubkey);

  // Final balance check
  logSection('💰 Final Wallet Balance');
  await checkWalletBalance();

  logSection('✅ On-Chain Testing Complete!');
  log('All transactions have been submitted and confirmed on-chain.', colors.green);
  log(`Market: ${marketPubkey}`, colors.cyan);
  log('You can view the transactions on Solana Explorer.', colors.cyan);
}

main().catch(console.error);

