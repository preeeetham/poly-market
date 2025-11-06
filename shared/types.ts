/**
 * Shared TypeScript types for PolyMarket platform
 */

export interface Market {
  pubkey: string;
  creator: string;
  question: string;
  description: string;
  expiryTimestamp: number;
  yesLiquidity: number;
  noLiquidity: number;
  isSettled: boolean;
  outcome: boolean | null;
  createdAt: number;
}

export interface BetAccount {
  pubkey: string;
  user: string;
  market: string;
  outcome: boolean;
  amount: number;
  isWithdrawn: boolean;
}

export interface MarketOdds {
  yesPrice: number;
  noPrice: number;
  yesPercentage: number;
  noPercentage: number;
  yesLiquidity: number;
  noLiquidity: number;
  totalLiquidity: number;
}

export interface PriceImpact {
  betAmount: number;
  outcome: boolean;
  currentOdds: MarketOdds;
  newOdds: MarketOdds;
  priceImpactPercent: number;
  sharesReceived: number;
  potentialPayout: number;
}

export interface CreateMarketRequest {
  question: string;
  description: string;
  expiryTimestamp: number;
}

export interface PlaceBetRequest {
  amount: number; // in SOL
  outcome: boolean; // true = YES, false = NO
  maxSlippagePercent?: number; // optional slippage protection
}

export interface WithdrawBetRequest {
  // No additional params needed - user and market are inferred
}

export interface SettleMarketRequest {
  outcome: boolean; // true = YES, false = NO
}

export interface TransactionResponse {
  signature: string;
  success: boolean;
  error?: string;
}

export interface MarketResponse extends Market {
  odds: MarketOdds;
  userBet?: BetAccount | null;
}

export interface CalculatePayoutResponse {
  userStake: number;
  potentialPayout: number;
  profit: number;
  returnPercent: number;
}

