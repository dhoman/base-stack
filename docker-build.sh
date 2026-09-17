#!/bin/bash

# Default to local if no parameter provided
ENV=${1:-local}

# Determine project name (in order of preference):
# 1. Explicit PROJECT_NAME env var
# 2. Git remote repo name
# 3. Current directory name (fallback)
if [ -n "${PROJECT_NAME:-}" ]; then
    PROJECT_NAME="$PROJECT_NAME"
elif git remote get-url origin &>/dev/null; then
    PROJECT_NAME=$(basename -s .git "$(git remote get-url origin)")
else
    PROJECT_NAME=$(basename "$(pwd)")
fi

# Determine which env file to use and image tag
if [ "$ENV" = "prod" ] || [ "$ENV" = "production" ]; then
    ENV_FILE=".env.production"
    IMAGE_TAG="${PROJECT_NAME}-prod"
    echo "Building production Docker image..."
else
    # For local builds, always use Docker-compatible settings
    ENV_FILE=".env.docker"
    IMAGE_TAG="${PROJECT_NAME}-docker"
    echo "Building Docker image for local testing..."
    
    # Auto-generate .env.docker if it doesn't exist
    if [ ! -f "$ENV_FILE" ]; then
        if [ -f ".env.local" ]; then
            echo "Creating .env.docker from .env.local with Docker-compatible URLs..."
            cp ".env.local" "$ENV_FILE"
            # Rewrite service URLs that the container must reach on the host.
            # NEXT_PUBLIC_APP_URL is browser-facing metadata and must keep its
            # public localhost origin rather than host.docker.internal.
            sed -i.bak '/^NEXT_PUBLIC_APP_URL=/! s|http://127\.0\.0\.1:|http://host.docker.internal:|g' "$ENV_FILE"
            sed -i.bak '/^NEXT_PUBLIC_APP_URL=/! s|http://localhost:|http://host.docker.internal:|g' "$ENV_FILE"
            rm "$ENV_FILE.bak" 2>/dev/null || true
            echo "✓ Created $ENV_FILE with Docker-compatible URLs"
        else
            echo "ERROR: .env.local not found! Cannot create $ENV_FILE"
            exit 1
        fi
    fi
fi

# Check if env file exists
if [ ! -f "$ENV_FILE" ]; then
    echo "ERROR: $ENV_FILE not found!"
    exit 1
fi

# Load environment variables from the appropriate file
echo "Loading environment variables from $ENV_FILE"
export $(cat "$ENV_FILE" | grep -v '#' | awk '/=/ {print $1}')

# Build Docker image with environment variables. NEXT_PUBLIC_APP_URL is the URL
# used by the host browser, not a container-to-host URL.
docker build \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}" \
  --build-arg NEXT_PUBLIC_CONVEX_URL="${NEXT_PUBLIC_CONVEX_URL}" \
  --build-arg NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-http://localhost:3000}" \
  -t "$IMAGE_TAG" \
  .

if [ $? -eq 0 ]; then
    echo "Build complete!"
    echo ""
    echo "Run with the server-only runtime variable(s):"
    echo "docker run -p 3000:3000 \\"
    echo "  -e CLERK_SECRET_KEY=\"\${CLERK_SECRET_KEY}\" \\"
    echo "  $IMAGE_TAG"
    echo ""
    echo "Or run: docker run --env-file $ENV_FILE -p 3000:3000 $IMAGE_TAG"
    echo ""
    echo "Note: the NEXT_PUBLIC_* values were baked in at build time. AI-provider"
    echo "keys, CLERK_JWT_ISSUER_DOMAIN, and CLERK_WEBHOOK_SECRET are read by Convex"
    echo "functions, so set them on the Convex deployment (npx convex env set),"
    echo "not on this container. See DEPLOYMENT.md."
else
    echo "Build failed!"
    exit 1
fi
