# Deployment Guide

## Prerequisites

1. **Rust and Anchor**
   ```bash
   # Install Rust
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   
   # Install Anchor
   cargo install --git https://github.com/coral-xyz/anchor avm --locked --force
   avm install latest
   avm use latest
   ```

2. **Solana CLI**
   ```bash
   sh -c "$(curl -sSfL https://release.solana.com/stable/install)"
   solana config set --url devnet
   ```

3. **Bun Runtime**
   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```

## Setup Steps

### 1. Build and Deploy Smart Contract

```bash
# Build the Anchor program
anchor build

# Generate IDL
cp target/idl/polymarket.json backend/idl/polymarket.json

# Deploy to Devnet
anchor deploy --provider.cluster devnet

# Note the program ID from the output
# Update Anchor.toml and backend/src/config.ts with the actual program ID
```

### 2. Setup Backend

```bash
cd backend

# Install dependencies
bun install

# Create .env file
cp .env.example .env

# Edit .env and set:
# - PROGRAM_ID (from deployment step)
# - SOLANA_RPC_URL (your RPC endpoint)
# - Other configuration as needed

# Create data directory
mkdir -p data

# Start the server
bun run dev
```

### 3. Verify Deployment

```bash
# Check program is deployed
solana program show <PROGRAM_ID>

# Test API health
curl http://localhost:3000/health
```

## Environment Variables

### Backend (.env)

```env
SOLANA_RPC_URL=https://api.devnet.solana.com
SOLANA_RPC_FALLBACK_URL=https://rpc.ankr.com/solana_devnet
PROGRAM_ID=<YOUR_PROGRAM_ID>
PORT=3000
NODE_ENV=development
DATABASE_PATH=./data/polymarket.db
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
CACHE_TTL_MS=2000
MIN_BET_AMOUNT_SOL=0.01
WITHDRAWAL_FEE_PERCENT=1
```

## Testing

```bash
# Run integration tests
cd backend
bun test

# Or use Makefile
make test
```

## Production Considerations

1. **RPC Providers**: Use reliable RPC providers (Helius, QuickNode) with rate limiting
2. **Database**: Consider PostgreSQL for production instead of SQLite
3. **Security**: Never expose secret keys in API responses
4. **Rate Limiting**: Implement more sophisticated rate limiting (Redis-based)
5. **Monitoring**: Add logging and monitoring (e.g., Sentry, DataDog)
6. **Caching**: Use Redis for distributed caching
7. **Load Balancing**: Use multiple backend instances behind a load balancer

