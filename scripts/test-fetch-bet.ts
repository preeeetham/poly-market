import { PublicKey, Keypair } from '@solana/web3.js';
import { getProgram } from './backend/src/utils/solana.js';
import { deriveBetPDA } from './backend/src/utils/solana.js';
import { Wallet } from '@coral-xyz/anchor';

const MARKET = '9YPvvWSrLtSTScogrERDF8cQ8rDKBTFQ1ZUSXPznbvae';
const USER = '6MAhMZtYsMgr7BPTxkGLvcNZ8ocbPjDPaeshhrjoVJvf';

async function main() {
  try {
    const marketPubkey = new PublicKey(MARKET);
    const userPubkey = new PublicKey(USER);
    const [betPDA] = deriveBetPDA(marketPubkey, userPubkey);
    
    console.log(`Bet PDA: ${betPDA.toBase58()}`);
    
    const wallet = new Wallet(Keypair.generate());
    const program = getProgram(wallet);
    
    console.log('Fetching bet account...');
    const betAccount = await program.account.betAccount.fetch(betPDA);
    
    console.log('✅ Success!');
    console.log(`User: ${betAccount.user.toBase58()}`);
    console.log(`Amount: ${betAccount.amount.toString()}`);
    console.log(`Outcome: ${betAccount.outcome}`);
    console.log(`Is Withdrawn: ${betAccount.isWithdrawn}`);
  } catch (error) {
    console.error('❌ Error:', error);
    if (error instanceof Error) {
      console.error('Message:', error.message);
      console.error('Stack:', error.stack);
    }
  }
}

main().catch(console.error);
