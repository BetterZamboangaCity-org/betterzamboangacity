import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';

export async function launchBrowser(channel = process.env.BROWSER_CHANNEL || 'chromium-headless-shell') {
  const name = process.env.BROWSER_ENGINE || 'chromium';
  const engines = { chromium, firefox, webkit };
  assert.ok(Object.hasOwn(engines, name), `Unsupported BROWSER_ENGINE: ${name}`);
  console.log(`Browser engine: ${name}`);
  return engines[name].launch({ headless: true, ...(name === 'chromium' ? { channel } : {}) });
}
