/**
 * Test script for PolyMarket features using main wallet
 * 
 * Usage: bun run scripts/test-features.ts
 */

import { loadMainWallet, getMainWalletSecretKey } from './load-main-wallet.js';
import { getConnection, getBalance } from '../backend/src/utils/solana.js';
import { PublicKey } from '@solana/web3.js';

const API_BASE = 'http://localhost:3000/api';
const WALLET_PUBKEY = '9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs';
const SECRET_KEY = getMainWalletSecretKey();

// Colors for console output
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
  logSection('🔍 Checking Backend Server');
  
  try {
    const response = await fetch(`${API_BASE.replace('/api', '')}/health`);
    if (response.ok) {
      const data = await response.json();
      log('✅ Backend server is running', colors.green);
      log(`   Status: ${data.status}`, colors.cyan);
      return true;
    }
  } catch (error) {
    log('❌ Backend server is not running', colors.red);
    log('   Please start it with: cd backend && bun run dev', colors.yellow);
    return false;
  }
  return false;
}

async function checkWalletBalance() {
  logSection('💰 Checking Wallet Balance');
  
  try {
    const keypair = loadMainWallet();
    const balance = await getBalance(keypair.publicKey);
    log(`Public Key: ${keypair.publicKey.toBase58()}`, colors.cyan);
    log(`Balance: ${balance.toFixed(4)} SOL`, colors.green);
    
    if (balance < 0.1) {
      log('⚠️  Low balance! Consider requesting an airdrop.', colors.yellow);
      return false;
    }
    return true;
  } catch (error) {
    log(`❌ Error checking balance: ${error}`, colors.red);
    return false;
  }
}

async function createMarket() {
  logSection('📊 Creating a Test Market');
  
  const expiryTimestamp = Math.floor(Date.now() / 1000) + (365 * 24 * 60 * 60); // 1 year from now
  
  const marketData = {
    question: 'Will Bitcoin reach $100,000 by end of 2025?',
    description: 'This is a test market to verify the platform functionality. The market will settle based on Bitcoin\'s price at the end of 2025.',
    expiryTimestamp,
    creator: WALLET_PUBKEY,
    creatorSecretKey: SECRET_KEY,
  };

  try {
    log('Creating market...', colors.cyan);
    log(`Question: ${marketData.question}`, colors.cyan);
    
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
    log('✅ Market created successfully!', colors.green);
    log(`Market Pubkey: ${result.marketPubkey}`, colors.cyan);
    log(`Transaction: ${result.transaction.substring(0, 50)}...`, colors.cyan);
    
    log('\n⚠️  Note: You need to sign and submit the transaction', colors.yellow);
    log('   The transaction is returned in base64 format', colors.yellow);
    
    return result.marketPubkey;
  } catch (error) {
    log(`❌ Error creating market: ${error}`, colors.red);
    return null;
  }
}

async function getMarketDetails(marketPubkey: string) {
  logSection('📋 Getting Market Details');
  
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
    log(`❌ Error fetching market: ${error}`, colors.red);
    return null;
  }
}

async function getMarketOdds(marketPubkey: string) {
  logSection('📈 Getting Market Odds');
  
  try {
    const response = await fetch(`${API_BASE}/markets/${marketPubkey}/odds`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch odds');
    }

    const odds = await response.json();
    
    log('Current Odds:', colors.cyan);
    log(`  YES Price: ${odds.yesPrice.toFixed(4)} (${odds.yesPercentage.toFixed(2)}%)`, colors.green);
    log(`  NO Price: ${odds.noPrice.toFixed(4)} (${odds.noPercentage.toFixed(2)}%)`, colors.green);
    log(`  Total Liquidity: ${odds.totalLiquidity.toFixed(4)} SOL`, colors.cyan);
    
    return odds;
  } catch (error) {
    log(`❌ Error fetching odds: ${error}`, colors.red);
    return null;
  }
}

async function calculatePriceImpact(marketPubkey: string, amount: number, outcome: boolean) {
  logSection('💹 Calculating Price Impact');
  
  try {
    const response = await fetch(
      `${API_BASE}/markets/${marketPubkey}/price-impact?amount=${amount}&outcome=${outcome}`
    );
    
    if (!response.ok) {
      throw new Error('Failed to calculate price impact');
    }

    const impact = await response.json();
    
    log(`Bet Amount: ${impact.betAmount} SOL on ${impact.outcome ? 'YES' : 'NO'}`, colors.cyan);
    log(`Price Impact: ${impact.priceImpactPercent.toFixed(2)}%`, colors.yellow);
    log(`Shares Received: ${impact.sharesReceived.toFixed(4)}`, colors.cyan);
    log(`Potential Payout: ${impact.potentialPayout.toFixed(4)} SOL`, colors.green);
    
    log('\nCurrent vs New Odds:', colors.cyan);
    log(`  YES: ${impact.currentOdds.yesPercentage.toFixed(2)}% → ${impact.newOdds.yesPercentage.toFixed(2)}%`, colors.cyan);
    log(`  NO: ${impact.currentOdds.noPercentage.toFixed(2)}% → ${impact.newOdds.noPercentage.toFixed(2)}%`, colors.cyan);
    
    return impact;
  } catch (error) {
    log(`❌ Error calculating price impact: ${error}`, colors.red);
    return null;
  }
}

async function placeBet(marketPubkey: string, amount: number, outcome: boolean) {
  logSection(`🎲 Placing Bet: ${amount} SOL on ${outcome ? 'YES' : 'NO'}`);
  
  const betData = {
    amount,
    outcome,
    maxSlippagePercent: 5,
    userSecretKey: SECRET_KEY,
  };

  try {
    log(`Placing ${amount} SOL bet on ${outcome ? 'YES' : 'NO'}...`, colors.cyan);
    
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
    log('✅ Bet transaction created!', colors.green);
    log(`Transaction: ${result.transaction.substring(0, 50)}...`, colors.cyan);
    log(`Price Impact: ${result.priceImpact.priceImpactPercent.toFixed(2)}%`, colors.yellow);
    
    log('\n⚠️  Note: You need to sign and submit the transaction', colors.yellow);
    
    return result;
  } catch (error) {
    log(`❌ Error placing bet: ${error}`, colors.red);
    return null;
  }
}

async function calculatePayout(marketPubkey: string, stake: number, outcome: boolean) {
  logSection('💵 Calculating Potential Payout');
  
  try {
    const response = await fetch(
      `${API_BASE}/markets/${marketPubkey}/calculate-payout?stake=${stake}&outcome=${outcome}`
    );
    
    if (!response.ok) {
      throw new Error('Failed to calculate payout');
    }

    const payout = await response.json();
    
    log(`Stake: ${payout.userStake} SOL`, colors.cyan);
    log(`Potential Payout: ${payout.potentialPayout.toFixed(4)} SOL`, colors.green);
    log(`Profit: ${payout.profit.toFixed(4)} SOL`, colors.green);
    log(`Return: ${payout.returnPercent.toFixed(2)}%`, colors.green);
    
    return payout;
  } catch (error) {
    log(`❌ Error calculating payout: ${error}`, colors.red);
    return null;
  }
}

async function listMarkets() {
  logSection('📊 Listing All Markets');
  
  try {
    const response = await fetch(`${API_BASE}/markets?active=true`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch markets');
    }

    const markets = await response.json();
    
    log(`Found ${markets.length} active market(s)`, colors.cyan);
    
    markets.forEach((market: any, index: number) => {
      log(`\n${index + 1}. ${market.question}`, colors.bright);
      log(`   Pubkey: ${market.pubkey}`, colors.cyan);
      log(`   YES: ${market.yesLiquidity.toFixed(4)} SOL | NO: ${market.noLiquidity.toFixed(4)} SOL`, colors.cyan);
      log(`   Odds: YES ${market.odds.yesPercentage.toFixed(1)}% / NO ${market.odds.noPercentage.toFixed(1)}%`, colors.green);
    });
    
    return markets;
  } catch (error) {
    log(`❌ Error listing markets: ${error}`, colors.red);
    return [];
  }
}

async function main() {
  console.clear();
  log('╔══════════════════════════════════════════════════════════╗', colors.bright);
  log('║     PolyMarket Feature Testing Suite                    ║', colors.bright);
  log('╚══════════════════════════════════════════════════════════╝', colors.bright);

  // Check backend
  const backendRunning = await checkBackend();
  if (!backendRunning) {
    log('\n❌ Cannot proceed without backend server', colors.red);
    process.exit(1);
  }

  // Check wallet
  const hasBalance = await checkWalletBalance();
  if (!hasBalance) {
    log('\n⚠️  Proceeding with low balance - some features may fail', colors.yellow);
  }

  // List existing markets
  await listMarkets();

  // Test creating a market (will return transaction to sign)
  const marketPubkey = await createMarket();
  
  if (marketPubkey) {
    // Wait a bit for transaction to process
    log('\n⏳ Waiting 3 seconds for market to be created...', colors.yellow);
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Get market details
    await getMarketDetails(marketPubkey);
    
    // Get odds
    await getMarketOdds(marketPubkey);
    
    // Calculate price impact for a bet
    await calculatePriceImpact(marketPubkey, 0.1, true);
    
    // Calculate potential payout
    await calculatePayout(marketPubkey, 0.1, true);
    
    // Place a bet (will return transaction to sign)
    await placeBet(marketPubkey, 0.1, true);
    
    logSection('✅ Feature Testing Complete');
    log('Note: Transactions need to be signed and submitted on-chain', colors.yellow);
    log('The API returns unsigned transactions that must be signed client-side', colors.yellow);
  }

  log('\n' + '═'.repeat(60), colors.cyan);
  log('📝 Next Steps:', colors.bright);
  log('  1. Sign the returned transactions using your wallet', colors.cyan);
  log('  2. Submit them to the blockchain', colors.cyan);
  log('  3. Wait for confirmation', colors.cyan);
  log('  4. Check market state again to see updates', colors.cyan);
  log('═'.repeat(60) + '\n', colors.cyan);
}

main().catch(console.error);

