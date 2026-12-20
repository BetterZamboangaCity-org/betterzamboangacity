import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launchBrowser } from './browser.mjs';
import { attributes, checkMetadata } from './metadata.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
// The directory is prerendered, so the server sends the same unfiltered HTML for every query. The filters apply in the browser.
const unfilteredDirectory = (await (await fetch(`${base}/services`)).text()).replaceAll('<!-- -->', '');
for (const query of ['search=birth+certificate', 'q=health+certificate&category=Health+%26+Wellness', 'search=unlisted-service&q=birth']) {
  const response = await fetch(`${base}/services?${query}`);
  assert.equal(response.status, 200, query);
  const html = await response.text();
  checkMetadata(html, 'https://www.betterzamboangacity.org/services');
  assert.deepEqual(attributes(html.replaceAll('<!-- -->', ''), 'input', 'id', 'service-search').map(input => input.value), [''], `${query}: server HTML has no filter, so it cannot mismatch hydration`);
}
assert.match(unfilteredDirectory, /role="status"[^>]*>\d+ services<\/p>/);

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  const hydrationErrors = [];
  page.on('console', message => { if (/hydration|hydrating|server rendered/i.test(message.text())) hydrationErrors.push(message.text()); });
  page.on('pageerror', error => hydrationErrors.push(error.message));
  const filtered = async (query, search) => {
    await page.goto(`${base}/services?${query}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.waitForFunction(value => document.querySelector('#service-search')?.value === value, search);
    return {
      input: await page.locator('#service-search').inputValue(),
      selected: await page.locator('#service-category').inputValue(),
      status: await page.getByRole('status').innerText(),
      hrefs: await page.locator('main a[href^="/services/"]').evaluateAll(links => links.map(link => link.getAttribute('href'))),
    };
  };
  const birth = await filtered('search=birth+certificate', 'birth certificate');
  assert.ok(birth.hrefs.includes('/services/civil-registrar-birth-registration?search=birth+certificate'));
  assert.ok(!birth.hrefs.some(href => /^\/services\/building-permit(?:[?]|$)/.test(href)));
  assert.match(birth.status, /^5 services$/);
  const legacy = await filtered('q=health+certificate&category=Health+%26+Wellness', 'health certificate');
  assert.equal(legacy.selected, 'health-wellness');
  assert.match(legacy.status, /^2 services · Category: Health & Wellness$/);
  assert.ok(legacy.hrefs.some(href => href.startsWith('/services/food-worker-health-certificate?')));
  assert.ok(!legacy.hrefs.some(href => /^\/services\/veterinary-health-certificate(?:[?]|$)/.test(href)));
  const empty = await filtered('search=unlisted-service&q=birth', 'unlisted-service');
  assert.match(empty.status, /^0 services$/);
  await page.getByRole('heading', { name: 'No indexed services found', exact: true }).waitFor();
  assert.ok(!empty.hrefs.some(href => /^\/services\/civil-registrar-birth-registration(?:[?]|$)/.test(href)));
  assert.deepEqual(hydrationErrors, [], 'Applying URL filters after hydration reports no mismatch');
  console.log('PASS: prerendered directory, filters from the URL after hydration, legacy search and category title, no matches, and canonical metadata');

  // Filtered URLs must never show the prerendered unfiltered list once the page paints. A page script hides the results until the island applies the filters.
  const probe = () => {
    window.__unfilteredFrames = 0;
    window.__flagSeen = false;
    new MutationObserver(() => { if (document.documentElement.hasAttribute('data-filtering')) window.__flagSeen = true; }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-filtering'] });
    const tick = () => {
      if (/[?&](search|q|category)=/.test(location.search)) {
        const region = document.querySelector('.services-results');
        if (region && getComputedStyle(region).visibility !== 'hidden' && document.querySelectorAll('main a[href^="/services/"]').length > 50) window.__unfilteredFrames++;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const newProbedPage = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
    const probed = await context.newPage();
    probed.on('pageerror', error => hydrationErrors.push(error.message));
    probed.on('console', message => { if (/hydration|hydrating|server rendered/i.test(message.text())) hydrationErrors.push(message.text()); });
    await probed.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await probed.addInitScript(probe);
    return probed;
  };
  const expectFiltered = async (probed, label, status) => {
    await probed.waitForFunction(() => !document.querySelector('astro-island[ssr]') && !document.documentElement.hasAttribute('data-filtering'));
    await probed.getByRole('status').filter({ hasText: status }).waitFor();
    await probed.waitForTimeout(300);
    assert.equal(await probed.evaluate(() => window.__unfilteredFrames), 0, `${label}: the unfiltered list never paints`);
    assert.equal(await probed.evaluate(() => window.__flagSeen), true, `${label}: the page script hid the results while the island loaded`);
    assert.equal(await probed.evaluate(() => getComputedStyle(document.querySelector('.services-results')).visibility), 'visible', `${label}: filtered results are shown`);
  };
  const filterCases = [['search=birth+certificate', /^5 services$/], ['q=health+certificate&category=Health+%26+Wellness', /^2 services · Category: Health & Wellness$/], ['search=unlisted-service', /^0 services$/], ['category=public-safety', /^\d+ services · Category: Public Safety/]];
  const probed = await newProbedPage();
  for (const [query, status] of filterCases) {
    await probed.goto(`${base}/services?${query}`, { waitUntil: 'domcontentloaded' });
    await expectFiltered(probed, query, status);
  }
  // ClientRouter entry: header search, back/forward, then a link to the unfiltered directory.
  await probed.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await probed.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await probed.evaluate(() => { window.__flagSeen = false; });
  const headerSearch = probed.locator('form[action="/services"] input[name="search"]').first();
  await headerSearch.fill('birth certificate');
  await headerSearch.evaluate(input => input.form.requestSubmit());
  await probed.waitForURL('**/services?search=birth+certificate', { waitUntil: 'commit' });
  await expectFiltered(probed, 'header search', /^5 services$/);
  await probed.evaluate(() => { window.__flagSeen = false; });
  await probed.locator('main a[href^="/services/civil-registrar-birth-registration"]').first().click();
  await probed.waitForURL('**/services/civil-registrar-birth-registration**', { waitUntil: 'commit' });
  await probed.getByRole('heading', { name: 'Requirements', exact: true }).waitFor();
  await probed.evaluate(() => { window.__flagSeen = false; });
  await probed.goBack({ waitUntil: 'commit' });
  await probed.waitForURL('**/services?search=birth+certificate', { waitUntil: 'commit' });
  await expectFiltered(probed, 'back', /^5 services$/);
  await probed.goForward({ waitUntil: 'commit' });
  await probed.waitForURL('**/services/civil-registrar-birth-registration**', { waitUntil: 'commit' });
  await probed.getByRole('heading', { name: 'Requirements', exact: true }).waitFor();
  await probed.evaluate(() => { window.__flagSeen = false; });
  await probed.goBack({ waitUntil: 'commit' });
  await expectFiltered(probed, 'back again', /^5 services$/);
  await probed.locator('header a[href="/services"]').first().click();
  await probed.waitForFunction(() => location.pathname === '/services' && !location.search && document.querySelectorAll('main a[href^="/services/"]').length > 200);
  assert.equal(await probed.evaluate(() => document.documentElement.hasAttribute('data-filtering')), false, 'Navigating to /services without filters clears the flag');
  assert.equal(await probed.evaluate(() => getComputedStyle(document.querySelector('.services-results')).visibility), 'visible');
  await probed.context().close();

  // The unfiltered page never sets the flag or hides anything.
  const unfiltered = await newProbedPage();
  await unfiltered.goto(base + '/services', { waitUntil: 'domcontentloaded' });
  await unfiltered.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await unfiltered.getByRole('heading', { name: 'Browse by Life Event', exact: true }).waitFor();
  assert.equal(await unfiltered.evaluate(() => window.__flagSeen), false, 'No flag without filters');
  assert.equal(await unfiltered.evaluate(() => getComputedStyle(document.querySelector('.services-results')).visibility), 'visible');
  assert.ok(await unfiltered.locator('main a[href^="/services/"]').count() > 200);
  await unfiltered.context().close();

  // Without JavaScript nothing sets the flag, so crawlers and no-JS visitors keep the full list.
  const noScript = await newProbedPage({ javaScriptEnabled: false });
  await noScript.goto(base + '/services?search=birth', { waitUntil: 'domcontentloaded' });
  assert.equal(await noScript.evaluate(() => document.documentElement.hasAttribute('data-filtering')), false);
  assert.equal(await noScript.evaluate(() => getComputedStyle(document.querySelector('.services-results')).visibility), 'visible');
  assert.ok(await noScript.locator('main a[href^="/services/"]').count() > 200);
  await noScript.context().close();

  assert.deepEqual(hydrationErrors, [], 'The flag causes no hydration mismatch or page error');
  // If the island never loads, the failsafe shows the full list after a short delay instead of hiding it for good.
  const stalled = await newProbedPage();
  await stalled.route('**/*', route => route.request().resourceType() === 'script' ? route.abort() : route.fallback());
  await stalled.goto(base + '/services?search=birth', { waitUntil: 'domcontentloaded' });
  assert.equal(await stalled.evaluate(() => document.documentElement.hasAttribute('data-filtering')), true);
  assert.equal(await stalled.evaluate(() => getComputedStyle(document.querySelector('.services-results')).visibility), 'hidden', 'Results are hidden while the island loads');
  assert.equal(await stalled.getByRole('status').count(), 0, 'Hidden results are not exposed to assistive technology');
  await stalled.waitForFunction(() => getComputedStyle(document.querySelector('.services-results')).visibility === 'visible', undefined, { timeout: 10000 });
  assert.ok(await stalled.locator('main a[href^="/services/"]').count() > 200, 'The failsafe shows the full list');
  await stalled.context().close();
  console.log('PASS: filtered /services never paints the unfiltered list on load, header search, back/forward; no flag without filters or JavaScript; failsafe reveals results');
  await page.goto(base + '/services?search=birth', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await page.waitForFunction(() => document.querySelector('#service-search')?.value === 'birth');
  const weather = page.locator('#topbar-weather-container');
  const rate = page.locator('#rate-display');
  assert.equal(await weather.isVisible(), false, 'Unavailable weather must not show placeholders');
  assert.equal(await rate.isVisible(), false, 'Unavailable exchange rates must not show placeholders');
  const weatherURL = 'https://api.open-meteo.com/**';
  const ratesURL = 'https://open.er-api.com/**';
  const headers = { 'Access-Control-Allow-Origin': '*' };
  await page.route(weatherURL, route => route.fulfill({ headers, json: { current: { temperature_2m: 27, relative_humidity_2m: 76, weather_code: 0, wind_speed_10m: 5 } } }));
  await page.route(ratesURL, route => route.fulfill({ headers, json: { rates: { USD: 0.02 } } }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await weather.getByText('27°C', { exact: true }).waitFor({ state: 'visible' });
  await rate.filter({ hasText: '1 USD = ₱ 50.00' }).waitFor({ state: 'visible' });
  await page.unroute(weatherURL);
  await page.unroute(ratesURL);
  await page.waitForFunction(() => document.querySelector('#service-search')?.value === 'birth');
  const service = page.locator('main a[href^="/services/civil-registrar-birth-registration"]').first();
  await service.waitFor({ timeout: 5000 });
  const href = await service.getAttribute('href');
  assert.ok(href?.startsWith('/services/'), 'A service has its own shareable URL');
  await service.click();
  await page.waitForURL('**/services/**');
  assert.equal(await page.locator('main').count(), 1);
  assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1);
  await page.getByRole('heading', { name: 'Requirements', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Service steps', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Fees', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Processing time', exact: true }).waitFor();
  assert.ok(await page.locator('main a[href*="CITIZENS-CHARTER"]').count(), 'Source page remains available');
  const birthFees = await page.locator('#fees').innerText();
  assert.match(birthFees, /Admission of Paternity.*100/i);
  assert.match(birthFees, /AUSF.*100/i);
  assert.match(birthFees, /does not establish.*every birth registration/i, 'Conditional source charges do not become a universal fee');
  assert.match(await page.locator('#processing-time').innerText(), /3 days,?\s*7 minutes/);
  assert.equal(new URL(page.url()).searchParams.get('search'), 'birth');
  await page.getByRole('link', { name: '← Back to services', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search city services', exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('#service-search')?.value === 'birth');
  await page.goto(base + '/services/civil-registrar-certified-copies-non-availability');
  const copyFees = await page.locator('#fees').innerText();
  assert.match(copyFees, /50/);
  assert.match(copyFees, /30/);
  assert.match(copyFees, /additional copy/i);
  assert.match(await page.locator('#processing-time').innerText(), /7 minutes/);
  assert.match(await page.locator('#processing-time').innerText(), /day of the request/i);
  for (const [id, market, minutes] of [
    ['administrator-sta-cruz-stallholder-certification', /Sta\. Cruz|Bagsakan/, /6 minutes/],
    ['administrator-main-market-stallholder-certification', /Main Market/, /8 minutes/],
  ]) {
    await page.goto(`${base}/services/${id}`);
    assert.match(await page.getByRole('heading', { level: 1 }).innerText(), market);
    assert.match(await page.locator('#processing-time').innerText(), minutes);
  }
  await page.goto(base + '/services/command-center-emergency-911');
  assert.equal(await page.getByRole('link', { name: 'call 911', exact: true }).getAttribute('href'), 'tel:911');
  assert.match(await page.locator('main').innerText(), /not a waiting period before calling/);
  await page.goto(base + '/services/civil-registrar-birth-registration?search=birth&category=https%3A%2F%2Foutside.invalid&returnTo=https%3A%2F%2Foutside.invalid');
  await page.waitForFunction(() => new URL(document.querySelector('a[data-service-return]').href).searchParams.get('search') === 'birth');
  const returnURL = new URL(await page.getByRole('link', { name: '← Back to services', exact: true }).getAttribute('href'), base);
  assert.equal(returnURL.origin, new URL(base).origin);
  assert.equal(returnURL.pathname, '/services');
  assert.equal(returnURL.searchParams.has('returnTo'), false);
  assert.equal(returnURL.searchParams.get('category'), 'https://outside.invalid');
  await page.goto(base + '/services?search=health%20certificate');
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await page.waitForFunction(() => document.querySelector('#service-search')?.value === 'health certificate');
  const healthResults = await page.locator('main a[href^="/services/"] h2').allTextContents();
  assert.ok(healthResults.length >= 2);
  assert.ok(healthResults.every(title => /health certificate/i.test(title)), 'A phrase search must not combine Health Office with unrelated death/dental certificate titles');
  assert.equal(await page.getByRole('heading', { name: 'Browse by Life Event', exact: true }).count(), 0, 'Filtered results remain above discovery shortcuts');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByRole('heading', { name: 'Browse by Life Event', exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Search city services', exact: true }).fill('financial assistance');
  await page.locator('main a[href^="/services/cswdo-aics"]').waitFor();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByRole('heading', { name: 'Browse by Life Event', exact: true }).waitFor();
  // Literal oracles below come from independently read charter pages, not the rendered dataset.
  for (const [id, expected, starts] of [
    ['veterinary-swine-artificial-insemination', '732, 750', [732, 750]],
    ['mayor-assistance-correspondence', '439–440, 525–526', [439, 525]],
    ['building-permit', '267–271, 274–275', [267, 274]],
  ]) {
    await page.goto(`${base}/services/${id}`);
    const citation = page.locator('main [data-page-header]');
    assert.ok((await citation.innerText()).includes(`PDF pages ${expected}`), id);
    for (const start of starts) assert.equal(await citation.locator(`a[href$="#page=${start}"]`).count(), 1, `${id}: link to each separate source section`);
    assert.ok((await page.locator('#source-notes').innerText()).includes(`PDF pages ${expected}`));
  }
  for (const id of ['disaster-preparedness-training', 'disaster-prevention-mitigation-assistance']) {
    await page.goto(`${base}/services/${id}`);
    const steps = await page.locator('#service-steps').innerText();
    assert.match(steps, /zcdrrmo2014@gmail\.com/, 'PDF 260/262 recipient');
    assert.doesNotMatch(steps, /zcdrrmo 2014/);
  }
  for (const id of ['cdrrmo', 'ocenr', 'cgso', 'chrmo', 'command-center', 'planning', 'cswdo', 'treasurer', 'veterinary']) {
    const response = await page.request.get(`${base}/services/${id}-file-complaint`);
    assert.equal(response.status(), 200, `${id}: independently actionable office complaint procedure`);
  }
  for (const id of ['cdrrmo-file-complaint', 'command-center-file-complaint']) {
    await page.goto(`${base}/services/${id}`);
    const requirements = await page.locator('#requirements').innerText();
    assert.match(requirements, /client feedback form/i);
    assert.match(requirements, /Client Complaint Form/);
    assert.doesNotMatch(requirements, /Client Feedback and Complaints Form/);
    assert.match(requirements, /For paper feedback/);
    assert.match(requirements, /For paper complaints/);
  }
  await page.goto(base + '/services/cdrrmo-file-complaint');
  const complaintContact = await page.locator('main [data-page-header]').innerText();
  assert.match(complaintContact, /Complaint inquiries and follow-up:.*990-1171/);
  assert.doesNotMatch(complaintContact, /955-9601/);
  assert.match(await page.getByRole('link', { name: 'Office contact source', exact: true }).getAttribute('href'), /#page=265$/);
  const feedbackOptions = (await page.locator('#service-steps li').first().innerText()).split('For a complaint')[0];
  assert.match(feedbackOptions, /990-1171/);
  assert.match(await page.locator('main').innerText(), /does not state whether.*voice.*SMS/i);
  for (const [id, place, phone] of [
    ['civil-registrar-send-feedback', /corner near the office entrance/, /09559716029/],
    ['colegio-send-feedback', /corner of the guard house/, /0975-455-7201/],
  ]) {
    const response = await page.goto(`${base}/services/${id}`);
    assert.equal(response.status(), 200);
    assert.match(await page.locator('#requirements').innerText(), /Feedback Form/);
    assert.match(await page.locator('#service-steps').innerText(), place);
    assert.match(await page.locator('#processing-time').innerText(), /every Friday/);
    assert.match(await page.locator('#processing-time').innerText(), /within three days/);
    assert.match(await page.locator('main [data-page-header]').innerText(), phone);
    assert.match(await page.locator('#fees').innerText(), /does not state a fee/);
  }
  for (const id of ['budget-file-complaint', 'assessor-file-complaint']) {
    await page.goto(`${base}/services/${id}`);
    assert.match(await page.locator('#requirements li').first().innerText(), /Where to secure: Not stated in the charter/);
  }
  await page.goto(base + '/services/accountant-file-complaint');
  assert.match(await page.locator('#requirements li').first().innerText(), /Where to secure: Outside the Accounting Office/, 'PDF62 explicitly provides a pickup source; PDF140/209 only give drop-off points');
  await page.goto(base + '/services/cswdo-file-complaint');
  assert.doesNotMatch(await page.locator('#service-steps').innerText(), /permits email feedback and complaints/);
  assert.match(await page.locator('main').innerText(), /does not clearly confirm.*email.*complaint/i);
  await page.goto(base + '/services/ocenr-file-complaint');
  assert.match(await page.locator('#requirements').innerText(), /Customer’s Feedback Form/);
  assert.doesNotMatch(await page.locator('#requirements').innerText(), /Client Feedback and Complaints Form/);
  const escalation = await page.locator('#service-steps').innerText();
  assert.match(escalation, /Department Head[\s\S]*five days/);
  assert.match(escalation, /City Administrator[\s\S]*ten days/);
  assert.match(escalation, /Mayor[\s\S]*three months/);
  assert.match(await page.locator('#fees').innerText(), /does not state a fee/);
  for (const id of ['cgso-supplier-delivery-acceptance', 'cgso-property-communication']) {
    await page.goto(`${base}/services/${id}`);
    assert.match(await page.locator('#requirements').innerText(), /Not applicable.*N\/A/, 'PDF343/367 explicitly mark issuer N/A');
  }
  await page.goto(base + '/services/agriculturist-crop-special-projects');
  assert.match(await page.locator('#requirements').innerText(), /Where to secure: Not stated in the charter/);
  // PDF101/102/105 each has one client submission; later stages belong to the office.
  for (const [id, officeAction, times] of [
    ['agriculturist-agribusiness-advice', /potential buyers/, /15 minutes.*1 day/],
    ['agriculturist-agribusiness-collaboration', /implement/i, /1 minute.*5 minutes.*5 minutes.*dash/],
    ['agriculturist-crop-special-projects', /supervise/i, /1 minute.*4 hours.*dash/],
  ]) {
    await page.goto(`${base}/services/${id}`);
    assert.equal(await page.locator('#service-steps li').count(), 1, `${id}: no invented client duties`);
    assert.match(await page.locator('#service-steps').innerText(), officeAction);
    assert.match(await page.locator('#service-steps').innerText(), times);
  }
  await page.goto(base + '/services/civil-registrar-file-complaint');
  assert.equal(await page.locator('#service-steps li').count(), 1, 'PDF258: file once; division and registrar actions remain office actions');
  assert.doesNotMatch(await page.locator('main').innerText(), /09559716029/, 'PDF258 feedback-only contact is not a complaint contact');
  assert.match(await page.locator('main [data-page-header]').innerText(), /2026 office contact.*991-0807/, 'PDF762 general-office contact remains labeled');
  // These mechanisms describe submission followed by office processing, not more client duties.
  for (const id of ['budget-file-complaint', 'colegio-administrative-complaint', 'accountant-file-complaint', 'assessor-file-complaint', 'cdrrmo-file-complaint', 'cgso-file-complaint', 'chrmo-file-complaint', 'command-center-file-complaint', 'planning-file-complaint', 'cswdo-file-complaint', 'treasurer-file-complaint', 'veterinary-file-complaint']) {
    await page.goto(`${base}/services/${id}`);
    assert.equal(await page.locator('#service-steps li').count(), 1, `${id}: office processing belongs to the intake step`);
    assert.match(await page.locator('#service-steps').innerText(), /Office action:/);
  }
  await page.goto(base + '/services/buy-bidding-documents');
  // PDF634 names the reply channel; keep it when office processing moves under intake.
  await page.goto(base + '/services/planning-file-complaint');
  assert.match(await page.locator('#service-steps').innerText(), /by telephone or an appointment/);
  await page.goto(base + '/services/buy-bidding-documents');
  const biddingSteps = page.locator('#service-steps li');
  assert.match(await biddingSteps.nth(2).innerText(), /Printed fee cell: None/);
  assert.match(await biddingSteps.nth(3).innerText(), /already paid at step 3/);
  assert.match(await page.locator('main').innerText(), /does not describe a second payment/i, 'PDF528/529: receipt presentation references the same document-price payment');
  await page.goto(base + '/services/civil-registrar-send-feedback');
  assert.match(await page.locator('main').innerText(), /clipped in the visible PDF/);
  await page.goto(base + '/services/building-permit');
  assert.match(await page.locator('#requirements li').filter({ hasText: 'Regulatory clearances from concerned authorities' }).innerText(), /Where to secure: Concerned National Government Agencies or Office/, 'PDF268 states the issuer');
  await page.goto(base + '/services/veterinary-swine-artificial-insemination');
  const swineIssuers = await page.locator('#requirements').innerText();
  assert.match(swineIssuers, /732.*City Treasurer.*Barangay Treasurer/);
  assert.match(swineIssuers, /750.*Barangay Council.*City Treasurer/, 'The merged page preserves both source issuer variants');
  await page.goto(base + '/services/civil-registrar-correction-petition');
  const readable = await page.locator('#requirements').innerText();
  assert.match(readable, /At least 3 documents/);
  assert.match(readable, /Form 137/);

  // PDF703–705 has one common order row and four conditional payment rows.
  for (const [id, counter] of [
    ['treasurer-pay-real-property-tax', 'Real Property Tax Collection Windows 1–4'],
    ['treasurer-community-tax-certificate', 'Community Tax Collection Windows 3–4'],
    ['treasurer-pay-city-abattoir', 'Revenue Collection Clerk assigned at the City Abattoir'],
    ['treasurer-pay-market-rentals', 'Collectors at Market Satellite Offices'],
  ]) {
    await page.goto(`${base}/services/${id}`);
    const steps = page.locator('#service-steps li');
    assert.equal(await steps.count(), 3, id);
    assert.match(await steps.nth(0).innerText(), /Main Collection Windows 3–8/);
    assert.match(await steps.nth(0).innerText(), /Issue the Payment Order/);
    assert.ok((await steps.nth(1).innerText()).includes(counter));
    assert.match(await steps.nth(1).innerText(), /Acknowledge payment/);
    assert.doesNotMatch(await steps.nth(1).innerText(), /Issue.*order/i);
    assert.match(await steps.nth(2).innerText(), /feedback/i);
    assert.match(await page.locator('#processing-time').innerText(), /does not establish a total for one branch/);
    assert.match(await page.locator('main').innerText(), /does not explain how the two counter visits are arranged/);
  }
  for (const id of ['treasurer-pay-business-retirement', 'treasurer-pay-market-rentals', 'treasurer-pay-traffic-retrieve-license']) {
    await page.goto(`${base}/services/${id}`);
    assert.match(await page.locator('main [data-page-header]').innerText(), /PDF pages 703–705/);
  }
  for (const [id, issuer] of [
    ['treasurer-pay-real-property-tax', 'Verification section'],
    ['treasurer-pay-business-taxes', 'Business Tax and Fees Division'],
    ['treasurer-pay-city-abattoir', 'Business Tax and Fees Division'],
    ['treasurer-community-tax-certificate', 'Printed shared cell'],
  ]) {
    await page.goto(`${base}/services/${id}`);
    const requirements = await page.locator('#requirements').innerText();
    assert.ok(requirements.includes(issuer));
    assert.doesNotMatch(requirements, /Where to secure: (?:Owner|Client|City Abattoir)(?:\n|$)/);
  }

  const directoryReady = async (search) => {
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.waitForFunction(value => document.querySelector('#service-search')?.value === value, search);
  };
  for (const [query, targets] of [
    ['City Treasurer’s Office', ['treasurer-pay-real-property-tax']],
    ["City Treasurer's Office", ['treasurer-pay-real-property-tax']],
    ['Real Property Tax (RPT) Payment', ['treasurer-pay-real-property-tax']],
    ['Real Property Tax (RPT) Payment & Declaration', ['treasurer-pay-real-property-tax', 'assessor-new-tax-declaration']],
    ['Health Certificate & Sanitary Clearance', ['food-worker-health-certificate', 'nonfood-worker-health-certificate', 'sanitary-business-permit']],
    ['Pet Adoption', ['veterinary-pet-adoption']],
  ]) {
    await page.goto(`${base}/services?q=${encodeURIComponent(query)}`);
    await directoryReady(query);
    for (const id of targets) await page.locator(`main a[href^="/services/${id}"]`).waitFor();
  }
  for (const title of ['Health & Wellness', 'Public Safety & Security']) {
    await page.goto(`${base}/services?search=${encodeURIComponent(title)}`);
    await directoryReady(title);
    assert.ok(await page.locator('main a[href^="/services/"]').count() > 0, `Search retains category title: ${title}`);
  }
  // Literal headings can identify several distinct pages. Keep every supported branch discoverable.
  for (const [query, targets] of [
    ['Information Dissemination on Agri-Fishery Production', ['agriculturist-agri-fishery-information', 'agriculturist-information-drive-assistance']],
    ['Conduct of Educational Tours in the City Museum Exhibit', ['city-museum-group-tour', 'city-museum-individual-visit']],
    ['9. Payment of Taxes, Rentals and Other Fees', ['treasurer-pay-business-retirement', 'treasurer-pay-business-taxes', 'treasurer-pay-city-abattoir', 'treasurer-community-tax-certificate', 'treasurer-pay-market-rentals', 'treasurer-pay-slaughter-amusement', 'treasurer-pay-real-property-tax', 'treasurer-pay-traffic-retrieve-license']],
    ['OUT-OF-TOWN REPORTING OF BIRTH', ['civil-registrar-out-of-town-zamboanga-birth-registration', 'civil-registrar-out-of-town-birth-forwarding']],
    ['6. Facilitate Transport of Passengers in Vehicles/Buses Utilizing the Integrated Bus Terminal (IBT) in Divisoria', ['ibt-arrival-security', 'ibt-passenger-departure', 'ibt-parking']],
    ['How to send feedback', ['civil-registrar-send-feedback', 'colegio-send-feedback']],
    ['Death Certificate Processing', ['civil-registrar-certified-copies-non-availability', 'civil-registrar-death-registration', 'civil-registrar-delayed-death-registration', 'death-certificate-hospital', 'death-certificate-house']],
    ['Receiving of Incoming Communications for Local Chief Executive', ['mayor-assistance-correspondence']],
    ['2. SWINE ARTIFICIAL INSEMINATION SERVICES', ['veterinary-swine-artificial-insemination']],
    ['Conduct of Post-Meat Establishment Inspection (PMEI)', ['veterinary-post-meat-establishment-inspection']],
    ['Conduct of Post-Mortem Inspection', ['veterinary-post-mortem-inspection']],
    ['Issuance of Meat inspection Certificate', ['veterinary-meat-inspection-certificate']],
    ['Issuance of Veterinary Compliance Certificate', ['veterinary-compliance-certificate']],
    ['Claiming of Impounded Animal', ['veterinary-claim-impounded-animal']],
    ['Livelihood Assistance Program', ['veterinary-livelihood-assistance']],
    ['Issuance of Veterinary Meat Vendors/Meat Handlers/Meat Cutter Butcher/Dresser and Meat Delivery Van Operator ID', ['veterinary-meat-handler-id']],
    ['Issuance of Live Animal Transport Carrier or Animal Feed Delivery Van/Vehicle Operator Certificate', ['veterinary-animal-feed-vehicle-certificate']],
    ['Issuance of Veterinary Health Certificate for Slaughter', ['veterinary-health-certificate']],
    ['Issuance of Veterinary Health Certificate for Shipment/transport', ['veterinary-health-certificate']],
    ['Oplan Alis –Rabis Vaccination', ['veterinary-oplan-alis-rabis']],
  ]) {
    await page.goto(`${base}/services?search=${encodeURIComponent(query)}`);
    await directoryReady(query);
    const ids = await page.locator('main a[href^="/services/"]').evaluateAll(links => links.map(link => new URL(link.href).pathname.split('/').at(-1)).sort());
    assert.deepEqual(ids, targets.sort(), query);
  }
  for (const [event, query, target] of [
    ['Starting a Business', 'new business', 'new-business-permit'],
    ['Getting Married', 'marriage', 'cswdo-pre-marriage-orientation-counseling'],
    ['Having a Baby', 'birth', 'civil-registrar-birth-registration'],
    ['Need Financial Help', 'financial assistance', 'cswdo-aics'],
    ['Senior Citizen Services', 'senior citizen', 'cswdo-senior-citizen-id'],
    ['Person with Disability', 'PWD', 'cswdo-pwd-id'],
  ]) {
    await page.goto(base + '/services');
    await directoryReady('');
    await page.getByRole('link', { name: event, exact: true }).click();
    await directoryReady(query);
    await page.locator(`main a[href^="/services/${target}"]`).waitFor();
    if (event === 'Having a Baby' || event === 'Getting Married') assert.equal(await page.locator('main a[href*="exhumation"]').count(), 0);
    if (event === 'Starting a Business') assert.doesNotMatch((await page.locator('main a[href^="/services/"] h2').allTextContents()).join('\n'), /Retire a business|business retirement/i);
    if (event === 'Senior Citizen Services') {
      const ids = await page.locator('main a[href^="/services/"]').evaluateAll(links => links.map(link => new URL(link.href).pathname.split('/').at(-1)).sort());
      assert.deepEqual(ids, ['cswdo-pwd-senior-ordinance-complaints', 'cswdo-senior-citizen-id'], 'Older-adult shortcut excludes senior-high admissions');
    }
  }
  for (const [event, category, target] of [
    ['Building/Home Improvement', 'infrastructure-public-works', 'building-permit'],
    ['Public Safety & Assistance', 'public-safety', 'command-center-emergency-911'],
  ]) {
    await page.goto(base + '/services');
    await directoryReady('');
    await page.getByRole('link', { name: event, exact: true }).click();
    await page.waitForFunction(value => document.querySelector('#service-category')?.value === value, category);
    await page.locator(`main a[href^="/services/${target}"]`).waitFor();
    if (event === 'Building/Home Improvement') assert.doesNotMatch((await page.locator('main a[href^="/services/"] h2').allTextContents()).join('\n'), /photo shoot|VIP parking/i);
  }
  for (const control of ['Clear search', 'Clear filters', 'Browse all services']) {
    await page.goto(base + '/services?search=no-match-review-probe');
    await directoryReady('no-match-review-probe');
    await page.getByRole('button', { name: control, exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement?.id === 'service-search' && document.querySelector('#service-search')?.value === '');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'service-category', `${control}: filter controls stay in keyboard order`);
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`${base}/services?category=${'X'.repeat(150)}`);
  await page.waitForFunction(() => document.querySelector('#service-category')?.value === '__unknown');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Malformed category remains readable at320px');
  const evidence = process.env.TEST_EVIDENCE_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.addStyleTag({ content: 'astro-dev-toolbar { display:none !important; }' });
    await page.screenshot({ path: `${evidence}/service-unknown-category-320.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto(base + '/services/ocenr-file-complaint');
    await page.addStyleTag({ content: 'astro-dev-toolbar { display:none !important; }' });
    await page.locator('#service-steps').evaluate(node => node.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.screenshot({ path: `${evidence}/service-complaint-escalation-375.png` });
    await page.goto(base + '/services/veterinary-swine-artificial-insemination');
    await page.addStyleTag({ content: 'astro-dev-toolbar { display:none !important; }' });
    await page.screenshot({ path: `${evidence}/service-sparse-citation-375.png` });
    await page.goto(base + '/services/cgso-property-communication');
    await page.addStyleTag({ content: 'astro-dev-toolbar { display:none !important; }' });
    await page.locator('#requirements').evaluate(node => node.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.screenshot({ path: `${evidence}/service-issuer-na-375.png` });
  }
  await page.goto(base + '/services');
  await directoryReady('');
  const paths = await page.locator('main a[href^="/services/"]').evaluateAll(links => links.map(link => new URL(link.href).pathname));
  assert.equal(paths.length, new Set(paths).size, 'Each service has one unique directory target');
  for (const path of paths) {
    const response = await page.request.get(base + path);
    assert.equal(response.status(), 200, path);
    const html = await response.text();
    assert.equal((html.match(/<main\b/g) || []).length, 1, path);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, path);
  }
  const missing = await page.goto(base + '/services/this-service-does-not-exist');
  assert.equal(missing.status(), 404);
  await page.locator('main').getByRole('link', { name: 'Browse city services', exact: true }).waitFor({ timeout: 5000 });
  console.log(`PASS: ${paths.length} direct service routes; source-backed conditional fees/times and market identities; 911, safe return context and404`);
} finally {
  await browser.close();
}
