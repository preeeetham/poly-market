#!/bin/bash

# Quick script to display main wallet info and check balance

WALLET_PUBKEY="9scxe4EpQrjvN9BMNQZXt2KS5jTDokKeNhdg1XdceQQs"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "📋 Main Wallet Information"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Public Key: ${WALLET_PUBKEY}"
echo ""
echo "💰 Checking balance on Devnet..."
solana balance "${WALLET_PUBKEY}" --url devnet
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "💡 To request airdrop:"
echo "   solana airdrop 2 ${WALLET_PUBKEY} --url devnet"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

