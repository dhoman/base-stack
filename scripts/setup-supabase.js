#!/usr/bin/env node
/**
 * Setup script for configuring Supabase local development
 *
 * This script updates supabase/config.toml with:
 * - A unique project_id (based on directory name)
 * - Custom port range to avoid conflicts with other local Supabase instances
 * - Optionally generates a new JWT secret
 *
 * WHEN TO RUN:
 * - Once after cloning/creating a new project from base-stack template
 * - If you need to change the port range to avoid conflicts
 *
 * USAGE:
 *   node scripts/setup-supabase.js                    # Auto-generate based on directory name
 *   node scripts/setup-supabase.js --port-base 55000  # Use custom port base (55000-55999)
 *   node scripts/setup-supabase.js --new-jwt          # Also generate new JWT secret
 *   node scripts/setup-supabase.js --project-id myapp # Override project ID
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Parse command line arguments
const args = process.argv.slice(2);
const getArg = (name) => {
  const index = args.indexOf(name);
  return index !== -1 ? args[index + 1] : null;
};
const hasFlag = (name) => args.includes(name);

// Configuration
const CONFIG_PATH = 'supabase/config.toml';

// Port offsets from base (matching Supabase defaults)
const PORT_OFFSETS = {
  shadow_port: 320,    // 54320 -> shadow database
  api_port: 321,       // 54321 -> API
  db_port: 322,        // 54322 -> Database
  studio_port: 323,    // 54323 -> Studio
  inbucket_port: 324,  // 54324 -> Email testing
  analytics_port: 327, // 54327 -> Analytics
  pooler_port: 329,    // 54329 -> Connection pooler
};

// Inspector port is separate (not based on 54xxx range)
const INSPECTOR_PORT_DEFAULT = 8083;

function generateJwtSecret() {
  return crypto.randomBytes(64).toString('base64');
}

function getProjectIdFromDirectory() {
  return path.basename(process.cwd());
}

function calculatePortBase(projectId) {
  // Generate a deterministic port base from project name
  // This ensures the same project always gets the same ports
  let hash = 0;
  for (let i = 0; i < projectId.length; i++) {
    const char = projectId.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }

  // Map to a port range: 54000-59000 (gives us ~50 possible bases)
  // Using modulo to get a number 0-50, then multiply by 100 and add to 54000
  const offset = Math.abs(hash % 50) * 100;
  return 54000 + offset;
}

function updateConfig(config, projectId, portBase, newJwt) {
  let updated = config;

  // Update project_id
  updated = updated.replace(
    /^project_id = ".*"/m,
    `project_id = "${projectId}"`
  );

  // Update ports
  updated = updated.replace(
    /^(port = )54321(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.api_port}$2`
  );

  updated = updated.replace(
    /^(port = )54322(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.db_port}$2`
  );

  updated = updated.replace(
    /^(shadow_port = )54320(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.shadow_port}$2`
  );

  updated = updated.replace(
    /^(port = )54323(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.studio_port}$2`
  );

  updated = updated.replace(
    /^(port = )54324(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.inbucket_port}$2`
  );

  updated = updated.replace(
    /^(port = )54327(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.analytics_port}$2`
  );

  updated = updated.replace(
    /^(port = )54329(\s*#.*)?$/m,
    `$1${portBase + PORT_OFFSETS.pooler_port}$2`
  );

  // Update inspector port (offset from 8083 based on port base)
  const inspectorOffset = Math.floor((portBase - 54000) / 100);
  updated = updated.replace(
    /^(inspector_port = )\d+/m,
    `$1${INSPECTOR_PORT_DEFAULT + inspectorOffset}`
  );

  // Optionally add/update JWT secret
  if (newJwt) {
    const jwtSecret = generateJwtSecret();
    // Check if jwt_secret already exists in [auth] section
    if (updated.match(/^\[auth\][\s\S]*?jwt_secret\s*=/m)) {
      updated = updated.replace(
        /^(jwt_secret = )".*"/m,
        `$1"${jwtSecret}"`
      );
    } else {
      // Add jwt_secret after [auth] section header
      updated = updated.replace(
        /^(\[auth\]\n)/m,
        `$1jwt_secret = "${jwtSecret}"\n`
      );
    }
  }

  return updated;
}

function main() {
  // Check if config exists
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error('Error: supabase/config.toml not found.');
    console.error('Make sure you run this from the project root.');
    process.exit(1);
  }

  // Determine project ID
  const projectId = getArg('--project-id') || getProjectIdFromDirectory();

  // Determine port base
  let portBase;
  const customPortBase = getArg('--port-base');
  if (customPortBase) {
    portBase = parseInt(customPortBase, 10);
    if (isNaN(portBase) || portBase < 1024 || portBase > 65000) {
      console.error('Error: --port-base must be a number between 1024 and 65000');
      process.exit(1);
    }
  } else {
    portBase = calculatePortBase(projectId);
  }

  // Check for new JWT flag
  const generateNewJwt = hasFlag('--new-jwt');

  // Read and update config
  const config = fs.readFileSync(CONFIG_PATH, 'utf8');
  const updated = updateConfig(config, projectId, portBase, generateNewJwt);

  // Write back
  fs.writeFileSync(CONFIG_PATH, updated);

  // Output summary
  console.log('\n┌─────────────────────────────────────────────────────────────┐');
  console.log('│              Supabase Local Config Updated                  │');
  console.log('├─────────────────────────────────────────────────────────────┤');
  console.log(`│  Project ID:     ${projectId.padEnd(42)}│`);
  console.log(`│  Port Base:      ${String(portBase).padEnd(42)}│`);
  console.log('├─────────────────────────────────────────────────────────────┤');
  console.log('│  Service              Port                                  │');
  console.log('├─────────────────────────────────────────────────────────────┤');
  console.log(`│  API URL:             http://localhost:${portBase + PORT_OFFSETS.api_port}                  │`);
  console.log(`│  Database:            localhost:${portBase + PORT_OFFSETS.db_port}                        │`);
  console.log(`│  Studio:              http://localhost:${portBase + PORT_OFFSETS.studio_port}                  │`);
  console.log(`│  Inbucket (Email):    http://localhost:${portBase + PORT_OFFSETS.inbucket_port}                  │`);
  console.log(`│  Analytics:           http://localhost:${portBase + PORT_OFFSETS.analytics_port}                  │`);
  if (generateNewJwt) {
    console.log('├─────────────────────────────────────────────────────────────┤');
    console.log('│  New JWT secret generated                                  │');
  }
  console.log('└─────────────────────────────────────────────────────────────┘');
  console.log('\nNext steps:');
  console.log('  1. Run: supabase start');
  console.log(`  2. Update .env.local with the new API URL (port ${portBase + PORT_OFFSETS.api_port})`);
  console.log('  3. The anon/service keys will be shown after supabase start\n');
}

main();
