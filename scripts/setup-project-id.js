const fs = require('fs');
const path = require('path');

// Get current directory name
const currentDir = path.basename(process.cwd());

// Read the config file
const configPath = 'supabase/config.toml';
if (!fs.existsSync(configPath)) {
  console.error('Error: supabase/config.toml not found. Make sure you run this from the project root.');
  process.exit(1);
}

const config = fs.readFileSync(configPath, 'utf8');

// Update the project_id line
const updated = config.replace(
  /^project_id = ".*"/m,
  `project_id = "${currentDir}"`
);

// Write back to file
fs.writeFileSync(configPath, updated);

console.log(`✓ Updated project_id to: ${currentDir}`);