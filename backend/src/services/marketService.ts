/**
 * Market service for blockchain operations
 */

import {
  PublicKey,
  Keypair,
  Transaction,
  SystemProgram,
} from '@solana/web3.js';
import { AnchorProvider, Wallet, BN } from '@coral-xyz/anchor';
import {
  getConnection,
  getProgram,
  deriveMarketPDA,
  deriveBetPDA,
  deriveEscrowPDA,
  solToLamports,
  lamportsToSol,
  getRecentBlockhash,
  accountExists,
  retryRpcOperation,
} from '../utils/solana.js';
import { calculateOdds, calculatePriceImpact } from '../utils/pricing.js';
import {
  upsertMarket,
  getMarket,
  storeTransaction,
} from '../db/database.js';
import { config } from '../config.js';
import { Market, BetAccount, MarketOdds } from '../../../shared/types.js';
import IDL from '../../idl/polymarket.json' assert { type: 'json' };

/**
 * Fetch market data from blockchain
 */
export async function fetchMarketFromChain(
  marketPubkey: PublicKey
): Promise<Market | null> {
  try {
    // Use getProgram utility which handles IDL correctly
    const { Wallet } = await import('@coral-xyz/anchor');
    const wallet = new Wallet(Keypair.generate());
    const program = getProgram(wallet);
    
    const accountInfo = await getConnection().getAccountInfo(marketPubkey);
    if (!accountInfo) return null;
    
    const market = await program.account.market.fetch(marketPubkey);

    return {
      pubkey: marketPubkey.toBase58(),
      creator: market.creator.toBase58(),
      question: market.question,
      description: market.description,
      expiryTimestamp: market.expiryTimestamp.toNumber(),
      yesLiquidity: lamportsToSol(market.yesLiquidity.toNumber()),
      noLiquidity: lamportsToSol(market.noLiquidity.toNumber()),
      isSettled: market.isSettled,
      outcome: market.outcome === null ? null : market.outcome,
      createdAt: Date.now() / 1000, // Approximate
    };
  } catch (error) {
    console.error('Error fetching market account:', error);
    return null;
  }
}

/**
 * Get market with cached data, refreshing from chain if needed
 */
export async function getMarketWithCache(
  marketPubkey: string,
  forceRefresh = false
): Promise<Market | null> {
  const cached = getMarket(marketPubkey);
  
  if (!forceRefresh && cached) {
    // Check if cache is still fresh (within TTL)
    const cacheAge = Date.now() - cached.createdAt * 1000;
    if (cacheAge < config.cache.ttlMs) {
      return cached;
    }
  }

  // Fetch from chain
  const market = await fetchMarketFromChain(new PublicKey(marketPubkey));
  if (market) {
    upsertMarket(market);
  }

  return market;
}

/**
 * Get current market odds
 */
export async function getMarketOdds(
  marketPubkey: string
): Promise<MarketOdds> {
  const market = await getMarketWithCache(marketPubkey, true);
  if (!market) {
    throw new Error('Market not found');
  }

  return calculateOdds(
    market.yesLiquidity * 1_000_000_000, // Convert to lamports
    market.noLiquidity * 1_000_000_000
  );
}

/**
 * Create market transaction
 */
export async function createMarketTransaction(
  creator: Keypair,
  question: string,
  description: string,
  expiryTimestamp: number
): Promise<Transaction> {
  const program = getProgram(new (await import('@coral-xyz/anchor')).Wallet(creator));
  const [marketPDA, bump] = deriveMarketPDA(question, creator.publicKey);

  const tx = await program.methods
    .initializeMarket(question, description, new BN(expiryTimestamp))
    .accounts({
      market: marketPDA,
      creator: creator.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .transaction();

  return tx;
}

/**
 * Place bet transaction
 */
export async function placeBetTransaction(
  user: Keypair,
  marketPubkey: PublicKey,
  amountSol: number,
  outcome: boolean
): Promise<Transaction> {
  const program = getProgram(new (await import('@coral-xyz/anchor')).Wallet(user));
  const amount = solToLamports(amountSol);
  
  const [betPDA] = deriveBetPDA(marketPubkey, user.publicKey);
  const [escrowPDA] = deriveEscrowPDA(marketPubkey);

  const tx = await program.methods
    .placeBet(new BN(amount), outcome)
    .accounts({
      market: marketPubkey,
      betAccount: betPDA,
      escrow: escrowPDA,
      user: user.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .transaction();

  return tx;
}

/**
 * Withdraw bet transaction
 */
export async function withdrawBetTransaction(
  user: Keypair,
  marketPubkey: PublicKey
): Promise<Transaction> {
  try {
    const { Wallet } = await import('@coral-xyz/anchor');
    const program = getProgram(new Wallet(user));
    
    const [betPDA] = deriveBetPDA(marketPubkey, user.publicKey);
    const [escrowPDA] = deriveEscrowPDA(marketPubkey);

    console.log('[withdrawBetTransaction] Creating instruction with:', {
      market: marketPubkey.toBase58(),
      betAccount: betPDA.toBase58(),
      escrow: escrowPDA.toBase58(),
      user: user.publicKey.toBase58(),
    });

    // Use .instruction() and manually build transaction to avoid Anchor's assertion errors
    const instruction = await program.methods
      .withdrawBet()
      .accounts({
        market: marketPubkey,
        betAccount: betPDA,
        escrow: escrowPDA,
        user: user.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    console.log('[withdrawBetTransaction] Instruction created successfully');
    const tx = new Transaction().add(instruction);
    return tx;
  } catch (error) {
    console.error('[withdrawBetTransaction] Error creating transaction:', error);
    if (error instanceof Error) {
      console.error('[withdrawBetTransaction] Error message:', error.message);
      console.error('[withdrawBetTransaction] Error stack:', error.stack);
    }
    throw error;
  }
}

/**
 * Settle market transaction
 */
export async function settleMarketTransaction(
  creator: Keypair,
  marketPubkey: PublicKey,
  outcome: boolean
): Promise<Transaction> {
  const { Wallet } = await import('@coral-xyz/anchor');
  const program = getProgram(new Wallet(creator));

  const instruction = await program.methods
    .settleMarket(outcome)
    .accounts({
      market: marketPubkey,
      creator: creator.publicKey,
    })
    .instruction();

  const tx = new Transaction().add(instruction);
  return tx;
}

/**
 * Claim winnings transaction
 */
export async function claimWinningsTransaction(
  user: Keypair,
  marketPubkey: PublicKey
): Promise<Transaction> {
  const { Wallet } = await import('@coral-xyz/anchor');
  const program = getProgram(new Wallet(user));
  
  const [betPDA] = deriveBetPDA(marketPubkey, user.publicKey);
  const [escrowPDA] = deriveEscrowPDA(marketPubkey);

  const instruction = await program.methods
    .claimWinnings()
    .accounts({
      market: marketPubkey,
      betAccount: betPDA,
      escrow: escrowPDA,
      user: user.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  const tx = new Transaction().add(instruction);
  return tx;
}

/**
 * Get user's bet account from chain
 */
export async function fetchBetAccountFromChain(
  marketPubkey: PublicKey,
  userPubkey: PublicKey
): Promise<BetAccount | null> {
  try {
    const [betPDA] = deriveBetPDA(marketPubkey, userPubkey);
    
    const exists = await accountExists(betPDA);
    if (!exists) {
      console.log(`[fetchBetAccountFromChain] Account ${betPDA.toBase58()} does not exist`);
      return null;
    }

    // Use getProgram utility which handles IDL correctly
    const { Wallet } = await import('@coral-xyz/anchor');
    const wallet = new Wallet(Keypair.generate());
    const program = getProgram(wallet);
    const betAccount = await program.account.betAccount.fetch(betPDA);

    return {
      pubkey: betPDA.toBase58(),
      user: betAccount.user.toBase58(),
      market: betAccount.market.toBase58(),
      outcome: betAccount.outcome,
      amount: lamportsToSol(betAccount.amount.toNumber()),
      isWithdrawn: betAccount.isWithdrawn,
    };
  } catch (error) {
    console.error('[fetchBetAccountFromChain] Error:', error);
    if (error instanceof Error) {
      console.error('[fetchBetAccountFromChain] Message:', error.message);
      console.error('[fetchBetAccountFromChain] Stack:', error.stack);
    }
    return null;
  }
}

