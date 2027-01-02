// Babel --copy-files also copies non-JS files from ignored dependency trees.
// Only ship the public folder and JSON resources needed by the application.
const fs = require('node:fs');
const path = require('node:path');
fs.cpSync('public', 'dist/public', { recursive: true });
for (const name of fs.readdirSync('utils')) {
  if (name.endsWith('.json')) fs.copyFileSync(path.join('utils', name), path.join('dist/utils', name));
}
