#!/bin/bash

# Default to local if no parameter provided
ENV=${1:-local}

# Determine which env file to use and image tag
if [ "$ENV" = "prod" ] || [ "$ENV" = "production" ]; then
    ENV_FILE=".env.production"
    IMAGE_TAG="base-stack-prod"
    echo "Building production Docker image..."
elif [ "$ENV" = "docker" ]; then
    ENV_FILE=".env.docker"
    IMAGE_TAG="base-stack-docker"
    echo "Building Docker image for local testing..."
else
    ENV_FILE=".env.local"
    IMAGE_TAG="base-stack-local"
    echo "Building local Docker image..."
fi

# Check if env file exists
if [ ! -f "$ENV_FILE" ]; then
    echo "ERROR: $ENV_FILE not found!"
    exit 1
fi

# Load environment variables from the appropriate file
echo "Loading environment variables from $ENV_FILE"
export $(cat "$ENV_FILE" | grep -v '#' | awk '/=/ {print $1}')

# Build Docker image with environment variables
docker build \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}" \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL}" \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="${NEXT_PUBLIC_SUPABASE_ANON_KEY}" \
  --build-arg SKIP_ENV_VALIDATION=1 \
  -t "$IMAGE_TAG" \
  .

if [ $? -eq 0 ]; then
    echo "Build complete!"
    echo ""
    echo "Run with runtime environment variables:"
    echo "docker run -p 3000:3000 \\"
    echo "  -e CLERK_SECRET_KEY=\"\${CLERK_SECRET_KEY}\" \\"
    echo "  -e SUPABASE_SERVICE_ROLE_KEY=\"\${SUPABASE_SERVICE_ROLE_KEY}\" \\"
    echo "  -e ANTHROPIC_API_KEY=\"\${ANTHROPIC_API_KEY}\" \\"
    echo "  -e PERPLEXITY_API_KEY=\"\${PERPLEXITY_API_KEY}\" \\"
    echo "  -e OPENAI_API_KEY=\"\${OPENAI_API_KEY}\" \\"
    echo "  -e GOOGLE_API_KEY=\"\${GOOGLE_API_KEY}\" \\"
    echo "  -e SUPABASE_PROJECT_REF=\"\${SUPABASE_PROJECT_REF}\" \\"
    echo "  -e SUPABASE_DB_PASSWORD=\"\${SUPABASE_DB_PASSWORD}\" \\"
    echo "  $IMAGE_TAG"
    echo ""
    echo "Or run: docker run --env-file $ENV_FILE -p 3000:3000 $IMAGE_TAG"
else
    echo "Build failed!"
    exit 1
fi