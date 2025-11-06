/**
 * Configuration management for the backend
 */

import dotenv from 'dotenv';

dotenv.config();

export const config = {
  solana: {
    rpcUrl: process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com',
    rpcFallbackUrl: process.env.SOLANA_RPC_FALLBACK_URL || 'https://rpc.ankr.com/solana_devnet',
    programId: process.env.PROGRAM_ID || '4UedL1ASHVoxN3xrZnmAhRZkd5RRSGa35hZK4eaoSnrZ',
    commitment: 'confirmed' as const,
  },
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
  },
  database: {
    path: process.env.DATABASE_PATH || './data/polymarket.db',
  },
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
  cache: {
    ttlMs: parseInt(process.env.CACHE_TTL_MS || '2000', 10),
  },
  market: {
    minBetAmountSol: parseFloat(process.env.MIN_BET_AMOUNT_SOL || '0.01'),
    withdrawalFeePercent: parseFloat(process.env.WITHDRAWAL_FEE_PERCENT || '1'),
  },
};

