# PolyMarket Architecture

## Overview

PolyMarket is a decentralized prediction market platform built on Solana Devnet. It implements an Automated Market Maker (AMM) style pricing mechanism where odds dynamically adjust based on liquidity pools.

## System Architecture

```
┌─────────────┐
│   Frontend  │
└──────┬──────┘
       │
       │ HTTP/REST API
       │
┌──────▼─────────────────────────────────┐
│         Backend API (Bun)              │
│  ┌──────────────────────────────────┐ │
│  │  Express.js REST API             │ │
│  │  - Market Management              │ │
│  │  - Bet Placement                  │ │
│  │  - Transaction Construction       │ │
│  └──────────────────────────────────┘ │
│  ┌──────────────────────────────────┐ │
│  │  State Management                 │ │
│  │  - SQLite Cache                   │ │
│  │  - On-chain Sync                  │ │
│  └──────────────────────────────────┘ │
│  ┌──────────────────────────────────┐ │
│  │  Pricing Engine                  │ │
│  │  - AMM Calculations               │ │
│  │  - Odds Calculation               │ │
│  │  - Price Impact Analysis          │ │
│  └──────────────────────────────────┘ │
└──────┬─────────────────────────────────┘
       │
       │ RPC Calls
       │
┌──────▼─────────────────────────────────┐
│      Solana Blockchain (Devnet)       │
│  ┌──────────────────────────────────┐ │
│  │  PolyMarket Program (Anchor)     │ │
│  │  - Market Accounts (PDA)         │ │
│  │  - Bet Accounts (PDA)            │ │
│  │  - Escrow Accounts (PDA)         │ │
│  │  - Liquidity Pools               │ │
│  └──────────────────────────────────┘ │
└────────────────────────────────────────┘
```

## Smart Contract Architecture

### Account Structure

#### Market Account (PDA)
- **Seeds**: `["market", question_bytes, creator_pubkey]`
- **Data**:
  - Creator pubkey
  - Question (String, max 200 chars)
  - Description (String, max 500 chars)
  - Expiry timestamp
  - YES liquidity (lamports)
  - NO liquidity (lamports)
  - Settlement status
  - Outcome (Option<bool>)

#### Bet Account (PDA)
- **Seeds**: `["bet", market_pubkey, user_pubkey]`
- **Data**:
  - User pubkey
  - Market pubkey
  - Outcome (bool: true=YES, false=NO)
  - Amount (lamports)
  - Withdrawal status

#### Escrow Account (PDA)
- **Seeds**: `["escrow", market_pubkey]`
- **Purpose**: Holds all SOL for a market
- **Type**: System account (no initialization needed)

### Instructions

1. **initialize_market**: Create a new prediction market
2. **place_bet**: Add liquidity to YES or NO pool
3. **withdraw_bet**: Remove bet before expiry (with fee)
4. **settle_market**: Set outcome after expiry (creator only)
5. **claim_winnings**: Claim proportional payout (winners only)

## Pricing Mechanism

### AMM-Style Dynamic Pricing

The platform uses a constant product AMM model where:

- **Price of YES** = `yes_liquidity / (yes_liquidity + no_liquidity)`
- **Price of NO** = `no_liquidity / (yes_liquidity + no_liquidity)`

### Example

Initial state:
- YES pool: 100 SOL
- NO pool: 50 SOL
- Total: 150 SOL
- YES price: 66.67%
- NO price: 33.33%

After 10 SOL bet on YES:
- YES pool: 110 SOL
- NO pool: 50 SOL
- Total: 160 SOL
- YES price: 68.75% (increased)
- NO price: 31.25% (decreased)

### Settlement Payout

When a market settles, winning side users receive:

```
payout = user_stake + (user_stake / winning_pool) * losing_pool
```

Example:
- User bet: 100 SOL on YES
- YES pool total: 1000 SOL
- NO pool total: 500 SOL
- YES wins
- Payout: 100 + (100/1000) * 500 = 150 SOL
- Profit: 50 SOL (50% return)

## Backend Architecture

### State Management

**Hybrid Approach:**
- **On-chain**: Source of truth for liquidity, bets, settlement
- **Off-chain (SQLite)**: Cached metadata, faster queries

**Sync Strategy:**
- Cache TTL: 2 seconds
- Force refresh on critical operations (bet placement)
- Automatic sync after transactions

### API Design

**Transaction Flow:**
1. Client requests transaction construction
2. Backend constructs unsigned transaction
3. Client signs transaction
4. Client submits signed transaction
5. Backend confirms and updates cache

**Benefits:**
- Private keys never leave client
- Backend can optimize transaction construction
- Supports both server-signed and client-signed flows

### RPC Optimization

- **Connection Pooling**: Reuse connections
- **Fallback RPCs**: Automatic failover
- **Retry Logic**: Exponential backoff
- **Caching**: Reduce redundant reads

## Security Considerations

### Smart Contract

- ✅ PDA-based account derivation (deterministic)
- ✅ Authority checks (creator-only settlement)
- ✅ Overflow protection (checked arithmetic)
- ✅ Atomic operations (all-or-nothing)
- ✅ Escrow mechanism (program-owned accounts)

### Backend

- ✅ Rate limiting (per IP)
- ✅ Input validation
- ✅ Transaction signature verification
- ✅ Slippage protection
- ⚠️ Secret key handling (devnet only - production needs improvement)

## Data Flow

### Market Creation
```
1. Client → POST /api/markets
2. Backend constructs transaction
3. Client signs & submits
4. Backend confirms → stores metadata
```

### Bet Placement
```
1. Client → GET /api/markets/:id/odds (check current odds)
2. Client → GET /api/markets/:id/price-impact (check impact)
3. Client → POST /api/markets/:id/bet
4. Backend validates & constructs transaction
5. Client signs & submits
6. Backend confirms → updates cache → updates liquidity
```

### Settlement & Claims
```
1. Creator → POST /api/markets/:id/settle
2. Backend confirms → marks as settled
3. Winners → POST /api/markets/:id/claim
4. Backend calculates payout → transfers SOL
```

## Performance Targets

- Market creation: < 10 seconds
- Bet placement: < 5 seconds
- API response (cached): < 100ms
- API response (on-chain): < 1 second
- Support: 100+ concurrent markets
- Handle: 1000+ bets per market

## Future Enhancements

1. **Frontend**: React/Next.js UI
2. **Real-time Updates**: WebSocket for live odds
3. **Advanced Features**: 
   - Multiple outcome markets
   - Conditional markets
   - Market categories/tags
4. **Production Ready**:
   - PostgreSQL database
   - Redis caching
   - Proper authentication
   - Monitoring & logging
   - Load balancing

