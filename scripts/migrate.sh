#!/bin/bash

# Migration script for Supabase production deployment
# This script handles database migrations separately from the Docker build process

set -e

echo "🚀 Starting Supabase migrations..."

# Check if required environment variables are set
if [ -z "$SUPABASE_PROJECT_REF" ]; then
    echo "❌ Error: SUPABASE_PROJECT_REF environment variable is required"
    exit 1
fi

if [ -z "$SUPABASE_DB_PASSWORD" ]; then
    echo "❌ Error: SUPABASE_DB_PASSWORD environment variable is required"
    exit 1
fi

if [ -z "$SUPABASE_ACCESS_TOKEN" ]; then
    echo "❌ Error: SUPABASE_ACCESS_TOKEN environment variable is required"
    exit 1
fi

# Verify Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "❌ Error: Supabase CLI not found"
    exit 1
fi

echo "✅ Supabase CLI found: $(supabase --version)"

# Link to the remote Supabase project
echo "🔗 Linking to Supabase project..."
supabase link --project-ref "$SUPABASE_PROJECT_REF" --password "$SUPABASE_DB_PASSWORD"

# Push migrations to the remote database
echo "📊 Pushing database migrations..."
supabase db push --linked

echo "✅ Migrations completed successfully!"