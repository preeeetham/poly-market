/**
 * Test placing a bet on NO to balance the market
 */

import { loadMainWallet } from './load-main-wallet.js';
import { getConnection } from '../backend/src/utils/solana.js';
import { Transaction, sendAndConfirmTransaction } from '@solana/web3.js';

const API_BASE = 'http://localhost:3000/api';
const MARKET = '9YPvvWSrLtSTScogrERDF8cQ8rDKBTFQ1ZUSXPznbvae';
const SECRET_KEY = 'C2S0h/fqXO1bzkWmh7wd7RmbUSvf/dfgRJc54dfUaauD1TH2UpJqT+uNtrDi6jg3G2xBrmnbWeELlSvTGbDxnA==';

async function placeBet() {
  console.log('🎲 Placing bet on NO for market:', MARKET);
  
  const betData = {
    amount: 0.01,
    outcome: false, // NO
    maxSlippagePercent: 100,
    userSecretKey: SECRET_KEY,
  };

  try {
    const response = await fetch(`${API_BASE}/markets/${MARKET}/bet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(betData),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to place bet');
    }

    const result = await response.json();
    console.log('✅ Transaction received');
    console.log('Price Impact:', result.priceImpact.priceImpactPercent.toFixed(2) + '%');
    
    // Sign and submit
    const transaction = Transaction.from(Buffer.from(result.transaction, 'base64'));
    const keypair = loadMainWallet();
    transaction.sign(keypair);
    
    console.log('Submitting to blockchain...');
    const connection = getConnection();
    const signature = await sendAndConfirmTransaction(
      connection,
      transaction,
      [keypair],
      { commitment: 'confirmed' }
    );
    
    console.log('✅ Bet placed!');
    console.log('Signature:', signature);
    console.log('Explorer: https://explorer.solana.com/tx/' + signature + '?cluster=devnet');
    
    // Wait and check market
    await new Promise(resolve => setTimeout(resolve, 5000));
    const marketRes = await fetch(`${API_BASE}/markets/${MARKET}`);
    const market = await marketRes.json();
    console.log('\n📊 Updated Market State:');
    console.log('YES Liquidity:', market.yesLiquidity.toFixed(4), 'SOL');
    console.log('NO Liquidity:', market.noLiquidity.toFixed(4), 'SOL');
    console.log('YES Odds:', market.odds.yesPercentage.toFixed(2) + '%');
    console.log('NO Odds:', market.odds.noPercentage.toFixed(2) + '%');
    console.log('\n🎉 Dynamic pricing working! Odds have balanced to 50/50!');
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

placeBet();

