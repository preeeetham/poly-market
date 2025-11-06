/**
 * Market API routes
 */

import { Router, Request, Response } from 'express';
import { PublicKey, Keypair } from '@solana/web3.js';
import {
  getMarketWithCache,
  getMarketOdds,
  createMarketTransaction,
  placeBetTransaction,
  withdrawBetTransaction,
  settleMarketTransaction,
  claimWinningsTransaction,
  fetchBetAccountFromChain,
} from '../services/marketService.js';
import {
  getAllMarkets,
  getActiveMarkets,
  getUserBet,
  storeBet,
  storeTransaction,
} from '../db/database.js';
import {
  calculatePriceImpact,
  calculatePayout,
  calculateOdds,
} from '../utils/pricing.js';
import {
  getBalance,
  solToLamports,
  lamportsToSol,
  sendTransactionWithRetry,
  getRecentBlockhash,
} from '../utils/solana.js';
import { config } from '../config.js';
import {
  CreateMarketRequest,
  PlaceBetRequest,
  SettleMarketRequest,
  MarketResponse,
  CalculatePayoutResponse,
} from '../../../shared/types.js';

const router = Router();

/**
 * GET /api/markets
 * List all markets
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const activeOnly = req.query.active === 'true';
    const markets = activeOnly ? getActiveMarkets() : getAllMarkets();
    
    // Enrich with odds
    const marketsWithOdds = await Promise.all(
      markets.map(async (market) => {
        const odds = calculateOdds(
          market.yesLiquidity * 1_000_000_000,
          market.noLiquidity * 1_000_000_000
        );
        return { ...market, odds };
      })
    );

    res.json(marketsWithOdds);
  } catch (error) {
    console.error('Error fetching markets:', error);
    res.status(500).json({ error: 'Failed to fetch markets' });
  }
});

/**
 * GET /api/markets/:id
 * Get market details
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const marketPubkey = new PublicKey(req.params.id);
    const market = await getMarketWithCache(req.params.id, true);

    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    const odds = await getMarketOdds(req.params.id);
    
    // Get user bet if user pubkey provided
    let userBet = null;
    if (req.query.user) {
      try {
        const userPubkey = new PublicKey(req.query.user as string);
        userBet = await fetchBetAccountFromChain(marketPubkey, userPubkey);
      } catch {
        // Invalid user pubkey, ignore
      }
    }

    const response: MarketResponse = {
      ...market,
      odds,
      userBet,
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching market:', error);
    res.status(500).json({ error: 'Failed to fetch market' });
  }
});

/**
 * GET /api/markets/:id/odds
 * Get current market odds
 */
router.get('/:id/odds', async (req: Request, res: Response) => {
  try {
    const odds = await getMarketOdds(req.params.id);
    res.json(odds);
  } catch (error) {
    console.error('Error fetching odds:', error);
    res.status(500).json({ error: 'Failed to fetch odds' });
  }
});

/**
 * GET /api/markets/:id/price-impact
 * Calculate price impact of a bet
 */
router.get('/:id/price-impact', async (req: Request, res: Response) => {
  try {
    const market = await getMarketWithCache(req.params.id, true);
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    const betAmount = parseFloat(req.query.amount as string);
    const outcome = req.query.outcome === 'true';

    if (!betAmount || betAmount <= 0) {
      return res.status(400).json({ error: 'Invalid bet amount' });
    }

    const priceImpact = calculatePriceImpact(
      solToLamports(betAmount),
      outcome,
      solToLamports(market.yesLiquidity),
      solToLamports(market.noLiquidity)
    );

    res.json(priceImpact);
  } catch (error) {
    console.error('Error calculating price impact:', error);
    res.status(500).json({ error: 'Failed to calculate price impact' });
  }
});

/**
 * GET /api/markets/:id/calculate-payout
 * Calculate potential payout for a bet
 */
router.get('/:id/calculate-payout', async (req: Request, res: Response) => {
  try {
    const market = await getMarketWithCache(req.params.id, true);
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    const userStake = parseFloat(req.query.stake as string);
    const outcome = req.query.outcome === 'true';

    if (!userStake || userStake <= 0) {
      return res.status(400).json({ error: 'Invalid stake amount' });
    }

    const winningPool = outcome
      ? solToLamports(market.yesLiquidity + userStake)
      : solToLamports(market.noLiquidity + userStake);
    const losingPool = outcome
      ? solToLamports(market.noLiquidity)
      : solToLamports(market.yesLiquidity);

    const potentialPayout = calculatePayout(
      solToLamports(userStake),
      winningPool,
      losingPool
    );

    const response: CalculatePayoutResponse = {
      userStake,
      potentialPayout: lamportsToSol(potentialPayout),
      profit: lamportsToSol(potentialPayout) - userStake,
      returnPercent: ((lamportsToSol(potentialPayout) - userStake) / userStake) * 100,
    };

    res.json(response);
  } catch (error) {
    console.error('Error calculating payout:', error);
    res.status(500).json({ error: 'Failed to calculate payout' });
  }
});

/**
 * POST /api/markets
 * Create a new market
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const body: CreateMarketRequest = req.body;
    const { question, description, expiryTimestamp } = body;

    // Validate input
    if (!question || question.length === 0 || question.length > 200) {
      return res.status(400).json({ error: 'Invalid question length' });
    }

    if (expiryTimestamp <= Date.now() / 1000) {
      return res.status(400).json({ error: 'Expiry time must be in the future' });
    }

    // Get creator keypair from request (in production, this would come from signed message)
    const creatorPubkey = req.body.creator;
    if (!creatorPubkey) {
      return res.status(400).json({ error: 'Creator pubkey required' });
    }

    // For now, we'll return the transaction for client signing
    // In production, you'd validate the creator's signature
    const creator = Keypair.fromSecretKey(
      Buffer.from(req.body.creatorSecretKey, 'base64')
    );

    const transaction = await createMarketTransaction(
      creator,
      question,
      description,
      expiryTimestamp
    );

    transaction.recentBlockhash = await getRecentBlockhash();
    transaction.feePayer = creator.publicKey;

    // Serialize transaction for client
    const serialized = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    res.json({
      transaction: serialized.toString('base64'),
      marketPubkey: (await import('../utils/solana.js')).deriveMarketPDA(question, creator.publicKey)[0].toBase58(),
    });
  } catch (error) {
    console.error('Error creating market:', error);
    res.status(500).json({ error: 'Failed to create market' });
  }
});

/**
 * POST /api/markets/:id/bet
 * Place a bet
 */
router.post('/:id/bet', async (req: Request, res: Response) => {
  try {
    const marketPubkey = new PublicKey(req.params.id);
    const body: PlaceBetRequest = req.body;
    const { amount, outcome, maxSlippagePercent = 5 } = body;

    // Validate bet amount
    if (!amount || amount < config.market.minBetAmountSol) {
      return res.status(400).json({
        error: `Bet amount must be at least ${config.market.minBetAmountSol} SOL`,
      });
    }

    // Get user keypair
    const user = Keypair.fromSecretKey(
      Buffer.from(req.body.userSecretKey, 'base64')
    );

    // Check user balance
    const balance = await getBalance(user.publicKey);
    if (balance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    // Get current market state
    const market = await getMarketWithCache(req.params.id, true);
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    // Check slippage
    const currentOdds = calculateOdds(
      solToLamports(market.yesLiquidity),
      solToLamports(market.noLiquidity)
    );

    const priceImpact = calculatePriceImpact(
      solToLamports(amount),
      outcome,
      solToLamports(market.yesLiquidity),
      solToLamports(market.noLiquidity)
    );

    if (priceImpact.priceImpactPercent > maxSlippagePercent) {
      return res.status(400).json({
        error: `Price impact too high: ${priceImpact.priceImpactPercent.toFixed(2)}%`,
        priceImpact,
      });
    }

    // Create transaction
    const transaction = await placeBetTransaction(
      user,
      marketPubkey,
      amount,
      outcome
    );

    transaction.recentBlockhash = await getRecentBlockhash();
    transaction.feePayer = user.publicKey;

    // Serialize for client signing
    const serialized = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    res.json({
      transaction: serialized.toString('base64'),
      priceImpact,
      currentOdds,
    });
  } catch (error) {
    console.error('Error placing bet:', error);
    res.status(500).json({ error: 'Failed to place bet' });
  }
});

/**
 * POST /api/markets/:id/withdraw
 * Withdraw a bet
 */
router.post('/:id/withdraw', async (req: Request, res: Response) => {
  try {
    const marketPubkey = new PublicKey(req.params.id);
    const user = Keypair.fromSecretKey(
      Buffer.from(req.body.userSecretKey, 'base64')
    );

    // Check if user has a bet
    const betAccount = await fetchBetAccountFromChain(marketPubkey, user.publicKey);
    if (!betAccount || betAccount.isWithdrawn) {
      return res.status(400).json({ error: 'No active bet to withdraw' });
    }

    const transaction = await withdrawBetTransaction(user, marketPubkey);
    transaction.recentBlockhash = await getRecentBlockhash();
    transaction.feePayer = user.publicKey;

    const serialized = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    res.json({
      transaction: serialized.toString('base64'),
    });
  } catch (error) {
    console.error('Error withdrawing bet:', error);
    res.status(500).json({ error: 'Failed to withdraw bet' });
  }
});

/**
 * POST /api/markets/:id/settle
 * Settle a market
 */
router.post('/:id/settle', async (req: Request, res: Response) => {
  try {
    const marketPubkey = new PublicKey(req.params.id);
    const body: SettleMarketRequest = req.body;
    const { outcome } = body;

    const market = await getMarketWithCache(req.params.id, true);
    if (!market) {
      return res.status(404).json({ error: 'Market not found' });
    }

    // Get creator keypair
    const creator = Keypair.fromSecretKey(
      Buffer.from(req.body.creatorSecretKey, 'base64')
    );

    if (creator.publicKey.toBase58() !== market.creator) {
      return res.status(403).json({ error: 'Only creator can settle market' });
    }

    const transaction = await settleMarketTransaction(
      creator,
      marketPubkey,
      outcome
    );

    transaction.recentBlockhash = await getRecentBlockhash();
    transaction.feePayer = creator.publicKey;

    const serialized = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    res.json({
      transaction: serialized.toString('base64'),
    });
  } catch (error) {
    console.error('Error settling market:', error);
    res.status(500).json({ error: 'Failed to settle market' });
  }
});

/**
 * POST /api/markets/:id/claim
 * Claim winnings
 */
router.post('/:id/claim', async (req: Request, res: Response) => {
  try {
    const marketPubkey = new PublicKey(req.params.id);
    const user = Keypair.fromSecretKey(
      Buffer.from(req.body.userSecretKey, 'base64')
    );

    const market = await getMarketWithCache(req.params.id, true);
    if (!market || !market.isSettled) {
      return res.status(400).json({ error: 'Market not settled' });
    }

    const betAccount = await fetchBetAccountFromChain(marketPubkey, user.publicKey);
    if (!betAccount || betAccount.isWithdrawn) {
      return res.status(400).json({ error: 'No bet to claim' });
    }

    if (betAccount.outcome !== market.outcome) {
      return res.status(400).json({ error: 'Not a winning bet' });
    }

    const transaction = await claimWinningsTransaction(user, marketPubkey);
    transaction.recentBlockhash = await getRecentBlockhash();
    transaction.feePayer = user.publicKey;

    const serialized = transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    res.json({
      transaction: serialized.toString('base64'),
    });
  } catch (error) {
    console.error('Error claiming winnings:', error);
    res.status(500).json({ error: 'Failed to claim winnings' });
  }
});

export default router;

