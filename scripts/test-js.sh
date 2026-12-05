#!/bin/bash
# Run the frontend JavaScript unit tests (Node's built-in test runner).

set -e

cd "$(dirname "$0")/.."

if ! command -v node > /dev/null 2>&1; then
    echo "❌ Error: node is not installed."
    echo "   Install Node.js 20+ to run the frontend tests."
    exit 1
fi

echo "Running frontend JavaScript tests..."
shopt -s nullglob
test_files=(tests/js/*.test.cjs)
if [ ${#test_files[@]} -eq 0 ]; then
    echo "❌ Error: no frontend test files found in tests/js/."
    exit 1
fi

exec node --test "${test_files[@]}"
