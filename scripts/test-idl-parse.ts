import IDL from './backend/idl/polymarket.json' assert { type: 'json' };
import { PublicKey } from '@solana/web3.js';

console.log('Checking IDL structure...');
console.log('Metadata:', IDL.metadata);

// Check all accounts in instructions
IDL.instructions.forEach((ix: any) => {
  console.log(`\nInstruction: ${ix.name}`);
  ix.accounts?.forEach((acc: any) => {
    if (acc.name === 'systemProgram') {
      console.log(`  Account: ${acc.name} - checking if address is valid`);
    }
  });
});

// Try to create PublicKey from program ID
try {
  const programId = new PublicKey('4UedL1ASHVoxN3xrZnmAhRZkd5RRSGa35hZK4eaoSnrZ');
  console.log(`\n✅ Program ID is valid: ${programId.toBase58()}`);
} catch (error) {
  console.error(`\n❌ Program ID is invalid:`, error);
}
