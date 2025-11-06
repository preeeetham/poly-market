/**
 * Check balances of all wallets that received SOL from main wallet
 * by examining recent transactions
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { getConnection, getBalance } from '../backend/src/utils/solana.js';

const MAIN_WALLET = '9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs';

async function main() {
  console.log('🔍 Checking wallet balances...\n');
  
  const connection = getConnection();
  const mainPubkey = new PublicKey(MAIN_WALLET);
  
  // Get recent signatures
  const signatures = await connection.getSignaturesForAddress(mainPubkey, { limit: 50 });
  
  console.log(`Found ${signatures.length} recent transactions from main wallet\n`);
  
  // Extract unique recipient addresses from transactions
  const recipients = new Set<string>();
  
  for (const sigInfo of signatures.slice(0, 30)) {
    try {
      const tx = await connection.getTransaction(sigInfo.signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      });
      
      if (tx && tx.transaction.message.accountKeys) {
        for (const account of tx.transaction.message.accountKeys) {
          const pubkey = account.pubkey.toBase58();
          // Skip system program and main wallet
          if (pubkey !== MAIN_WALLET && pubkey !== '11111111111111111111111111111111') {
            // Check if this account received lamports
            if (tx.meta && tx.meta.postBalances) {
              const accountIndex = tx.transaction.message.accountKeys.findIndex(
                a => a.pubkey.toBase58() === pubkey
              );
              if (accountIndex >= 0) {
                const preBalance = tx.meta.preBalances[accountIndex] || 0;
                const postBalance = tx.meta.postBalances[accountIndex] || 0;
                if (postBalance > preBalance) {
                  recipients.add(pubkey);
                }
              }
            }
          }
        }
      }
    } catch (error) {
      // Skip failed transactions
    }
  }
  
  console.log(`Found ${recipients.size} unique recipient wallets\n`);
  console.log('═'.repeat(80));
  console.log('💰 Wallet Balances:');
  console.log('═'.repeat(80));
  
  // Check main wallet first
  const mainBalance = await getBalance(mainPubkey);
  console.log(`\n📊 Main Wallet:`);
  console.log(`  Address: ${MAIN_WALLET}`);
  console.log(`  Balance: ${mainBalance.toFixed(4)} SOL`);
  console.log(`  Balance (lamports): ${(mainBalance * 1e9).toFixed(0)}`);
  
  // Check recipient wallets
  console.log(`\n📊 Recipient Wallets:`);
  let totalBalance = 0;
  let walletCount = 0;
  
  for (const recipient of Array.from(recipients).slice(0, 20)) {
    try {
      const balance = await getBalance(new PublicKey(recipient));
      totalBalance += balance;
      walletCount++;
      console.log(`\n  Wallet ${walletCount}:`);
      console.log(`    Address: ${recipient}`);
      console.log(`    Balance: ${balance.toFixed(4)} SOL`);
    } catch (error) {
      console.log(`\n  Wallet ${walletCount + 1}:`);
      console.log(`    Address: ${recipient}`);
      console.log(`    Balance: Error checking balance`);
    }
  }
  
  console.log('\n' + '═'.repeat(80));
  console.log(`\n📈 Summary:`);
  console.log(`  Main Wallet: ${mainBalance.toFixed(4)} SOL`);
  console.log(`  Recipient Wallets (${walletCount}): ${totalBalance.toFixed(4)} SOL`);
  console.log(`  Total: ${(mainBalance + totalBalance).toFixed(4)} SOL`);
  console.log('═'.repeat(80));
}

main().catch(console.error);

