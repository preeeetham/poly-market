.PHONY: build deploy test install clean

# Install dependencies
install:
	cd backend && bun install

# Build Anchor program
build:
	anchor build

# Deploy to Devnet
deploy: build
	anchor deploy --provider.cluster devnet

# Generate IDL
idl: build
	cp target/idl/polymarket.json backend/idl/polymarket.json

# Run tests
test:
	cd backend && bun test

# Start backend server
dev:
	cd backend && bun run dev

# Clean build artifacts
clean:
	rm -rf target/
	rm -rf backend/dist/
	rm -rf backend/data/

# Full setup
setup: install build idl

