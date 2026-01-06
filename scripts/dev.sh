#!/bin/bash
# scripts/dev.sh - Start dev server with migration check

set -e

# Get the directory where this script lives, then find project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
CONFIG_FILE="$PROJECT_ROOT/supabase/config.toml"

# Extract project_id from config.toml
if [[ ! -f "$CONFIG_FILE" ]]; then
    echo "❌ Error: supabase/config.toml not found at $CONFIG_FILE"
    exit 1
fi

PROJECT_ID=$(grep -E '^project_id\s*=' "$CONFIG_FILE" | cut -d'"' -f2)

if [[ -z "$PROJECT_ID" ]]; then
    echo "❌ Error: Could not parse project_id from $CONFIG_FILE"
    exit 1
fi

CONTAINER_NAME="supabase_db_$PROJECT_ID"

echo "🔍 Checking Supabase status for project: $PROJECT_ID"

if npx supabase status > /dev/null 2>&1; then
    # Supabase is running - check if it's for this project
    if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "$CONTAINER_NAME"; then
        echo "✅ Supabase ($PROJECT_ID) is already running"
    else
        echo "⚠️  Different Supabase project is running on these ports"
        echo "   Stopping it and starting $PROJECT_ID..."
        npx supabase stop --no-backup 2>/dev/null || true
        npx supabase start
        echo "✅ Supabase ($PROJECT_ID) started"
    fi
else
    echo "⚠️  Supabase is not running. Starting..."
    npx supabase start
    echo "✅ Supabase ($PROJECT_ID) started"
fi

echo "🔍 Checking for pending migrations..."

# Check for pending migrations using dry-run
MIGRATION_OUTPUT=$(npx supabase db push --local --dry-run 2>&1)

if echo "$MIGRATION_OUTPUT" | grep -q "Remote database is up to date"; then
    echo "✅ All migrations are applied"
else
    echo "📦 Pending migrations detected. Applying..."
    npx supabase db push --local
    echo "✅ Migrations applied"
fi

echo "🚀 Starting development server..."
npm run dev
