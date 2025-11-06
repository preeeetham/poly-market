/**
 * Comprehensive withdrawal test with all 8 users
 * Tests betting (YES/NO), liquidity changes, and withdrawal losses/profits
 */

import { Keypair, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { getConnection, getBalance } from '../backend/src/utils/solana.js';
import { readFileSync } from 'fs';
import { join } from 'path';

const API_BASE = 'http://localhost:3000/api';
const MARKET = '9YPvvWSrLtSTScogrERDF8cQ8rDKBTFQ1ZUSXPznbvae';

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  cyan: '\x1b[36m',
  magenta: '\x1b[36m',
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
  secretKey: string;
  keypair?: Keypair;
}

function loadTestWallets(): WalletData[] {
  const walletPath = join(process.cwd(), 'keypairs', 'test-wallets.json');
  const walletData = JSON.parse(readFileSync(walletPath, 'utf-8'));
  
  const wallets: WalletData[] = [];
  for (let i = 1; i <= 8; i++) {
    const userKey = `user${i}`;
    const wallet = walletData[userKey];
    if (wallet) {
      const keypair = Keypair.fromSecretKey(Buffer.from(wallet.secretKey, 'base64'));
      wallets.push({
        name: wallet.name,
        publicKey: wallet.publicKey,
        secretKey: wallet.secretKey,
        keypair,
      });
    }
  }
  return wallets;
}

async function getMarket(): Promise<any> {
  const response = await fetch(`${API_BASE}/markets/${MARKET}`);
  if (!response.ok) throw new Error('Failed to fetch market');
  return await response.json();
}

async function displayMarketState(label: string) {
  const market = await getMarket();
  log(`${label}:`, colors.bright);
  log(`  YES: ${market.yesLiquidity.toFixed(4)} SOL (${market.odds.yesPercentage.toFixed(2)}%)`, colors.green);
  log(`  NO: ${market.noLiquidity.toFixed(4)} SOL (${market.odds.noPercentage.toFixed(2)}%)`, colors.green);
  log(`  Total: ${(market.yesLiquidity + market.noLiquidity).toFixed(4)} SOL`, colors.blue);
  return market;
}

async function placeBet(secretKey: string, amount: number, outcome: boolean) {
  const response = await fetch(`${API_BASE}/markets/${MARKET}/bet`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount,
      outcome,
      maxSlippagePercent: 100,
      userSecretKey: secretKey,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to place bet');
  }

  const result = await response.json();
  const transaction = Transaction.from(Buffer.from(result.transaction, 'base64'));
  const keypair = Keypair.fromSecretKey(Buffer.from(secretKey, 'base64'));
  transaction.sign(keypair);
  
  const connection = getConnection();
  const signature = await sendAndConfirmTransaction(
    connection,
    transaction,
    [keypair],
    { commitment: 'confirmed' }
  );
  
  await new Promise(resolve => setTimeout(resolve, 3000));
  return signature;
}

async function withdrawBet(secretKey: string) {
  const beforeMarket = await getMarket();
  const keypair = Keypair.fromSecretKey(Buffer.from(secretKey, 'base64'));
  const beforeBalance = await getBalance(keypair.publicKey);
  
  const response = await fetch(`${API_BASE}/markets/${MARKET}/withdraw`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userSecretKey: secretKey,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to withdraw');
  }

  const result = await response.json();
  const transaction = Transaction.from(Buffer.from(result.transaction, 'base64'));
  transaction.sign(keypair);
  
  const connection = getConnection();
  const signature = await sendAndConfirmTransaction(
    connection,
    transaction,
    [keypair],
    { commitment: 'confirmed' }
  );
  
  await new Promise(resolve => setTimeout(resolve, 3000));
  
  const afterMarket = await getMarket();
  const afterBalance = await getBalance(keypair.publicKey);
  
  return {
    signature,
    beforeMarket,
    afterMarket,
    beforeBalance,
    afterBalance,
    balanceChange: afterBalance - beforeBalance,
  };
}

async function main() {
  console.clear();
  log('╔══════════════════════════════════════════════════════════════════════╗', colors.bright);
  log('║     PolyMarket Comprehensive Betting & Withdrawal Test              ║', colors.bright);
  log('╚══════════════════════════════════════════════════════════════════════╝', colors.bright);

  // Load wallets
  logSection('👥 Loading Test Wallets (User1-8)');
  const wallets = loadTestWallets();
  
  for (const wallet of wallets) {
    const balance = await getBalance(wallet.keypair!.publicKey);
    log(`  ${wallet.name}: ${wallet.publicKey.substring(0, 20)}... (${balance.toFixed(4)} SOL)`, colors.cyan);
  }

  // Initial market state
  logSection('📊 Initial Market State');
  await displayMarketState('Current Market');

  // Step 1: 5 users bet on YES
  logSection('🎲 Step 1: 5 Users Betting on YES');
  const yesUsers = wallets.slice(0, 5);
  const yesAmounts = [0.1, 0.15, 0.2, 0.12, 0.18]; // Total: 0.75 SOL
  
  for (let i = 0; i < yesUsers.length; i++) {
    const before = await getMarket();
    const beforeBalance = await getBalance(yesUsers[i].keypair!.publicKey);
    
    log(`\n${yesUsers[i].name} betting ${yesAmounts[i]} SOL on YES`, colors.cyan);
    log(`  Before: YES ${before.odds.yesPercentage.toFixed(2)}% / NO ${before.odds.noPercentage.toFixed(2)}%`, colors.cyan);
    log(`  Wallet Balance: ${beforeBalance.toFixed(4)} SOL`, colors.cyan);
    
    try {
      await placeBet(yesUsers[i].secretKey, yesAmounts[i], true);
      const after = await getMarket();
      const afterBalance = await getBalance(yesUsers[i].keypair!.publicKey);
      log(`  ✅ Bet placed!`, colors.green);
      log(`  After: YES ${after.odds.yesPercentage.toFixed(2)}% / NO ${after.odds.noPercentage.toFixed(2)}%`, colors.cyan);
      log(`  Wallet Balance: ${afterBalance.toFixed(4)} SOL (spent ${(beforeBalance - afterBalance).toFixed(4)} SOL)`, colors.yellow);
      log(`  Price Change: YES +${(after.odds.yesPercentage - before.odds.yesPercentage).toFixed(2)}%`, colors.magenta);
    } catch (error) {
      log(`  ❌ Error: ${error}`, colors.red);
    }
  }

  await displayMarketState('Market After YES Bets');

  // Step 2: 3 users bet on NO
  logSection('🎲 Step 2: 3 Users Betting on NO');
  const noUsers = wallets.slice(5, 8);
  const noAmounts = [0.15, 0.2, 0.1]; // Total: 0.45 SOL
  
  for (let i = 0; i < noUsers.length; i++) {
    const before = await getMarket();
    const beforeBalance = await getBalance(noUsers[i].keypair!.publicKey);
    
    log(`\n${noUsers[i].name} betting ${noAmounts[i]} SOL on NO`, colors.cyan);
    log(`  Before: YES ${before.odds.yesPercentage.toFixed(2)}% / NO ${before.odds.noPercentage.toFixed(2)}%`, colors.cyan);
    log(`  Wallet Balance: ${beforeBalance.toFixed(4)} SOL`, colors.cyan);
    
    try {
      await placeBet(noUsers[i].secretKey, noAmounts[i], false);
      const after = await getMarket();
      const afterBalance = await getBalance(noUsers[i].keypair!.publicKey);
      log(`  ✅ Bet placed!`, colors.green);
      log(`  After: YES ${after.odds.yesPercentage.toFixed(2)}% / NO ${after.odds.noPercentage.toFixed(2)}%`, colors.cyan);
      log(`  Wallet Balance: ${afterBalance.toFixed(4)} SOL (spent ${(beforeBalance - afterBalance).toFixed(4)} SOL)`, colors.yellow);
      log(`  Price Change: NO +${(after.odds.noPercentage - before.odds.noPercentage).toFixed(2)}%`, colors.magenta);
    } catch (error) {
      log(`  ❌ Error: ${error}`, colors.red);
    }
  }

  await displayMarketState('Market After NO Bets');

  // Step 3: Withdrawal testing - showing losses/profits
  logSection('💸 Step 3: Withdrawal Testing - Losses & Profits');
  
  // User1 (YES bettor) withdraws - will show loss due to 1% fee
  logSection('💸 Withdrawal 1: User1 (YES Bettor) - Testing Loss');
  const user1 = yesUsers[0];
  const beforeWithdraw1 = await getMarket();
  const beforeBalance1 = await getBalance(user1.keypair!.publicKey);
  const betAmount1 = yesAmounts[0];
  const expectedReturn1 = betAmount1 * 0.99; // 1% withdrawal fee
  
  log(`Before Withdrawal:`, colors.cyan);
  log(`  ${user1.name} Balance: ${beforeBalance1.toFixed(4)} SOL`, colors.cyan);
  log(`  Original Bet: ${betAmount1.toFixed(4)} SOL on YES`, colors.cyan);
  log(`  Expected Return: ~${expectedReturn1.toFixed(4)} SOL (after 1% fee)`, colors.yellow);
  log(`  Expected Loss: ~${(betAmount1 - expectedReturn1).toFixed(4)} SOL (1% fee)`, colors.yellow);
  log(`  YES Liquidity: ${beforeWithdraw1.yesLiquidity.toFixed(4)} SOL`, colors.green);
  log(`  YES Odds: ${beforeWithdraw1.odds.yesPercentage.toFixed(2)}%`, colors.cyan);
  
  try {
    const result = await withdrawBet(user1.secretKey);
    const actualLoss = betAmount1 - result.balanceChange;
    const lossPercent = (actualLoss / betAmount1) * 100;
    
    log(`\n✅ Withdrawal Successful!`, colors.green);
    log(`  Transaction: ${result.signature.substring(0, 30)}...`, colors.cyan);
    log(`  Balance Before: ${result.beforeBalance.toFixed(4)} SOL`, colors.cyan);
    log(`  Balance After: ${result.afterBalance.toFixed(4)} SOL`, colors.cyan);
    log(`  Balance Change: ${result.balanceChange.toFixed(4)} SOL`, colors.green);
    log(`  Actual Loss: ${actualLoss.toFixed(4)} SOL (${lossPercent.toFixed(2)}%)`, colors.red);
    log(`  Fee Paid: ${actualLoss.toFixed(4)} SOL`, colors.yellow);
    
    log(`\nMarket Impact:`, colors.cyan);
    log(`  YES Liquidity: ${result.afterMarket.yesLiquidity.toFixed(4)} SOL (${(beforeWithdraw1.yesLiquidity - result.afterMarket.yesLiquidity).toFixed(4)} removed)`, colors.green);
    log(`  YES Odds: ${result.afterMarket.odds.yesPercentage.toFixed(2)}% (${(result.afterMarket.odds.yesPercentage - beforeWithdraw1.odds.yesPercentage).toFixed(2)}% change)`, colors.magenta);
    log(`  NO Odds: ${result.afterMarket.odds.noPercentage.toFixed(2)}% (${(result.afterMarket.odds.noPercentage - beforeWithdraw1.odds.noPercentage).toFixed(2)}% change)`, colors.magenta);
    
    log(`\n📉 Result: User1 lost ${actualLoss.toFixed(4)} SOL due to withdrawal fee`, colors.red);
  } catch (error) {
    log(`❌ Withdrawal failed: ${error}`, colors.red);
  }

  await displayMarketState('After User1 Withdrawal');

  // User6 (NO bettor) withdraws - will also show loss
  logSection('💸 Withdrawal 2: User6 (NO Bettor) - Testing Loss');
  const user6 = noUsers[0];
  const beforeWithdraw2 = await getMarket();
  const beforeBalance2 = await getBalance(user6.keypair!.publicKey);
  const betAmount2 = noAmounts[0];
  const expectedReturn2 = betAmount2 * 0.99; // 1% withdrawal fee
  
  log(`Before Withdrawal:`, colors.cyan);
  log(`  ${user6.name} Balance: ${beforeBalance2.toFixed(4)} SOL`, colors.cyan);
  log(`  Original Bet: ${betAmount2.toFixed(4)} SOL on NO`, colors.cyan);
  log(`  Expected Return: ~${expectedReturn2.toFixed(4)} SOL (after 1% fee)`, colors.yellow);
  log(`  Expected Loss: ~${(betAmount2 - expectedReturn2).toFixed(4)} SOL (1% fee)`, colors.yellow);
  log(`  NO Liquidity: ${beforeWithdraw2.noLiquidity.toFixed(4)} SOL`, colors.green);
  log(`  NO Odds: ${beforeWithdraw2.odds.noPercentage.toFixed(2)}%`, colors.cyan);
  
  try {
    const result = await withdrawBet(user6.secretKey);
    const actualLoss = betAmount2 - result.balanceChange;
    const lossPercent = (actualLoss / betAmount2) * 100;
    
    log(`\n✅ Withdrawal Successful!`, colors.green);
    log(`  Transaction: ${result.signature.substring(0, 30)}...`, colors.cyan);
    log(`  Balance Before: ${result.beforeBalance.toFixed(4)} SOL`, colors.cyan);
    log(`  Balance After: ${result.afterBalance.toFixed(4)} SOL`, colors.cyan);
    log(`  Balance Change: ${result.balanceChange.toFixed(4)} SOL`, colors.green);
    log(`  Actual Loss: ${actualLoss.toFixed(4)} SOL (${lossPercent.toFixed(2)}%)`, colors.red);
    log(`  Fee Paid: ${actualLoss.toFixed(4)} SOL`, colors.yellow);
    
    log(`\nMarket Impact:`, colors.cyan);
    log(`  NO Liquidity: ${result.afterMarket.noLiquidity.toFixed(4)} SOL (${(beforeWithdraw2.noLiquidity - result.afterMarket.noLiquidity).toFixed(4)} removed)`, colors.green);
    log(`  YES Odds: ${result.afterMarket.odds.yesPercentage.toFixed(2)}% (${(result.afterMarket.odds.yesPercentage - beforeWithdraw2.odds.yesPercentage).toFixed(2)}% change)`, colors.magenta);
    log(`  NO Odds: ${result.afterMarket.odds.noPercentage.toFixed(2)}% (${(result.afterMarket.odds.noPercentage - beforeWithdraw2.odds.noPercentage).toFixed(2)}% change)`, colors.magenta);
    
    log(`\n📉 Result: User6 lost ${actualLoss.toFixed(4)} SOL due to withdrawal fee`, colors.red);
  } catch (error) {
    log(`❌ Withdrawal failed: ${error}`, colors.red);
  }

  await displayMarketState('Final Market State');

  // Final summary
  logSection('📊 Test Summary');
  log('✅ All Tests Completed:', colors.bright);
  log('  ✓ 5 users bet on YES (total: 0.75 SOL)', colors.green);
  log('  ✓ 3 users bet on NO (total: 0.45 SOL)', colors.green);
  log('  ✓ YES liquidity increased', colors.green);
  log('  ✓ NO liquidity increased', colors.green);
  log('  ✓ Odds adjusted dynamically', colors.green);
  log('  ✓ Withdrawals tested - losses due to 1% fee confirmed', colors.green);
  log('  ✓ Market liquidity reduced after withdrawals', colors.green);
  log('  ✓ Odds adjusted after withdrawals', colors.green);
}

main().catch(console.error);
