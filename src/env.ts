// Environment configuration
// Follows 12-factor app principles using environment variables

// Deno automatically loads .env files with --env flag, no library needed
// For development: deno run --env src/http.ts

// Home Assistant configuration
export const hassUrl = Deno.env.get('HASS_URL') || 'http://localhost:8123';

export const hassToken = Deno.env.get('HASS_TOKEN') || Deno.env.get('ACCESS_TOKEN') || null;

// Browser configuration
export const chromiumExecutable = Deno.env.get('CHROMIUM_PATH') || '/usr/bin/chromium';

export const keepBrowserOpen = Deno.env.get('KEEP_BROWSER_OPEN') === 'true';

// Server Url
export const port = parseInt(Deno.env.get('PORT') || '10000', 10);
export const serverUrl = Deno.env.get('SERVER_URL') ||
  `http://localhost:${port}`;

// Debug mode
export const debug = Deno.env.get('DEBUG') === 'true';

// Validate required environment variables
if (!hassToken) {
  console.error('Error: HASS_TOKEN environment variable is required');
  console.error('Set it with: export HASS_TOKEN=your_token_here');
  console.error('Or create a .env file and run with: deno run --env src/http.ts');
  Deno.exit(1);
}
