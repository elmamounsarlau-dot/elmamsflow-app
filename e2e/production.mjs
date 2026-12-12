// Production (sourcing) orders in the real UI (LOCAL stack only): the team creates an order for a client, posts
// updates and moves it through the stages, links the stock inbound; the client follows it read-only; another
// client and the warehouse team see none of the team tools.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { cookiesFor } from './session.mjs';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) throw new Error('local only');
const sql = (q) => execFileSync('psql', ['-X', '-At', '-d', process.env.LOCAL_DB ?? 'elm_local', '-c', q], { encoding: 'utf8' }).trim();

const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) });
const as = async (email) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  await ctx.addCookies(await cookiesFor(email, BASE));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  page.on('dialog', (d) => d.accept());
  return page;
};
const go = async (page, path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };
const flash = async (page, re) => {
  await page.locator('.ep-note').filter({ hasText: re }).first().waitFor({ timeout: 15000 }).catch(async () => {
    const err = await page.locator('.ep-note--err').allInnerTexts();
    throw new Error(`expected “${re}”, got: ${err.join(' | ') || 'nothing'} at ${page.url()}`);
  });
};
const step = (s) => console.log(`✓ ${s}`);
const ATLAS = '11111111-1111-1111-1111-111111111111';

// 1. The team creates a production order for Atlas
const owner = await as('owner@local.test');
await go(owner, '/production/new');
await owner.selectOption('select[name="org_id"]', ATLAS);
await owner.fill('input[name="title"]', 'Bamboo serving tray');
await owner.fill('input[name="quantity"]', '800');
await owner.click('button:has-text("Create production order")');
await flash(owner, /created/);
const id = owner.url().split('/production/')[1].split('?')[0];
assert.equal(sql(`select stage || ' ' || quantity from public.production_orders where id = '${id}'`), 'spec 800');
assert.equal(Number(sql(`select count(*) from public.production_updates where production_id = '${id}'`)), 1, 'a welcome update is posted');
step('the team creates a production order; a first update is posted for the client');

// 2. Post an update that moves it to samples, with a video link
await owner.selectOption('select[name="stage"]', 'samples');
await owner.fill('textarea[name="body"]', 'Samples ready in two finishes.');
await owner.fill('input[name="link"]', 'https://drive.example.com/tray');
await owner.click('button:has-text("Post update")');
await flash(owner, /now at “Samples”/);
assert.equal(sql(`select stage from public.production_orders where id = '${id}'`), 'samples');
step('posting an update with another stage moves the order on');

// 3. A link that isn't https is refused, and an empty update is refused
await owner.fill('textarea[name="body"]', 'x');
await owner.fill('input[name="link"]', 'http://not-secure.example.com');
await owner.evaluate(() => document.querySelector('input[name="link"]').setAttribute('type', 'text'));
await owner.click('button:has-text("Post update")');
await flash(owner, /must start with https/);
await owner.fill('textarea[name="body"]', '');
await owner.fill('input[name="link"]', '');
await owner.click('button:has-text("Post update")');
await flash(owner, /Write an update/);
step('unsafe links and empty updates are refused');

// 4. Link the client's stock inbound and set the expected date
const inbound = sql(`select id from public.inbounds where org_id = '${ATLAS}' order by created_at desc limit 1`);
await owner.selectOption('select[name="inbound_id"]', inbound);
await owner.fill('input[name="ready_by"]', '2027-02-15');
await owner.click('button:has-text("Save details")');
await flash(owner, /Details saved/);
assert.equal(sql(`select inbound_id || ' ' || ready_by from public.production_orders where id = '${id}'`), `${inbound} 2027-02-15`);
step('the team links the stock inbound and sets the expected date');

// 5. The client follows it, read only
const client = await as('admin@atlas.local.test');
await go(client, '/production');
assert.ok(await client.locator('nav a[href="/production"]').count(), 'Production shows in the client menu');
assert.ok(await client.getByText('Bamboo serving tray').count(), 'the client sees its order');
await go(client, `/production/${id}`);
assert.ok(await client.getByText('Samples ready in two finishes.').count(), 'the client sees the update');
assert.equal(await client.locator('form textarea[name="body"]').count(), 0, 'no update form for the client');
assert.equal(await client.locator('button:has-text("Save details")').count(), 0, 'no edit form for the client');
assert.equal(await client.locator('button:has-text("Remove")').count(), 0, 'the client cannot remove updates');
step('the client follows the order read only');

// 6. Another client and the warehouse never get the tools; the other client doesn't see it at all
const other = await as('admin@nova.local.test');
await go(other, `/production/${id}`);
assert.equal(await other.getByText('Bamboo serving tray').count(), 0, 'another client never sees it');
await go(other, '/');
assert.equal(await other.locator('nav a[href="/production"]').count(), 0, 'no Production menu without production orders');
const wh = await as('warehouse@local.test');
await go(wh, `/production/${id}`);
assert.equal(await wh.locator('button:has-text("Post update")').count(), 0, 'the warehouse cannot post updates');
step('other clients see nothing; the warehouse has no production tools');

// 7. The team removes an update posted by mistake
await go(owner, `/production/${id}`);
const before = Number(sql(`select count(*) from public.production_updates where production_id = '${id}'`));
await owner.locator('.ep-feed-item').first().locator('button:has-text("Remove")').click();
await flash(owner, /Update removed/);
assert.equal(Number(sql(`select count(*) from public.production_updates where production_id = '${id}'`)), before - 1);
step('the team removes an update');

await browser.close();
console.log('production: all checks passed');
