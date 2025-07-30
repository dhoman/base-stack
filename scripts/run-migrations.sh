#!/bin/bash

# Run database migrations against PostgreSQL
# This script applies all SQL migration files to the production database
echo "Running database migrations..."

# Set default port if not provided
POSTGRES_PORT=${POSTGRES_PORT:-5432}

# Run each migration file in order
for migration_file in supabase/migrations/*.sql; do
    if [ -f "$migration_file" ]; then
        echo "Applying migration: $migration_file"
        PGPASSWORD=$POSTGRES_PASSWORD psql -h $POSTGRES_HOST -p $POSTGRES_PORT -U postgres -d $POSTGRES_DB -f "$migration_file"
        if [ $? -eq 0 ]; then
            echo "✓ Migration applied successfully: $migration_file"
        else
            echo "✗ Failed to apply migration: $migration_file"
            exit 1
        fi
    fi
done

echo "All migrations applied successfully!"