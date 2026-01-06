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

// Port offsets from base (simple sequential offsets)
const PORT_OFFSETS = {
  shadow_port: 0,      // Base + 0: shadow database
  api_port: 1,         // Base + 1: API
  db_port: 2,          // Base + 2: Database
  studio_port: 3,      // Base + 3: Studio
  inbucket_port: 4,    // Base + 4: Email testing
  analytics_port: 7,   // Base + 7: Analytics
  pooler_port: 9,      // Base + 9: Connection pooler
};
const INSPECTOR_OFFSET = 10;

// Ports to avoid (common services that might conflict)
const BLACKLISTED_PORTS = [
  3000, 3001, 3002,    // Common dev servers (Next.js, React, etc.)
  5432, 5433,          // PostgreSQL
  6379,                // Redis
  8080, 8081, 8082, 8083, 8084, 8085, 8086, // Common app servers
  27017,               // MongoDB
];

function generateJwtSecret() {
  return crypto.randomBytes(64).toString('base64');
}

function getProjectIdFromDirectory() {
  return path.basename(process.cwd());
}

/**
 * Check if a port range is safe (doesn't include blacklisted ports)
 */
function isPortRangeSafe(base) {
  const maxOffset = Math.max(...Object.values(PORT_OFFSETS), INSPECTOR_OFFSET);
  for (let offset = 0; offset <= maxOffset; offset++) {
    if (BLACKLISTED_PORTS.includes(base + offset)) {
      return false;
    }
  }
  return true;
}

/**
 * Generate a deterministic port base from project name
 * Uses range 40000-60000 with 500 ports per project (40 possible slots)
 */
function calculatePortBase(projectId) {
  let hash = 0;
  for (let i = 0; i < projectId.length; i++) {
    const char = projectId.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }

  // Range: 40000-60000, 500 ports per project = 40 slots
  let slot = Math.abs(hash % 40);
  let portBase = 40000 + (slot * 500);

  // If the calculated range includes blacklisted ports, try next slot
  let attempts = 0;
  while (!isPortRangeSafe(portBase) && attempts < 40) {
    slot = (slot + 1) % 40;
    portBase = 40000 + (slot * 500);
    attempts++;
  }

  return portBase;
}

/**
 * Update a port value within a specific TOML section
 * @param {string} content - The TOML content
 * @param {string} section - The section name (e.g., 'api', 'db', 'db.pooler')
 * @param {string} key - The key name (e.g., 'port', 'shadow_port')
 * @param {number} newPort - The new port value
 * @returns {string} - Updated content
 */
function updatePortInSection(content, section, key, newPort) {
  const lines = content.split('\n');
  const sectionHeader = `[${section}]`;
  let inSection = false;
  let sectionDepth = section.split('.').length;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Check if we're entering the target section
    if (line === sectionHeader) {
      inSection = true;
      continue;
    }

    // Check if we've left the section (hit another section header)
    if (inSection && line.startsWith('[')) {
      // Check if it's a subsection or a new section
      const newSectionDepth = (line.match(/\./g) || []).length + 1;
      if (!line.startsWith(`[${section}.`) || newSectionDepth <= sectionDepth) {
        inSection = false;
      }
    }

    // If we're in the section, look for the key
    if (inSection) {
      const keyPattern = new RegExp(`^(${key}\\s*=\\s*)\\d+(\\s*#.*)?$`);
      if (keyPattern.test(line)) {
        lines[i] = lines[i].replace(keyPattern, `$1${newPort}$2`);
        break;
      }
    }
  }

  return lines.join('\n');
}

function updateConfig(config, projectId, portBase, newJwt) {
  let updated = config;

  // Update project_id
  updated = updated.replace(
    /^project_id = ".*"/m,
    `project_id = "${projectId}"`
  );

  // Update ports in their respective sections
  updated = updatePortInSection(updated, 'api', 'port', portBase + PORT_OFFSETS.api_port);
  updated = updatePortInSection(updated, 'db', 'port', portBase + PORT_OFFSETS.db_port);
  updated = updatePortInSection(updated, 'db', 'shadow_port', portBase + PORT_OFFSETS.shadow_port);
  updated = updatePortInSection(updated, 'db.pooler', 'port', portBase + PORT_OFFSETS.pooler_port);
  updated = updatePortInSection(updated, 'studio', 'port', portBase + PORT_OFFSETS.studio_port);
  updated = updatePortInSection(updated, 'inbucket', 'port', portBase + PORT_OFFSETS.inbucket_port);
  updated = updatePortInSection(updated, 'analytics', 'port', portBase + PORT_OFFSETS.analytics_port);
  updated = updatePortInSection(updated, 'edge_runtime', 'inspector_port', portBase + INSPECTOR_OFFSET);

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
    if (!isPortRangeSafe(portBase)) {
      console.warn('Warning: Custom port base may conflict with common services');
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
  const apiPort = portBase + PORT_OFFSETS.api_port;
  const dbPort = portBase + PORT_OFFSETS.db_port;
  const studioPort = portBase + PORT_OFFSETS.studio_port;
  const inbucketPort = portBase + PORT_OFFSETS.inbucket_port;
  const analyticsPort = portBase + PORT_OFFSETS.analytics_port;

  console.log('\n┌────────────────────────────────────────────────────────┐');
  console.log('│           Supabase Local Config Updated                │');
  console.log('├────────────────────────────────────────────────────────┤');
  console.log(`│  Project ID:    ${projectId.padEnd(38)}│`);
  console.log(`│  Port Base:     ${String(portBase).padEnd(38)}│`);
  console.log('├────────────────────────────────────────────────────────┤');
  console.log('│  Service            URL                                │');
  console.log('├────────────────────────────────────────────────────────┤');
  console.log(`│  API:               http://localhost:${apiPort}`.padEnd(56) + '│');
  console.log(`│  Database:          localhost:${dbPort}`.padEnd(56) + '│');
  console.log(`│  Studio:            http://localhost:${studioPort}`.padEnd(56) + '│');
  console.log(`│  Inbucket (Email):  http://localhost:${inbucketPort}`.padEnd(56) + '│');
  console.log(`│  Analytics:         http://localhost:${analyticsPort}`.padEnd(56) + '│');
  if (generateNewJwt) {
    console.log('├────────────────────────────────────────────────────────┤');
    console.log('│  ✓ New JWT secret generated                           │');
  }
  console.log('└────────────────────────────────────────────────────────┘');
  console.log('\nNext steps:');
  console.log('  1. Run: supabase stop && supabase start');
  console.log(`  2. Update .env.local with NEXT_PUBLIC_SUPABASE_URL=http://localhost:${apiPort}`);
  console.log('  3. The anon/service keys will be shown after supabase start\n');
}

main();
