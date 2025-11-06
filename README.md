# PolyMarket - Solana Prediction Market Platform

A production-grade decentralized prediction market platform built on Solana Devnet, featuring dynamic AMM-style liquidity pools and real-time odds calculation.

## Architecture

- **Smart Contract**: Anchor-based Solana program with PDA account structure
- **Backend API**: Bun runtime with TypeScript
- **State Management**: Hybrid on-chain/off-chain with automatic synchronization

## Project Structure

```
poly-market/
├── programs/          # Anchor smart contract
├── backend/           # Bun API server
├── shared/            # Shared TypeScript types
├── tests/             # Integration tests
└── scripts/           # Deployment and utility scripts
```

## Getting Started

### Prerequisites

- Rust and Anchor CLI
- Bun runtime
- Solana CLI tools

### Setup

1. Install dependencies:
```bash
# Install Anchor
cargo install --git https://github.com/coral-xyz/anchor avm --locked --force
avm install latest
avm use latest

# Install Bun
curl -fsSL https://bun.sh/install | bash

# Install project dependencies
cd backend && bun install
```

2. Build and deploy the program:
```bash
anchor build
anchor deploy
```

3. Start the backend server:
```bash
cd backend
bun run dev
```

## Features

- ✅ Dynamic AMM-style liquidity pools (YES/NO)
- ✅ Real-time odds calculation
- ✅ Atomic bet placement with slippage protection
- ✅ Secure escrow mechanism
- ✅ Proportional settlement and claims
- ✅ Hybrid state management
- ✅ Comprehensive error handling

## API Endpoints

- `POST /api/markets` - Create a new market
- `GET /api/markets` - List all markets
- `GET /api/markets/:id` - Get market details
- `GET /api/markets/:id/odds` - Get current odds
- `POST /api/markets/:id/bet` - Place a bet
- `POST /api/markets/:id/withdraw` - Withdraw a bet
- `POST /api/markets/:id/settle` - Settle a market
- `POST /api/markets/:id/claim` - Claim winnings

## License

MIT

