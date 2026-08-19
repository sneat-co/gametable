import { test, expect } from '@playwright/test';

// Scaffold-scope smoke test: assert the app boots, the root route redirects
// to the one real page, and the two themed UI libraries actually rendered
// (an Ionic card and a PrimeNG organization-chart node), with no console
// errors along the way.

test('venue competition page boots with Ionic chrome and a PrimeNG bracket', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto('/');

  await expect(page.locator('gametable-root')).toBeAttached();
  await page.waitForURL(/\/venue\/.+\/competition/, { timeout: 20_000 });

  // Ionic chrome rendered.
  await expect(page.locator('ion-header ion-title')).toContainText(
    'The Gathering',
  );
  await expect(page.locator('ion-card').first()).toBeAttached();

  // PrimeNG organization chart rendered the bracket, root node on top.
  await expect(page.locator('p-organizationchart')).toBeAttached();
  await expect(page.locator('.p-organizationchart-node').first()).toBeAttached();
  await expect(page.locator('.match-node').first()).toContainText('Final');

  expect(pageErrors, `uncaught page errors:\n${pageErrors.join('\n')}`).toEqual(
    [],
  );
  expect(
    consoleErrors,
    `console errors:\n${consoleErrors.join('\n')}`,
  ).toEqual([]);
});
