import { Connection, PublicKey, Keypair, Transaction } from '@solana/web3.js';
import { AnchorProvider, Wallet, Program } from '@coral-xyz/anchor';
import { config } from '../backend/src/config.js';
import { deriveBetPDA, deriveEscrowPDA } from '../backend/src/utils/solana.js';
import IDL from '../backend/idl/polymarket.json' assert { type: 'json' };
import * as fs from 'fs';

const MARKET = '9YPvvWSrLtSTScogrERDF8cQ8rDKBTFQ1ZUSXPznbvae';

async function main() {
  try {
    const connection = new Connection(config.solana.rpcUrl, 'confirmed');
    const marketPubkey = new PublicKey(MARKET);
    
    // Load user1 wallet
    const testWallets = JSON.parse(fs.readFileSync('keypairs/test-wallets.json', 'utf-8'));
    const userSecretKey = Buffer.from(testWallets.user1.secretKey, 'base64');
    const user = Keypair.fromSecretKey(userSecretKey);
    
    console.log(`User: ${user.publicKey.toBase58()}`);
    
    const [betPDA] = deriveBetPDA(marketPubkey, user.publicKey);
    const [escrowPDA] = deriveEscrowPDA(marketPubkey);
    
    console.log(`Bet PDA: ${betPDA.toBase58()}`);
    console.log(`Escrow PDA: ${escrowPDA.toBase58()}`);
    
    // Create program
    const wallet = new Wallet(user);
    const provider = new AnchorProvider(connection, wallet, { commitment: 'confirmed' });
    const programId = new PublicKey(config.solana.programId);
    const program = new Program(IDL as any, programId, provider);
    
    console.log(`\nCreating withdraw instruction...`);
    
    // Try to create instruction
    const instruction = await program.methods
      .withdrawBet()
      .accounts({
        market: marketPubkey,
        betAccount: betPDA,
        escrow: escrowPDA,
        user: user.publicKey,
        systemProgram: PublicKey.default, // This will be replaced
      })
      .instruction();
    
    console.log(`✅ Instruction created successfully!`);
    console.log(`Instruction keys: ${instruction.keys.length}`);
    
    // Try to simulate
    console.log(`\nSimulating transaction...`);
    const simulation = await connection.simulateTransaction(
      new Transaction().add(instruction)
    );
    
    if (simulation.value.err) {
      console.error(`❌ Simulation error:`, simulation.value.err);
    } else {
      console.log(`✅ Simulation successful!`);
      console.log(`Logs:`, simulation.value.logs?.slice(0, 5));
    }
    
  } catch (error) {
    console.error(`\n❌ Error:`, error);
    if (error instanceof Error) {
      console.error(`Message:`, error.message);
      console.error(`Stack:`, error.stack);
    }
  }
}

main().catch(console.error);
