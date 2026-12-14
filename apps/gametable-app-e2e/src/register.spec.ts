import { expect, test } from '@playwright/test';

const uid = 'fixture-operator';
const email = 'operator@example.invalid';

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`registration preserves its draft and waits for Create at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const idToken = `${encode({ alg: 'none' })}.${encode({
      sub: uid,
      iat: now,
      exp: now + 3600,
      firebase: { sign_in_provider: 'password' },
    })}.fixture`;
    const signInRequests: unknown[] = [];
    await page.route('https://identitytoolkit.googleapis.com/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/accounts:signInWithPassword')) {
        signInRequests.push(route.request().postDataJSON());
        await route.fulfill({
          json: { localId: uid, email, idToken, refreshToken: 'fixture', expiresIn: '3600' },
        });
      } else if (path.endsWith('/accounts:lookup')) {
        await route.fulfill({ json: { users: [{ localId: uid, email }] } });
      } else {
        await route.abort();
      }
    });

    const venueRequests: unknown[] = [];
    await page.route('https://api.sneat.cloud/**', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/list_manageable')) {
        await route.fulfill({ json: { spaces: [] } });
      } else if (path.endsWith('/init_user_record')) {
        await route.fulfill({ json: {} });
      } else if (path.endsWith('/register_space')) {
        venueRequests.push(route.request().postDataJSON());
        await route.fulfill({ json: { spaceID: 'fixture-space', modules: ['gametable'] } });
      } else {
        await route.abort();
      }
    });

    await page.goto('/register/start');
    await expect(page.locator('sneat-sign-in')).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Venue name' }).fill('Test Venue');
    await page.getByRole('textbox', { name: 'Public web address' }).fill('test-venue');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page).toHaveURL(/\/register\/sign-in$/);
    await expect(page.getByRole('heading', { name: 'gametable.space/v/test-venue' })).toBeVisible();

    await page.reload();
    const signIn = page.locator('sneat-sign-in');
    await expect(signIn.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'gametable.space/v/test-venue' })).toBeVisible();
    await expect(signIn.getByRole('button', { name: 'Forgot password?' })).toHaveCount(0);
    await signIn.getByRole('button', { name: 'Create an account' }).click();
    await expect(signIn.getByLabel('Password')).toHaveAttribute('autocomplete', 'new-password');
    await signIn.getByRole('button', { name: 'Back to sign in' }).click();
    await signIn.getByLabel('Email address').fill(email);
    await signIn.getByLabel('Password').fill('fixture-password');
    await signIn.getByRole('button', { name: 'Sign in', exact: true }).click();

    const create = page.getByRole('button', { name: 'Create Test Venue' });
    await expect(create).toBeVisible();
    await expect(page.getByRole('heading', { name: 'gametable.space/v/test-venue' })).toBeVisible();
    expect(signInRequests).toEqual([expect.objectContaining({ email })]);
    expect(venueRequests).toHaveLength(0);

    await create.click();
    await expect(page).toHaveURL(/\/register\/plan$/);
    expect(venueRequests).toEqual([
      expect.objectContaining({
        extensionID: 'gametable',
        requestID: expect.any(String),
        title: 'Test Venue',
        slug: 'test-venue',
      }),
    ]);
  });
}
