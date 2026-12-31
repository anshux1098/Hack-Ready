#!/usr/bin/env bash
set -e

echo "Node version: $(node -v)"
if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

echo ""
echo "Starting Hack-Ready at http://localhost:3000 ..."
echo "Press Ctrl+C to stop."
echo ""
npx next dev -H 0.0.0.0 -p 3000
