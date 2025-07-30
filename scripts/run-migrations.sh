#!/bin/sh

# Run database migrations against PostgreSQL
# This script applies all SQL migration files to the production database
echo "Running database migrations..."

# Set default port if not provided
POSTGRES_PORT=${POSTGRES_PORT:-5432}

# Wait for database to be available (with timeout)
echo "Waiting for database to be available..."
for i in $(seq 1 30); do
    if PGPASSWORD=$POSTGRES_PASSWORD psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U postgres -d $POSTGRES_DB -c "SELECT 1;" > /dev/null 2>&1; then
        echo "Database is available!"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "⚠️  Database not available after 30 attempts. Starting app anyway..."
        exit 0
    fi
    echo "Database not ready, waiting... (attempt $i/30)"
    sleep 2
done

# Run each migration file in order
for migration_file in supabase/migrations/*.sql; do
    if [ -f "$migration_file" ]; then
        echo "Applying migration: $migration_file"
        PGPASSWORD=$POSTGRES_PASSWORD psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U postgres -d $POSTGRES_DB -f "$migration_file"
        if [ $? -eq 0 ]; then
            echo "✓ Migration applied successfully: $migration_file"
        else
            echo "✗ Failed to apply migration: $migration_file"
            # Don't exit on failure - let the app start anyway
            echo "⚠️  Continuing despite migration failure..."
        fi
    fi
done

echo "Migration process completed!"