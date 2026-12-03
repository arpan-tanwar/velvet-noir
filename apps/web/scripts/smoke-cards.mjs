/**
 * Browser smoke test: deals every card game in the offline Solo House and checks
 * that each 3D card comes to rest on its spot, with no page errors.
 *
 *   pnpm --filter @velvet-noir/web build && pnpm --filter @velvet-noir/web smoke
 *
 * Playwright is not a dependency of this repo: install it (`pnpm add -D playwright`
 * or globally) or point PLAYWRIGHT_PATH at a copy. Options: SMOKE_URL to test a
 * server that is already running, SMOKE_SHOTS=<dir> to keep screenshots.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.env.SMOKE_SHOTS;
const port = Number(process.env.SMOKE_PORT ?? 3518);
const base = process.env.SMOKE_URL ?? `http://127.0.0.1:${port}`;

function loadPlaywright() {
  for (const id of [process.env.PLAYWRIGHT_PATH, 'playwright', 'playwright-core']) {
    if (!id) continue;
    try {
      return require(id);
    } catch {
      // Try the next candidate.
    }
  }
  console.error('Playwright not found. Install it, or set PLAYWRIGHT_PATH.');
  process.exit(2);
}

const { chromium } = loadPlaywright();

let server;
if (!process.env.SMOKE_URL) {
  server = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)],
    { cwd: webDir, env: { ...process.env, NODE_ENV: 'production' }, stdio: 'ignore' }
  );
}

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(base)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No server at ${base}. Run the build first.`);
}

const press = async (page, name) =>
  page.locator('button:visible:not([disabled])', { hasText: name }).first().click();

/** Every card in the room is visible and within a millimetre of its spot. */
async function expectCardsAtRest(page, atLeast) {
  await page.waitForFunction(
    (min) => {
      const cards = window.__velvetCards?.() ?? [];
      return cards.length >= min && cards.every((c) => c.visible && c.off < 0.001);
    },
    atLeast,
    { timeout: 20000, polling: 250 }
  );
  return page.evaluate(() => window.__velvetCards().length);
}

async function seat(page, game) {
  await page.locator('.dock__games .gamepill', { hasText: game }).first().click();
  await press(page, /^Take seat/);
  await page.locator('.tablehud').waitFor();
}

const GAMES = [
  { name: "Hold'em", cards: 2, deal: async (p) => (await seat(p, /Hold/), await press(p, /^Deal$/)) },
  { name: 'Teen Patti', cards: 3, deal: async (p) => (await seat(p, /Teen/), await press(p, /^Deal$/)) },
  {
    name: 'Blackjack',
    cards: 4,
    deal: async (p) => {
      await seat(p, /Blackjack/);
      await press(p, /^Min$/);
      await press(p, /^Bet /);
      await press(p, /^Deal$/);
    },
  },
  {
    name: 'Baccarat',
    cards: 4,
    deal: async (p) => {
      await p.locator('.dock__games .gamepill', { hasText: /Baccarat/ }).click();
      await p.locator('.betspot', { hasText: /^Player/ }).click();
      await press(p, /^Deal$/);
    },
  },
];

const failures = [];
let browser;
try {
  await waitForServer();
  if (shots) mkdirSync(shots, { recursive: true });
  browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    for (const game of GAMES) {
      const label = `${game.name} ${viewport.width}x${viewport.height}`;
      const phone = viewport.width < 500;
      const context = await browser.newContext({ viewport, hasTouch: phone, isMobile: phone });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        await page.goto(`${base}/?smoke`, { waitUntil: 'domcontentloaded' });
        await page.locator('.gate__age input').check();
        await page.getByRole('button', { name: /Solo House/i }).click();
        await page.locator('.dock__games .gamepill').first().waitFor({ timeout: 30000 });
        await game.deal(page);
        const count = await expectCardsAtRest(page, game.cards);
        if (shots) {
          await page.waitForTimeout(1500);
          await page.screenshot({ path: path.join(shots, `${label.replace(/[^\w]+/g, '-')}.png`) });
        }
        if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
        console.log(`ok   ${label}: ${count} cards at rest`);
      } catch (error) {
        failures.push(label);
        console.log(`FAIL ${label}: ${String(error.message).split('\n')[0]} ${errors.join('; ')}`);
      }
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server?.kill();
}
process.exit(failures.length ? 1 : 0);
