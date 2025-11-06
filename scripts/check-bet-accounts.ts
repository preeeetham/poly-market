import { Connection, PublicKey } from '@solana/web3.js';
import { config } from '../backend/src/config.js';

const MARKET = '9YPvvWSrLtSTScogrERDF8cQ8rDKBTFQ1ZUSXPznbvae';
const USERS = [
  '6MAhMZtYsMgr7BPTxkGLvcNZ8ocbPjDPaeshhrjoVJvf', // User1
  'FSH2hFLpsVkJx6cvDUacxPqK1FZ2o4ssoVEv9X3irNF1', // User2
];

function deriveBetPDA(market: PublicKey, user: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from('bet'),
      market.toBuffer(),
      user.toBuffer(),
    ],
    new PublicKey(config.solana.programId)
  );
}

async function main() {
  const connection = new Connection(config.solana.rpcUrl, 'confirmed');
  const marketPubkey = new PublicKey(MARKET);
  
  for (const userStr of USERS) {
    const userPubkey = new PublicKey(userStr);
    const [betPDA, bump] = deriveBetPDA(marketPubkey, userPubkey);
    
    console.log(`\nUser: ${userStr.substring(0, 20)}...`);
    console.log(`Bet PDA: ${betPDA.toBase58()}`);
    console.log(`Bump: ${bump}`);
    
    const accountInfo = await connection.getAccountInfo(betPDA);
    if (accountInfo) {
      console.log(`✅ Bet account EXISTS!`);
      console.log(`   Owner: ${accountInfo.owner.toBase58()}`);
      console.log(`   Lamports: ${accountInfo.lamports}`);
      console.log(`   Data length: ${accountInfo.data.length}`);
    } else {
      console.log(`❌ Bet account does NOT exist`);
    }
  }
}

main().catch(console.error);
