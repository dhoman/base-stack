#!/bin/bash
set -euo pipefail

# Template Sync Script
# Syncs files from base-stack to a downstream repository based on manifest

SOURCE_DIR="$1"
DEST_DIR="$2"
MANIFEST_FILE="$3"
REPOS_CONFIG="$4"
TARGET_REPO="$5"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Template Sync Script ==="
echo "Source: $SOURCE_DIR"
echo "Destination: $DEST_DIR"
echo "Target repo: $TARGET_REPO"

# Check dependencies
if ! command -v jq &> /dev/null; then
    echo "ERROR: jq is required but not installed"
    exit 1
fi

# Read manifest
MANIFEST=$(cat "$MANIFEST_FILE")
REPOS=$(cat "$REPOS_CONFIG")

# Get repo-specific config
REPO_CONFIG=$(echo "$REPOS" | jq -r --arg repo "$TARGET_REPO" '.repositories[] | select(.repo == $repo)')

if [ -z "$REPO_CONFIG" ] || [ "$REPO_CONFIG" = "null" ]; then
    echo "ERROR: Repository $TARGET_REPO not found in config"
    exit 1
fi

# Get repo-specific overrides
EXCLUDE_RULES=$(echo "$REPO_CONFIG" | jq -r '.excludeRules // []')
SYNC_OVERRIDES=$(echo "$REPO_CONFIG" | jq -r '.syncRuleOverrides // {}')
PROFILE=$(echo "$REPO_CONFIG" | jq -r '.profile // "base-stack"')
case "$PROFILE" in
    "base-stack"|"agents-only") ;;
    *) echo "ERROR: Unknown sync profile: $PROFILE"; exit 1 ;;
esac

# Get global excludes from manifest
GLOBAL_EXCLUDES=$(echo "$MANIFEST" | jq -r '.globalExcludes // []')

# Function to check if a rule is excluded for this repo
is_rule_excluded() {
    local rule_id="$1"
    echo "$EXCLUDE_RULES" | jq -e --arg id "$rule_id" '. | index($id) != null' > /dev/null 2>&1
}

# Function to get strategy override for a rule
get_strategy_override() {
    local rule_id="$1"
    echo "$SYNC_OVERRIDES" | jq -r --arg id "$rule_id" '.[$id].strategy // empty'
}

# Function to check if path is in global excludes
is_globally_excluded() {
    local path="$1"
    echo "$GLOBAL_EXCLUDES" | jq -e --arg p "$path" '. | index($p) != null' > /dev/null 2>&1
}

# Process each sync rule
echo ""
echo "Processing sync rules..."
echo ""

echo "$MANIFEST" | jq -c '.syncRules[]' | while read -r rule; do
    RULE_ID=$(echo "$rule" | jq -r '.id')
    SOURCE=$(echo "$rule" | jq -r '.source')
    DEST=$(echo "$rule" | jq -r '.destination')
    LEGACY_DEST=$(echo "$rule" | jq -r '.legacyDestination // empty')
    STRATEGY=$(echo "$rule" | jq -r '.strategy')
    INCLUDES=$(echo "$rule" | jq -r '.include // [] | .[]' 2>/dev/null || echo "")
    EXCLUDED_SCRIPTS=$(echo "$rule" | jq -c '.excludedScripts // []')

    # Existing application rules belong only to the full Base Stack profile.
    if ! echo "$rule" | jq -e --arg profile "$PROFILE" '(.profiles // ["base-stack"]) | index($profile) != null' > /dev/null; then
        echo "SKIP: [$RULE_ID] outside $PROFILE profile"
        continue
    fi

    # Check if rule is excluded for this repo
    if is_rule_excluded "$RULE_ID"; then
        echo "SKIP: [$RULE_ID] excluded for $TARGET_REPO"
        continue
    fi

    # Check for strategy override
    OVERRIDE_STRATEGY=$(get_strategy_override "$RULE_ID")
    if [ -n "$OVERRIDE_STRATEGY" ]; then
        if [ "$OVERRIDE_STRATEGY" = "skip" ]; then
            echo "SKIP: [$RULE_ID] overridden to skip"
            continue
        fi
        STRATEGY="$OVERRIDE_STRATEGY"
    fi

    echo "SYNC: [$RULE_ID] $SOURCE -> $DEST (strategy: $STRATEGY)"

    # Normalize paths (remove trailing slashes)
    SOURCE_PATH="$SOURCE_DIR/${SOURCE%/}"
    DEST_PATH="$DEST_DIR/${DEST%/}"

    case "$STRATEGY" in
        "managed-agent-policy")
            AGENT_ARGS=(--source "$SOURCE_DIR" --destination "$DEST_DIR" --profile "$PROFILE")
            if [ "$(echo "$REPO_CONFIG" | jq -r '.agentPolicy.initialize // false')" = "true" ]; then
                AGENT_ARGS+=(--migrate)
            fi
            node "$SCRIPT_DIR/sync-agent-policy.mjs" "${AGENT_ARGS[@]}"
            ;;

        "mirror")
            # Mirror directory contents (includes deletes)
            if [ -d "$SOURCE_PATH" ]; then
                mkdir -p "$DEST_PATH"

                # Build rsync command
                RSYNC_CMD="rsync -av --delete"

                # Add global excludes
                for exclude in $(echo "$GLOBAL_EXCLUDES" | jq -r '.[]'); do
                    # Only apply if exclude is within this source path
                    if [[ "$exclude" == "$SOURCE"* ]]; then
                        REL_EXCLUDE="${exclude#$SOURCE}"
                        RSYNC_CMD="$RSYNC_CMD --exclude=$REL_EXCLUDE"
                    fi
                done

                $RSYNC_CMD "$SOURCE_PATH/" "$DEST_PATH/"
                echo "  Mirrored: $SOURCE_PATH -> $DEST_PATH"
            else
                echo "  WARNING: Source directory not found: $SOURCE_PATH"
            fi
            ;;

        "replace")
            # Replace single file
            if [ -f "$SOURCE_PATH" ]; then
                mkdir -p "$(dirname "$DEST_PATH")"
                cp "$SOURCE_PATH" "$DEST_PATH"
                echo "  Replaced: $DEST_PATH"
            else
                echo "  WARNING: Source file not found: $SOURCE_PATH"
            fi
            ;;

        "merge-add-only")
            # Only add new files, never update or delete
            if [ -d "$SOURCE_PATH" ]; then
                mkdir -p "$DEST_PATH"

                # If includes specified, only process those
                if [ -n "$INCLUDES" ]; then
                    for include in $INCLUDES; do
                        INCLUDE_SRC="$SOURCE_PATH/$include"
                        INCLUDE_DEST="$DEST_PATH/$include"

                        if [ -f "$INCLUDE_SRC" ]; then
                            mkdir -p "$(dirname "$INCLUDE_DEST")"
                            if [ ! -f "$INCLUDE_DEST" ]; then
                                cp "$INCLUDE_SRC" "$INCLUDE_DEST"
                                echo "  Added (new): $include"
                            else
                                echo "  Skipped (exists): $include"
                            fi
                        else
                            echo "  WARNING: Include file not found: $INCLUDE_SRC"
                        fi
                    done
                else
                    # Process all files in directory
                    find "$SOURCE_PATH" -type f | while read -r src_file; do
                        rel_path="${src_file#$SOURCE_PATH/}"
                        dest_file="$DEST_PATH/$rel_path"

                        # Check global excludes
                        full_rel_path="$SOURCE$rel_path"
                        if is_globally_excluded "$full_rel_path"; then
                            echo "  Skipped (globally excluded): $rel_path"
                            continue
                        fi

                        if [ ! -f "$dest_file" ]; then
                            mkdir -p "$(dirname "$dest_file")"
                            cp "$src_file" "$dest_file"
                            echo "  Added (new): $rel_path"
                        else
                            echo "  Skipped (exists): $rel_path"
                        fi
                    done
                fi
            elif [ -f "$SOURCE_PATH" ]; then
                # Single file add-only
                if [ ! -f "$DEST_PATH" ]; then
                    mkdir -p "$(dirname "$DEST_PATH")"
                    cp "$SOURCE_PATH" "$DEST_PATH"
                    echo "  Added (new): $DEST"
                else
                    echo "  Skipped (exists): $DEST"
                fi
            else
                echo "  WARNING: Source not found: $SOURCE_PATH"
            fi
            ;;

        "merge")
            # Add new files and update existing, but never delete downstream-only files
            if [ -d "$SOURCE_PATH" ]; then
                mkdir -p "$DEST_PATH"

                # If includes specified, only process those
                if [ -n "$INCLUDES" ]; then
                    for include in $INCLUDES; do
                        INCLUDE_SRC="$SOURCE_PATH/$include"
                        INCLUDE_DEST="$DEST_PATH/$include"

                        if [ -f "$INCLUDE_SRC" ]; then
                            mkdir -p "$(dirname "$INCLUDE_DEST")"
                            if [ ! -f "$INCLUDE_DEST" ]; then
                                cp "$INCLUDE_SRC" "$INCLUDE_DEST"
                                echo "  Added (new): $include"
                            elif ! cmp -s "$INCLUDE_SRC" "$INCLUDE_DEST"; then
                                cp "$INCLUDE_SRC" "$INCLUDE_DEST"
                                echo "  Updated: $include"
                            else
                                echo "  Unchanged: $include"
                            fi
                        else
                            echo "  WARNING: Include file not found: $INCLUDE_SRC"
                        fi
                    done
                else
                    # Process all files in directory
                    find "$SOURCE_PATH" -type f | while read -r src_file; do
                        rel_path="${src_file#$SOURCE_PATH/}"
                        dest_file="$DEST_PATH/$rel_path"

                        # Check global excludes
                        full_rel_path="$SOURCE$rel_path"
                        if is_globally_excluded "$full_rel_path"; then
                            echo "  Skipped (globally excluded): $rel_path"
                            continue
                        fi

                        mkdir -p "$(dirname "$dest_file")"
                        if [ ! -f "$dest_file" ]; then
                            cp "$src_file" "$dest_file"
                            echo "  Added (new): $rel_path"
                        elif ! cmp -s "$src_file" "$dest_file"; then
                            cp "$src_file" "$dest_file"
                            echo "  Updated: $rel_path"
                        else
                            echo "  Unchanged: $rel_path"
                        fi
                    done
                fi
            elif [ -f "$SOURCE_PATH" ]; then
                # Single file sync
                mkdir -p "$(dirname "$DEST_PATH")"
                if [ ! -f "$DEST_PATH" ]; then
                    cp "$SOURCE_PATH" "$DEST_PATH"
                    echo "  Added (new): $DEST"
                elif ! cmp -s "$SOURCE_PATH" "$DEST_PATH"; then
                    cp "$SOURCE_PATH" "$DEST_PATH"
                    echo "  Updated: $DEST"
                else
                    echo "  Unchanged: $DEST"
                fi
            else
                echo "  WARNING: Source not found: $SOURCE_PATH"
            fi
            ;;

        "merge-scripts-package-json")
            # Merge only the "scripts" object of package.json: template values
            # win for keys the template defines unless the key is explicitly
            # excluded. Downstream-only scripts and every other field (deps,
            # name, etc.) are left untouched.
            if [ -f "$SOURCE_PATH" ]; then
                if [ -f "$DEST_PATH" ]; then
                    if ! MERGED=$(jq --argjson excluded "$EXCLUDED_SCRIPTS" \
                        --slurpfile src "$SOURCE_PATH" \
                        '($src[0].scripts // {}) as $template_scripts
                        | ($excluded | map([.])) as $excluded_paths
                        | .scripts = ((.scripts // {}) + ($template_scripts | delpaths($excluded_paths)))' \
                        "$DEST_PATH" 2>/dev/null); then
                        echo "  WARNING: Could not parse package.json, skipping: $DEST"
                        continue
                    fi
                    if [ "$(printf '%s' "$MERGED" | jq -S .)" = "$(jq -S . "$DEST_PATH")" ]; then
                        echo "  Unchanged: $DEST"
                    else
                        echo "$MERGED" > "$DEST_PATH"
                        echo "  Merged scripts into: $DEST"
                    fi
                else
                    # Never create a package.json from the template - it would
                    # bring template deps/name into an app that manages its own
                    echo "  WARNING: Destination package.json not found, skipping: $DEST_PATH"
                fi
            else
                echo "  WARNING: Source file not found: $SOURCE_PATH"
            fi
            ;;

        "skip-if-modified")
            # Skip if destination file has been modified
            if [ -f "$SOURCE_PATH" ]; then
                if [ -f "$DEST_PATH" ]; then
                    if ! cmp -s "$SOURCE_PATH" "$DEST_PATH"; then
                        echo "  Skipped (modified in downstream): $DEST"
                        continue
                    fi
                fi
                mkdir -p "$(dirname "$DEST_PATH")"
                cp "$SOURCE_PATH" "$DEST_PATH"
                echo "  Updated: $DEST"
            else
                echo "  WARNING: Source file not found: $SOURCE_PATH"
            fi
            ;;

        "rename-if-present")
            # Preserve a customized legacy file while migrating its filename.
            if [ ! -f "$SOURCE_PATH" ]; then
                echo "  WARNING: Source file not found: $SOURCE_PATH"
            elif [ -z "$LEGACY_DEST" ]; then
                echo "  ERROR: [$RULE_ID] rename-if-present requires legacyDestination"
                exit 1
            else
                LEGACY_DEST_PATH="$DEST_DIR/${LEGACY_DEST%/}"
                if [ -f "$DEST_PATH" ] && [ -f "$LEGACY_DEST_PATH" ]; then
                    echo "  ERROR: Both destination and legacy destination exist: $DEST and $LEGACY_DEST"
                    exit 1
                elif [ -f "$DEST_PATH" ]; then
                    echo "  Preserved (exists): $DEST"
                elif [ -f "$LEGACY_DEST_PATH" ]; then
                    mkdir -p "$(dirname "$DEST_PATH")"
                    mv "$LEGACY_DEST_PATH" "$DEST_PATH"
                    echo "  Renamed (preserved): $LEGACY_DEST -> $DEST"
                else
                    mkdir -p "$(dirname "$DEST_PATH")"
                    cp "$SOURCE_PATH" "$DEST_PATH"
                    echo "  Added: $DEST"
                fi
            fi
            ;;

        "merge-env")
            # Merge .env files - add new vars without removing existing
            if [ -f "$SOURCE_PATH" ]; then
                if [ -f "$DEST_PATH" ]; then
                    ADDED_VARS=""
                    while IFS= read -r line || [ -n "$line" ]; do
                        # Skip comments and empty lines
                        [[ "$line" =~ ^[[:space:]]*# ]] && continue
                        [[ -z "${line// }" ]] && continue

                        # Extract var name (everything before first =)
                        VAR_NAME=$(echo "$line" | cut -d'=' -f1)

                        # Check if var exists in destination
                        if ! grep -q "^${VAR_NAME}=" "$DEST_PATH" 2>/dev/null; then
                            echo "" >> "$DEST_PATH"
                            echo "$line" >> "$DEST_PATH"
                            ADDED_VARS="$ADDED_VARS $VAR_NAME"
                        fi
                    done < "$SOURCE_PATH"

                    if [ -n "$ADDED_VARS" ]; then
                        echo "  Added env vars:$ADDED_VARS"
                    else
                        echo "  No new env vars to add"
                    fi
                else
                    mkdir -p "$(dirname "$DEST_PATH")"
                    cp "$SOURCE_PATH" "$DEST_PATH"
                    echo "  Created: $DEST"
                fi
            else
                echo "  WARNING: Source file not found: $SOURCE_PATH"
            fi
            ;;

        *)
            echo "  WARNING: Unknown strategy: $STRATEGY"
            ;;
    esac
done

echo ""
echo "=== Sync Complete ==="
