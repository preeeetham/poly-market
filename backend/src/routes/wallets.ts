/**
 * Wallet management routes
 */

import { Router, Request, Response } from 'express';
import { Keypair, PublicKey } from '@solana/web3.js';
import {
  getBalance,
  requestAirdrop,
  accountExists,
} from '../utils/solana.js';

const router = Router();

/**
 * POST /api/wallets/generate
 * Generate a new wallet keypair
 */
router.post('/generate', (req: Request, res: Response) => {
  try {
    const keypair = Keypair.generate();
    
    res.json({
      publicKey: keypair.publicKey.toBase58(),
      secretKey: Buffer.from(keypair.secretKey).toString('base64'),
      // Note: In production, never return secret key in response
      // This is for devnet testing only
    });
  } catch (error) {
    console.error('Error generating wallet:', error);
    res.status(500).json({ error: 'Failed to generate wallet' });
  }
});

/**
 * GET /api/wallets/:pubkey/balance
 * Get wallet balance
 */
router.get('/:pubkey/balance', async (req: Request, res: Response) => {
  try {
    const pubkey = new PublicKey(req.params.pubkey);
    const balance = await getBalance(pubkey);

    res.json({
      pubkey: pubkey.toBase58(),
      balance,
      balanceLamports: balance * 1_000_000_000,
    });
  } catch (error) {
    console.error('Error fetching balance:', error);
    res.status(500).json({ error: 'Failed to fetch balance' });
  }
});

/**
 * POST /api/wallets/:pubkey/airdrop
 * Request airdrop (devnet only)
 */
router.post('/:pubkey/airdrop', async (req: Request, res: Response) => {
  try {
    const pubkey = new PublicKey(req.params.pubkey);
    const amount = parseFloat(req.body.amount || '1'); // Default 1 SOL

    const signature = await requestAirdrop(pubkey, amount);

    res.json({
      signature,
      amount,
      message: `Airdrop of ${amount} SOL requested`,
    });
  } catch (error) {
    console.error('Error requesting airdrop:', error);
    res.status(500).json({ error: 'Failed to request airdrop' });
  }
});

/**
 * GET /api/wallets/:pubkey/exists
 * Check if account exists
 */
router.get('/:pubkey/exists', async (req: Request, res: Response) => {
  try {
    const pubkey = new PublicKey(req.params.pubkey);
    const exists = await accountExists(pubkey);

    res.json({
      pubkey: pubkey.toBase58(),
      exists,
    });
  } catch (error) {
    console.error('Error checking account:', error);
    res.status(500).json({ error: 'Failed to check account' });
  }
});

export default router;

