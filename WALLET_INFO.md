# Main Wallet Information

## Wallet Details

**Public Key:** `9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs`

This wallet is stored in `keypairs/main_wallet.json` and is ready to use for testing.

## Quick Commands

### Check Balance
```bash
solana balance 9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs --url devnet
```

### Request Airdrop (Devnet)
```bash
solana airdrop 2 9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs --url devnet
```

Or use the script:
```bash
bun run scripts/load-main-wallet.ts
```

### Using in API Requests

When making API requests, you'll need the base64-encoded secret key. Get it by running:

```bash
bun run scripts/load-main-wallet.ts
```

The script will display:
- Public Key (for receiving SOL)
- Secret Key in base64 format (for signing transactions)

## Example API Usage

### Create Market
```bash
curl -X POST http://localhost:3000/api/markets \
  -H "Content-Type: application/json" \
  -d '{
    "question": "Will Bitcoin reach $100k by 2025?",
    "description": "Test market",
    "expiryTimestamp": 1735689600,
    "creator": "9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs",
    "creatorSecretKey": "<base64_secret_key_from_script>"
  }'
```

### Place Bet
```bash
curl -X POST http://localhost:3000/api/markets/<market_id>/bet \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 0.1,
    "outcome": true,
    "userSecretKey": "<base64_secret_key_from_script>"
  }'
```

## Security Note

⚠️ **Never commit the secret key to version control!**

The `keypairs/` directory is already in `.gitignore` to prevent accidental commits.

