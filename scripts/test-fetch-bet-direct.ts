import { Connection, PublicKey, Keypair } from '@solana/web3.js';
import { config } from '../backend/src/config.js';
import { deriveBetPDA } from '../backend/src/utils/solana.js';
import { getProgram } from '../backend/src/utils/solana.js';
import { Wallet } from '@coral-xyz/anchor';

const MARKET = '9YPvvWSrLtSTScogrERDF8cQ8rDKBTFQ1ZUSXPznbvae';
const USER = '6MAhMZtYsMgr7BPTxkGLvcNZ8ocbPjDPaeshhrjoVJvf';

async function main() {
  try {
    const connection = new Connection(config.solana.rpcUrl, 'confirmed');
    const marketPubkey = new PublicKey(MARKET);
    const userPubkey = new PublicKey(USER);
    const [betPDA] = deriveBetPDA(marketPubkey, userPubkey);
    
    console.log(`Market: ${MARKET}`);
    console.log(`User: ${USER}`);
    console.log(`Bet PDA: ${betPDA.toBase58()}`);
    
    // Check if account exists
    const accountInfo = await connection.getAccountInfo(betPDA);
    console.log(`\nAccount exists: ${accountInfo !== null}`);
    if (accountInfo) {
      console.log(`Owner: ${accountInfo.owner.toBase58()}`);
      console.log(`Lamports: ${accountInfo.lamports}`);
      console.log(`Data length: ${accountInfo.data.length}`);
    }
    
    // Try to fetch using getProgram
    console.log(`\nTrying to fetch with getProgram...`);
    const wallet = new Wallet(Keypair.generate());
    const program = getProgram(wallet);
    const betAccount = await program.account.betAccount.fetch(betPDA);
    
    console.log(`\n✅ Successfully fetched bet account!`);
    console.log(`User: ${betAccount.user.toBase58()}`);
    console.log(`Amount: ${betAccount.amount.toString()}`);
    console.log(`Outcome: ${betAccount.outcome}`);
    console.log(`Is Withdrawn: ${betAccount.isWithdrawn}`);
    console.log(`Bump: ${betAccount.bump}`);
  } catch (error) {
    console.error(`\n❌ Error:`, error);
    if (error instanceof Error) {
      console.error(`Message:`, error.message);
    }
  }
}

main().catch(console.error);
