/**
 * Database layer for market metadata and user activity tracking
 * Using Bun's built-in SQLite
 */

import { Database } from 'bun:sqlite';
import { config } from '../config.js';
import { Market, BetAccount } from '../../../shared/types.js';
import { PublicKey } from '@solana/web3.js';
import { lamportsToSol } from '../utils/solana.js';

let db: Database | null = null;

/**
 * Initialize database connection
 */
export function initDatabase(): void {
  if (db) return;

  db = new Database(config.database.path);
  
  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS markets (
      pubkey TEXT PRIMARY KEY,
      creator TEXT NOT NULL,
      question TEXT NOT NULL,
      description TEXT NOT NULL,
      expiry_timestamp INTEGER NOT NULL,
      yes_liquidity INTEGER NOT NULL DEFAULT 0,
      no_liquidity INTEGER NOT NULL DEFAULT 0,
      is_settled INTEGER NOT NULL DEFAULT 0,
      outcome INTEGER,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
    );

    CREATE TABLE IF NOT EXISTS bets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pubkey TEXT NOT NULL,
      user TEXT NOT NULL,
      market TEXT NOT NULL,
      outcome INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      is_withdrawn INTEGER NOT NULL DEFAULT 0,
      transaction_signature TEXT,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (market) REFERENCES markets(pubkey)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      signature TEXT PRIMARY KEY,
      market TEXT,
      user TEXT,
      type TEXT NOT NULL,
      amount INTEGER,
      outcome INTEGER,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
      FOREIGN KEY (market) REFERENCES markets(pubkey)
    );

    CREATE INDEX IF NOT EXISTS idx_markets_creator ON markets(creator);
    CREATE INDEX IF NOT EXISTS idx_markets_expiry ON markets(expiry_timestamp);
    CREATE INDEX IF NOT EXISTS idx_markets_settled ON markets(is_settled);
    CREATE INDEX IF NOT EXISTS idx_bets_user ON bets(user);
    CREATE INDEX IF NOT EXISTS idx_bets_market ON bets(market);
    CREATE INDEX IF NOT EXISTS idx_transactions_market ON transactions(market);
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user);
  `);
}

/**
 * Get database instance
 */
export function getDatabase(): Database {
  if (!db) {
    initDatabase();
  }
  return db!;
}

/**
 * Store or update market metadata
 */
export function upsertMarket(market: Market): void {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO markets (
      pubkey, creator, question, description, expiry_timestamp,
      yes_liquidity, no_liquidity, is_settled, outcome
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pubkey) DO UPDATE SET
      yes_liquidity = excluded.yes_liquidity,
      no_liquidity = excluded.no_liquidity,
      is_settled = excluded.is_settled,
      outcome = excluded.outcome
  `);

  stmt.run(
    market.pubkey,
    market.creator,
    market.question,
    market.description,
    market.expiryTimestamp,
    Math.floor(market.yesLiquidity * 1_000_000_000), // Convert SOL to lamports
    Math.floor(market.noLiquidity * 1_000_000_000),
    market.isSettled ? 1 : 0,
    market.outcome === null ? null : (market.outcome ? 1 : 0)
  );
}

/**
 * Get market by pubkey
 */
export function getMarket(pubkey: string): Market | null {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM markets WHERE pubkey = ?');
  const row = stmt.get(pubkey) as any;

  if (!row) return null;

  return {
    pubkey: row.pubkey,
    creator: row.creator,
    question: row.question,
    description: row.description,
    expiryTimestamp: row.expiry_timestamp,
    yesLiquidity: lamportsToSol(row.yes_liquidity),
    noLiquidity: lamportsToSol(row.no_liquidity),
    isSettled: row.is_settled === 1,
    outcome: row.outcome === null ? null : row.outcome === 1,
    createdAt: row.created_at,
  };
}

/**
 * Get all markets
 */
export function getAllMarkets(): Market[] {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM markets ORDER BY created_at DESC');
  const rows = stmt.all() as any[];

  return rows.map((row) => ({
    pubkey: row.pubkey,
    creator: row.creator,
    question: row.question,
    description: row.description,
    expiryTimestamp: row.expiry_timestamp,
    yesLiquidity: lamportsToSol(row.yes_liquidity),
    noLiquidity: lamportsToSol(row.no_liquidity),
    isSettled: row.is_settled === 1,
    outcome: row.outcome === null ? null : row.outcome === 1,
    createdAt: row.created_at,
  }));
}

/**
 * Get active markets (not settled, not expired)
 */
export function getActiveMarkets(): Market[] {
  const db = getDatabase();
  const now = Math.floor(Date.now() / 1000);
  const stmt = db.prepare(`
    SELECT * FROM markets 
    WHERE is_settled = 0 AND expiry_timestamp > ?
    ORDER BY created_at DESC
  `);
  const rows = stmt.all(now) as any[];

  return rows.map((row) => ({
    pubkey: row.pubkey,
    creator: row.creator,
    question: row.question,
    description: row.description,
    expiryTimestamp: row.expiry_timestamp,
    yesLiquidity: lamportsToSol(row.yes_liquidity),
    noLiquidity: lamportsToSol(row.no_liquidity),
    isSettled: row.is_settled === 1,
    outcome: row.outcome === null ? null : row.outcome === 1,
    createdAt: row.created_at,
  }));
}

/**
 * Store bet record
 */
export function storeBet(
  betAccount: BetAccount,
  transactionSignature: string
): void {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO bets (
      pubkey, user, market, outcome, amount, is_withdrawn, transaction_signature
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(pubkey) DO UPDATE SET
      amount = excluded.amount,
      is_withdrawn = excluded.is_withdrawn
  `);

  stmt.run(
    betAccount.pubkey,
    betAccount.user,
    betAccount.market,
    betAccount.outcome ? 1 : 0,
    Math.floor(betAccount.amount * 1_000_000_000), // Convert SOL to lamports
    betAccount.isWithdrawn ? 1 : 0,
    transactionSignature
  );
}

/**
 * Get user's bet for a market
 */
export function getUserBet(market: string, user: string): BetAccount | null {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM bets 
    WHERE market = ? AND user = ? 
    ORDER BY created_at DESC 
    LIMIT 1
  `);
  const row = stmt.get(market, user) as any;

  if (!row) return null;

  return {
    pubkey: row.pubkey,
    user: row.user,
    market: row.market,
    outcome: row.outcome === 1,
    amount: lamportsToSol(row.amount),
    isWithdrawn: row.is_withdrawn === 1,
  };
}

/**
 * Store transaction record
 */
export function storeTransaction(
  signature: string,
  type: string,
  market?: string,
  user?: string,
  amount?: number,
  outcome?: boolean
): void {
  const db = getDatabase();
  const stmt = db.prepare(`
    INSERT INTO transactions (
      signature, market, user, type, amount, outcome
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    signature,
    market || null,
    user || null,
    type,
    amount ? Math.floor(amount * 1_000_000_000) : null,
    outcome === undefined ? null : (outcome ? 1 : 0)
  );
}

/**
 * Close database connection
 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
  }
}
