import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { launchBrowser } from './browser.mjs';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ baseURL });
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.goto('/zamboanga-city/officials', { waitUntil: 'domcontentloaded' });
  const directory = page.locator('main');
  await page.locator('astro-island:not([ssr])').filter({ hasText: 'House of Representatives portraits' }).first().waitFor();
  // Both names also occur in 2019. Only their 2025 roles have portraits.
  await page.getByRole('button', { name: '2019 Election' }).press('Enter');
  await directory.getByRole('img', { name: 'OLASO, KHYMER TAING' }).waitFor({ state: 'hidden' });
  await directory.getByRole('heading', { name: 'OLASO, KHYMER TAING' }).waitFor();
  assert.equal(await directory.locator('img').count(), 0);
  await page.getByRole('button', { name: '2025 Election' }).press('Enter');
  await directory.getByRole('img', { name: 'OLASO, KHYMER TAING' }).waitFor();
  // Check served files against the published House portraits.
  const portraits = [
    ['OLASO, KHYMER TAING', '333dd01dc2df692c03a24ee57b2be8d7fb6d4d826e17abcdc0a205c16a7c1ce5'],
    ['CLIMACO, BENG GARCIA', 'd097af15c2d87e9a7c69e1b08b98587aee8e22d9c7f19e208c0afd51a285cd48'],
  ];
  for (const [name, digest] of portraits) {
    const photo = directory.getByRole('img', { name, exact: true });
    assert.equal(await photo.count(), 1, name);
    await photo.evaluate(image => image.decode());
    const src = await photo.getAttribute('src');
    assert.equal(new URL(src, baseURL).origin, new URL(baseURL).origin);
    assert.equal(createHash('sha256').update(await (await page.request.get(src)).body()).digest('hex'), digest);
  }
} finally {
  await browser.close();
}
