# PolyMarket API Documentation

## Base URL

```
http://localhost:3000/api
```

## Authentication

Currently, the API accepts keypairs in request bodies for devnet testing. In production, this should be replaced with proper authentication (e.g., signed messages).

## Endpoints

### Markets

#### List Markets
```
GET /api/markets
GET /api/markets?active=true
```

**Response:**
```json
[
  {
    "pubkey": "string",
    "creator": "string",
    "question": "string",
    "description": "string",
    "expiryTimestamp": 1234567890,
    "yesLiquidity": 0.5,
    "noLiquidity": 0.3,
    "isSettled": false,
    "outcome": null,
    "createdAt": 1234567890,
    "odds": {
      "yesPrice": 0.625,
      "noPrice": 0.375,
      "yesPercentage": 62.5,
      "noPercentage": 37.5,
      "yesLiquidity": 0.5,
      "noLiquidity": 0.3,
      "totalLiquidity": 0.8
    }
  }
]
```

#### Get Market Details
```
GET /api/markets/:id
GET /api/markets/:id?user=<user_pubkey>
```

**Response:**
```json
{
  "pubkey": "string",
  "creator": "string",
  "question": "string",
  "description": "string",
  "expiryTimestamp": 1234567890,
  "yesLiquidity": 0.5,
  "noLiquidity": 0.3,
  "isSettled": false,
  "outcome": null,
  "createdAt": 1234567890,
  "odds": { ... },
  "userBet": {
    "pubkey": "string",
    "user": "string",
    "market": "string",
    "outcome": true,
    "amount": 0.1,
    "isWithdrawn": false
  }
}
```

#### Get Market Odds
```
GET /api/markets/:id/odds
```

**Response:**
```json
{
  "yesPrice": 0.625,
  "noPrice": 0.375,
  "yesPercentage": 62.5,
  "noPercentage": 37.5,
  "yesLiquidity": 0.5,
  "noLiquidity": 0.3,
  "totalLiquidity": 0.8
}
```

#### Calculate Price Impact
```
GET /api/markets/:id/price-impact?amount=0.1&outcome=true
```

**Response:**
```json
{
  "betAmount": 0.1,
  "outcome": true,
  "currentOdds": { ... },
  "newOdds": { ... },
  "priceImpactPercent": 2.5,
  "sharesReceived": 0.16,
  "potentialPayout": 0.15
}
```

#### Calculate Payout
```
GET /api/markets/:id/calculate-payout?stake=0.1&outcome=true
```

**Response:**
```json
{
  "userStake": 0.1,
  "potentialPayout": 0.15,
  "profit": 0.05,
  "returnPercent": 50.0
}
```

#### Create Market
```
POST /api/markets
```

**Request:**
```json
{
  "question": "Will Bitcoin reach $100k by 2025?",
  "description": "Market description",
  "expiryTimestamp": 1735689600,
  "creator": "creator_pubkey",
  "creatorSecretKey": "base64_encoded_secret_key"
}
```

**Response:**
```json
{
  "transaction": "base64_encoded_transaction",
  "marketPubkey": "market_pubkey"
}
```

#### Place Bet
```
POST /api/markets/:id/bet
```

**Request:**
```json
{
  "amount": 0.1,
  "outcome": true,
  "maxSlippagePercent": 5,
  "userSecretKey": "base64_encoded_secret_key"
}
```

**Response:**
```json
{
  "transaction": "base64_encoded_transaction",
  "priceImpact": { ... },
  "currentOdds": { ... }
}
```

#### Withdraw Bet
```
POST /api/markets/:id/withdraw
```

**Request:**
```json
{
  "userSecretKey": "base64_encoded_secret_key"
}
```

**Response:**
```json
{
  "transaction": "base64_encoded_transaction"
}
```

#### Settle Market
```
POST /api/markets/:id/settle
```

**Request:**
```json
{
  "outcome": true,
  "creatorSecretKey": "base64_encoded_secret_key"
}
```

**Response:**
```json
{
  "transaction": "base64_encoded_transaction"
}
```

#### Claim Winnings
```
POST /api/markets/:id/claim
```

**Request:**
```json
{
  "userSecretKey": "base64_encoded_secret_key"
}
```

**Response:**
```json
{
  "transaction": "base64_encoded_transaction"
}
```

### Wallets

#### Generate Wallet
```
POST /api/wallets/generate
```

**Response:**
```json
{
  "publicKey": "pubkey",
  "secretKey": "base64_encoded_secret_key"
}
```

#### Get Balance
```
GET /api/wallets/:pubkey/balance
```

**Response:**
```json
{
  "pubkey": "pubkey",
  "balance": 1.5,
  "balanceLamports": 1500000000
}
```

#### Request Airdrop
```
POST /api/wallets/:pubkey/airdrop
```

**Request:**
```json
{
  "amount": 1.0
}
```

**Response:**
```json
{
  "signature": "transaction_signature",
  "amount": 1.0,
  "message": "Airdrop of 1 SOL requested"
}
```

### Transactions

#### Submit Transaction
```
POST /api/transactions/submit
```

**Request:**
```json
{
  "transaction": "base64_encoded_signed_transaction",
  "marketPubkey": "optional",
  "userPubkey": "optional"
}
```

**Response:**
```json
{
  "signature": "transaction_signature",
  "success": true
}
```

#### Get Transaction Status
```
GET /api/transactions/:signature/status
```

**Response:**
```json
{
  "confirmed": true,
  "success": true,
  "error": null
}
```

## Error Responses

All errors follow this format:

```json
{
  "error": "Error message",
  "message": "Detailed error message (development only)"
}
```

Common HTTP status codes:
- `400` - Bad Request (invalid parameters)
- `403` - Forbidden (unauthorized)
- `404` - Not Found
- `429` - Rate Limit Exceeded
- `500` - Internal Server Error

## Rate Limiting

- Default: 100 requests per minute per IP
- Headers:
  - `X-RateLimit-Limit`: Maximum requests
  - `X-RateLimit-Remaining`: Remaining requests
  - `X-RateLimit-Reset`: Reset time (ISO string)

