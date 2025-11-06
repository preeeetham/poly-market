#!/bin/bash

# Alternative shell script to create a test wallet using Solana CLI

echo "🔑 Creating test wallet with Solana CLI..."

# Generate new keypair
WALLET_NAME="test-wallet-$(date +%s)"
solana-keygen new --outfile "keypairs/${WALLET_NAME}.json" --no-bip39-passphrase

if [ $? -eq 0 ]; then
    PUBKEY=$(solana-keygen pubkey "keypairs/${WALLET_NAME}.json")
    
    echo ""
    echo "✅ Wallet created successfully!"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "📋 Wallet Details:"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "Public Key:  ${PUBKEY}"
    echo "Keypair:     keypairs/${WALLET_NAME}.json"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    
    echo "💰 Requesting devnet SOL airdrop..."
    solana airdrop 2 "${PUBKEY}" --url devnet
    
    if [ $? -eq 0 ]; then
        echo ""
        echo "✅ Airdrop successful!"
        BALANCE=$(solana balance "${PUBKEY}" --url devnet)
        echo "💰 Balance: ${BALANCE}"
    else
        echo "❌ Airdrop failed. You can try manually:"
        echo "   solana airdrop 2 ${PUBKEY} --url devnet"
    fi
    
    echo ""
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "📝 To use this wallet:"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "solana config set --keypair keypairs/${WALLET_NAME}.json"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
else
    echo "❌ Failed to create wallet"
    exit 1
fi

