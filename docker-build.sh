#!/bin/bash
#
# Build the standalone Next.js Docker image from the root Dockerfile.
#
#   ./docker-build.sh              # local test image from .env.docker
#   ./docker-build.sh production   # self-hosted prod image from .env.production
#
# This script is for building the image yourself (local testing, or Docker
# without Coolify). Coolify builds the same Dockerfile on its own and does NOT
# run this script or read .env.production: set the values below in the Coolify
# UI instead (Build Variables + Environment Variables). See DEPLOYMENT.md.
#
# Variables and where they go:
#   Build args (baked into the browser bundle by `next build`; the Dockerfile
#   fails the build if any is empty). Must match the ARGs in the Dockerfile
#   and the `args:` block in docker-compose.prod.yml:
#     NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
#     NEXT_PUBLIC_CONVEX_URL
#     NEXT_PUBLIC_APP_URL
#   Runtime, server-only (passed to `docker run`, never baked in):
#     CLERK_SECRET_KEY
#     TRIGGER_API_URL, TRIGGER_SECRET_KEY, TRIGGER_WEBHOOK_SECRET
#       (only for apps that call Trigger.dev from Next.js server code)
#   Not for this container at all: CLERK_JWT_ISSUER_DOMAIN, CLERK_WEBHOOK_SECRET
#   and provider keys used by Convex functions live on the Convex deployment
#   (`npx convex env set`); Trigger.dev task variables live in the Trigger.dev
#   dashboard; CONVEX_DEPLOY_KEY and TRIGGER_ACCESS_TOKEN are GitHub Actions
#   secrets. See .env.example for the full map.
#
# This file is template-owned (base-stack sync rule `docker-build-script`,
# strategy `replace`). Apps that need a different build should exclude that
# rule in downstream-repos.json rather than editing this copy.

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
            # Rewrite localhost URLs that the *container* must reach on the
            # host (server-only values such as a self-hosted TRIGGER_API_URL
            # or CONVEX_URL pointing at `convex dev --local`).
            #
            # NEXT_PUBLIC_* values are left alone: they are baked into the
            # browser bundle and resolved by the browser on the host, where
            # host.docker.internal does not exist. With a hosted Convex dev
            # deployment (https://<name>.convex.cloud) nothing is rewritten.
            sed -i.bak '/^NEXT_PUBLIC_/! s|http://127\.0\.0\.1:|http://host.docker.internal:|g' "$ENV_FILE"
            sed -i.bak '/^NEXT_PUBLIC_/! s|http://localhost:|http://host.docker.internal:|g' "$ENV_FILE"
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

# Load environment variables from the appropriate file. Only `NAME=value`
# lines are exported; comments (including the documentation-only entries
# copied from .env.example) and blank lines are ignored.
#
# Values are exported verbatim: a `.env` file is not shell, so surrounding
# quotes are NOT stripped. `KEY="https://..."` exports the value *including*
# the quote characters, which then get baked into the build arg or passed to
# `docker run` and almost always break at runtime. We can't safely guess
# whether the quotes are intentional, so we warn loudly rather than editing
# the value or failing the build.
echo "Loading environment variables from $ENV_FILE"
quoted_warned=0
while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in
        [A-Za-z_]*=*)
            key="${line%%=*}"
            value="${line#*=}"
            case "$value" in
                \"*|\'*)
                    echo "WARNING: $key in $ENV_FILE has a quoted value; the surrounding quote characters are kept literally (e.g. $key=\"https://...\" becomes the string including the quotes). Remove the quotes unless you really want them." >&2
                    quoted_warned=1
                    ;;
            esac
            export "$key=$value"
            ;;
    esac
done < "$ENV_FILE"
if [ "$quoted_warned" -eq 1 ]; then
    echo "WARNING: one or more values above were quoted in $ENV_FILE. Unlike a shell, docker-build.sh does not strip quotes, so those literal quotes are now part of the value." >&2
fi

# Fail early with the same message the Dockerfile would give, before pulling
# base images.
for var in NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY NEXT_PUBLIC_CONVEX_URL; do
    if [ -z "${!var}" ]; then
        echo "ERROR: $var is not set in $ENV_FILE (required build arg)"
        exit 1
    fi
done

# Build Docker image with the three build args. NEXT_PUBLIC_APP_URL is the
# origin the host browser uses, not a container-to-host URL.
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
    echo "Apps that call Trigger.dev from Next.js server code also need"
    echo "  -e TRIGGER_API_URL=... -e TRIGGER_SECRET_KEY=... (and TRIGGER_WEBHOOK_SECRET"
    echo "  if the app exposes a Trigger.dev alert webhook)."
    echo ""
    echo "Or run: docker run --env-file $ENV_FILE -p 3000:3000 $IMAGE_TAG"
    echo ""
    echo "Note: the NEXT_PUBLIC_* values were baked in at build time; change them"
    echo "by rebuilding. CLERK_JWT_ISSUER_DOMAIN, CLERK_WEBHOOK_SECRET, and provider"
    echo "keys are read by Convex functions, so set them on the Convex deployment"
    echo "(npx convex env set), not on this container. See DEPLOYMENT.md."
else
    echo "Build failed!"
    exit 1
fi
