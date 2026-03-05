#!/bin/bash
# scripts/dev.sh - Start dev server with basic env checks for Clerk + Convex

set -e

if [[ -z "${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}" && ! -f .env.local ]]; then
  echo "⚠️  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is not set in shell and .env.local is missing"
  echo "   Create .env.local with Clerk and Convex variables before running locally"
fi

echo "🚀 Starting development server..."
npm run dev
