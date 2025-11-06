#!/bin/bash

# Generate IDL from Anchor program

set -e

echo "Building Anchor program..."
anchor build

echo "Copying IDL to backend..."
cp target/idl/polymarket.json backend/idl/polymarket.json

echo "IDL generated successfully!"

