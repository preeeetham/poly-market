#!/bin/bash

# Deploy script for PolyMarket program

set -e

echo "Building Anchor program..."
anchor build

echo "Deploying to Devnet..."
anchor deploy --provider.cluster devnet

echo "Deployment complete!"
echo "Program ID: $(solana address -k target/deploy/polymarket-keypair.json)"

