/**
 * Integration tests for PolyMarket platform
 * 
 * Run with: bun test tests/integration.test.ts
 */

import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { AnchorProvider, Program, Wallet, BN } from '@coral-xyz/anchor';
import { config } from '../backend/src/config.js';
import {
  getConnection,
  getProgram,
  deriveMarketPDA,
  deriveBetPDA,
  solToLamports,
  lamportsToSol,
  requestAirdrop,
} from '../backend/src/utils/solana.js';
import { calculateOdds } from '../backend/src/utils/pricing.js';

// Note: These tests require the program to be deployed to Devnet
// and the IDL to be available

describe('PolyMarket Integration Tests', () => {
  let connection: Connection;
  let creator: Keypair;
  let user1: Keypair;
  let user2: Keypair;
  let program: Program;

  beforeAll(async () => {
    connection = getConnection();
    
    // Generate test keypairs
    creator = Keypair.generate();
    user1 = Keypair.generate();
    user2 = Keypair.generate();

    // Request airdrops
    console.log('Requesting airdrops for test accounts...');
    await requestAirdrop(creator.publicKey, 2);
    await requestAirdrop(user1.publicKey, 2);
    await requestAirdrop(user2.publicKey, 2);

    // Wait for confirmations
    await new Promise(resolve => setTimeout(resolve, 5000));

    program = getProgram(new Wallet(creator));
  });

  describe('Market Creation', () => {
    it('should create a new market', async () => {
      const question = 'Will Bitcoin reach $100k by 2025?';
      const description = 'Test market for integration testing';
      const expiryTimestamp = Math.floor(Date.now() / 1000) + 86400; // 24 hours from now

      const [marketPDA] = deriveMarketPDA(question, creator.publicKey);

      const tx = await program.methods
        .initializeMarket(question, description, new BN(expiryTimestamp))
        .accounts({
          market: marketPDA,
          creator: creator.publicKey,
          systemProgram: PublicKey.default, // Will be replaced by Anchor
        })
        .rpc();

      expect(tx).toBeDefined();

      // Verify market was created
      const market = await program.account.market.fetch(marketPDA);
      expect(market.question).toBe(question);
      expect(market.creator.toBase58()).toBe(creator.publicKey.toBase58());
      expect(market.yesLiquidity.toNumber()).toBe(0);
      expect(market.noLiquidity.toNumber()).toBe(0);
    });
  });

  describe('Bet Placement', () => {
    let marketPDA: PublicKey;

    beforeAll(async () => {
      const question = 'Test market for betting';
      [marketPDA] = deriveMarketPDA(question, creator.publicKey);
    });

    it('should place a bet on YES', async () => {
      const amount = solToLamports(0.1);
      const outcome = true; // YES

      const [betPDA] = deriveBetPDA(marketPDA, user1.publicKey);
      const [escrowPDA] = deriveEscrowPDA(marketPDA);

      const tx = await program.methods
        .placeBet(new BN(amount), outcome)
        .accounts({
          market: marketPDA,
          betAccount: betPDA,
          escrow: escrowPDA,
          user: user1.publicKey,
          systemProgram: PublicKey.default,
        })
        .signers([user1])
        .rpc();

      expect(tx).toBeDefined();

      // Verify bet was placed
      const market = await program.account.market.fetch(marketPDA);
      expect(market.yesLiquidity.toNumber()).toBe(amount);

      const betAccount = await program.account.betAccount.fetch(betPDA);
      expect(betAccount.amount.toNumber()).toBe(amount);
      expect(betAccount.outcome).toBe(true);
    });

    it('should place a bet on NO', async () => {
      const amount = solToLamports(0.05);
      const outcome = false; // NO

      const [betPDA] = deriveBetPDA(marketPDA, user2.publicKey);
      const [escrowPDA] = deriveEscrowPDA(marketPDA);

      const tx = await program.methods
        .placeBet(new BN(amount), outcome)
        .accounts({
          market: marketPDA,
          betAccount: betPDA,
          escrow: escrowPDA,
          user: user2.publicKey,
          systemProgram: PublicKey.default,
        })
        .signers([user2])
        .rpc();

      expect(tx).toBeDefined();

      // Verify bet was placed
      const market = await program.account.market.fetch(marketPDA);
      expect(market.noLiquidity.toNumber()).toBe(amount);
    });
  });

  describe('Odds Calculation', () => {
    it('should calculate correct odds based on liquidity', () => {
      const yesLiquidity = solToLamports(0.1);
      const noLiquidity = solToLamports(0.05);

      const odds = calculateOdds(yesLiquidity, noLiquidity);

      expect(odds.yesPrice).toBeCloseTo(0.6667, 3);
      expect(odds.noPrice).toBeCloseTo(0.3333, 3);
      expect(odds.yesPercentage).toBeCloseTo(66.67, 1);
      expect(odds.noPercentage).toBeCloseTo(33.33, 1);
    });
  });
});

// Helper function
function deriveEscrowPDA(market: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('escrow'), market.toBuffer()],
    new PublicKey(config.solana.programId)
  );
}

