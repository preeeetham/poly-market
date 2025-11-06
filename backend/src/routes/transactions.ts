/**
 * Transaction submission routes
 */

import { Router, Request, Response } from 'express';
import { submitTransaction, getTransactionStatus } from '../services/transactionService.js';

const router = Router();

/**
 * POST /api/transactions/submit
 * Submit a signed transaction
 */
router.post('/submit', async (req: Request, res: Response) => {
  try {
    const { transaction, marketPubkey, userPubkey } = req.body;

    if (!transaction) {
      return res.status(400).json({ error: 'Transaction required' });
    }

    const signature = await submitTransaction(
      transaction,
      marketPubkey,
      userPubkey
    );

    res.json({
      signature,
      success: true,
    });
  } catch (error) {
    console.error('Error submitting transaction:', error);
    res.status(500).json({
      error: 'Failed to submit transaction',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/transactions/:signature/status
 * Get transaction status
 */
router.get('/:signature/status', async (req: Request, res: Response) => {
  try {
    const status = await getTransactionStatus(req.params.signature);
    res.json(status);
  } catch (error) {
    console.error('Error fetching transaction status:', error);
    res.status(500).json({ error: 'Failed to fetch transaction status' });
  }
});

export default router;

