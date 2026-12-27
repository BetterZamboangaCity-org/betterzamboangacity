import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const evidence = process.env.TEST_EVIDENCE_DIR || 'test-results/contrast';
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'chromium-headless-shell' });
const context = await browser.newContext();
const page = await context.newPage();
const results = [];
try {
  // External media are outside this deterministic rendered-text check.
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', '/services', '/services/command-center-emergency-911', '/ordinances/regulatory-ordinances', '/contact/disaster', '/branding', '/ordinances/revenue-ordinances', '/zamboanga-city/flood-control', '/government/barangays', '/government/barangays/ayala', '/zamboanga-city/history', '/zamboanga-city/minimum-wage', '/zamboanga-city/officials']) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      if (path === '/services') await page.locator('main a[href^="/services/"]').first().waitFor();
      if (path.includes('ordinances')) await page.getByRole('button', { name: 'Quick Preview', exact: true }).filter({ visible: true }).first().waitFor();
      if (path === '/contact/disaster') await page.locator('.facility-card').first().waitFor();
      if (path === '/zamboanga-city/flood-control') await page.getByRole('button', { name: /Inspect project P00522042MN$/ }).waitFor();
      await page.addStyleTag({ content: 'astro-dev-toolbar { display:none !important; }' });
      const states = path.includes('revenue-ordinances') ? ['filtered']
        : path === '/services' ? ['page', 'detail'] : path.includes('ordinances') || path.includes('flood-control') ? ['page', 'dialog'] : ['page'];
      for (const state of states) {
        if (state === 'filtered') {
          const subject = page.getByRole('button', { name: /^Taxation & Revenue/ }).filter({ visible: true });
          await subject.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await subject.click();
          await page.getByRole('button', { name: /^Overall/ }).filter({ visible: true }).evaluate(node => node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }));
        }
        if (state === 'dialog') {
          const button = path.includes('flood-control') ? page.getByRole('button', { name: /Inspect project P00522042MN$/ })
            : page.getByRole('button', { name: 'Quick Preview', exact: true }).filter({ visible: true }).first();
          await button.click();
          await page.locator('dialog[open]').waitFor();
        }
        if (state === 'detail') {
          await page.locator('main a[href^="/services/"]').first().click();
          await page.getByRole('heading', { name: 'Requirements', exact: true }).waitFor();
        }
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => !document.getAnimations().some(animation =>
          animation.playState === 'running' && animation.effect.getComputedTiming().endTime !== Infinity));
        const result = await new AxeBuilder({ page }).withRules(['color-contrast', 'definition-list', 'dlitem']).analyze();
        const name = `${width}-${path.replaceAll('/', '_') || 'home'}-${state}`;
        results.push({ name, violations: result.violations, incomplete: result.incomplete });
        await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: true });
        if (state === 'dialog') await page.keyboard.press('Escape');
      }
    }
  }
  await writeFile(`${evidence}/results.json`, JSON.stringify(results, null, 2));
  const failures = results.flatMap(result => result.violations.map(violation => ({ state: result.name, nodes: violation.nodes.map(node => ({ target: node.target, summary: node.failureSummary })) })));
  console.log(JSON.stringify({ checkedStates: results.length, violations: failures, incomplete: results.reduce((sum, result) => sum + result.incomplete.length, 0) }, null, 2));
  assert.deepEqual(failures, [], 'Selected states must meet the axe contrast and list-structure checks');
} finally {
  await browser.close();
}
