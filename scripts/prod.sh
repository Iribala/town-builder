#!/bin/bash
# Brew, build, and start the production server (Kukicha backend)

set -e

echo "Starting Town Builder production server..."
echo "Server will be available at http://127.0.0.1:5001/ (containerPort 5001, see Dockerfile/k8s)"
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found!"
    echo "Copy .env.example to .env and configure it for production."
    exit 1
fi

# Check for production security settings
if grep -q "DISABLE_JWT_AUTH=true" .env 2>/dev/null; then
    echo "⚠️  WARNING: JWT authentication is disabled!"
    echo "This is only safe when using an authentication proxy."
    echo ""
fi

if grep -q "^JWT_SECRET_KEY=$" .env 2>/dev/null; then
    echo "❌ ERROR: JWT_SECRET_KEY is empty!"
    echo "Generate a secure key with: openssl rand -hex 32"
    exit 1
fi

# Check if Redis is running
if ! redis-cli ping > /dev/null 2>&1; then
    echo "❌ Error: Redis is not running!"
    echo "Start Redis with: redis-server"
    exit 1
fi

if ! command -v go &> /dev/null; then
    echo "❌ Error: Go toolchain not found!"
    echo "Install Go 1.26+ from https://golang.org/dl/"
    exit 1
fi

echo "✓ Prerequisites checked"
echo ""

# Transpile .kuki sources to Go (required on a fresh checkout and after edits)
"$(dirname "$0")/brew.sh"

# Build optimized binary, then exec it
echo "Building production binary..."
mkdir -p bin
go build -ldflags="-s -w" -o bin/town-server ./cmd/server

echo "Starting town-server..."
exec ./bin/town-server
