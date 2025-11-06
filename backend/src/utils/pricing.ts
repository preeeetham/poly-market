/**
 * Dynamic AMM pricing calculations for prediction markets
 */

import { MarketOdds, PriceImpact } from '../../../shared/types.js';

/**
 * Calculate current market odds based on liquidity pools
 */
export function calculateOdds(
  yesLiquidity: number,
  noLiquidity: number
): MarketOdds {
  const totalLiquidity = yesLiquidity + noLiquidity;

  if (totalLiquidity === 0) {
    // No liquidity yet - default to 50/50
    return {
      yesPrice: 0.5,
      noPrice: 0.5,
      yesPercentage: 50,
      noPercentage: 50,
      yesLiquidity: 0,
      noLiquidity: 0,
      totalLiquidity: 0,
    };
  }

  const yesPrice = yesLiquidity / totalLiquidity;
  const noPrice = noLiquidity / totalLiquidity;

  return {
    yesPrice,
    noPrice,
    yesPercentage: yesPrice * 100,
    noPercentage: noPrice * 100,
    yesLiquidity,
    noLiquidity,
    totalLiquidity,
  };
}

/**
 * Calculate price impact of a bet
 */
export function calculatePriceImpact(
  betAmount: number, // in lamports
  outcome: boolean, // true = YES, false = NO
  currentYesLiquidity: number,
  currentNoLiquidity: number
): PriceImpact {
  const currentOdds = calculateOdds(currentYesLiquidity, currentNoLiquidity);

  // Calculate new liquidity after bet
  let newYesLiquidity = currentYesLiquidity;
  let newNoLiquidity = currentNoLiquidity;

  if (outcome) {
    newYesLiquidity += betAmount;
  } else {
    newNoLiquidity += betAmount;
  }

  const newOdds = calculateOdds(newYesLiquidity, newNoLiquidity);

  // Calculate price impact percentage
  const priceImpactPercent = outcome
    ? Math.abs(newOdds.yesPercentage - currentOdds.yesPercentage)
    : Math.abs(newOdds.noPercentage - currentOdds.noPercentage);

  // Calculate shares received (simplified - in reality this is more complex for AMM)
  const currentPrice = outcome ? currentOdds.yesPrice : currentOdds.noPrice;
  const sharesReceived = betAmount / currentPrice;

  // Calculate potential payout if this outcome wins
  const losingPool = outcome ? currentNoLiquidity : currentYesLiquidity;
  const winningPool = outcome ? newYesLiquidity : newNoLiquidity;
  const potentialPayout =
    winningPool > 0
      ? betAmount + (betAmount / winningPool) * losingPool
      : betAmount;

  return {
    betAmount,
    outcome,
    currentOdds,
    newOdds,
    priceImpactPercent,
    sharesReceived,
    potentialPayout,
  };
}

/**
 * Calculate payout for a winning bet
 */
export function calculatePayout(
  userStake: number, // in lamports
  winningPool: number, // in lamports
  losingPool: number // in lamports
): number {
  if (winningPool === 0 || losingPool === 0) {
    return userStake;
  }

  const share = (userStake * losingPool) / winningPool;
  return userStake + share;
}

/**
 * Check if slippage is acceptable
 */
export function checkSlippage(
  expectedOdds: MarketOdds,
  actualOdds: MarketOdds,
  outcome: boolean,
  maxSlippagePercent: number
): boolean {
  const expectedPrice = outcome ? expectedOdds.yesPrice : expectedOdds.noPrice;
  const actualPrice = outcome ? actualOdds.yesPrice : actualOdds.noPrice;

  const slippagePercent = Math.abs((actualPrice - expectedPrice) / expectedPrice) * 100;
  return slippagePercent <= maxSlippagePercent;
}

