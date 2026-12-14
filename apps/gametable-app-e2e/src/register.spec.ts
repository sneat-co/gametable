import { expect, test } from "@playwright/test";

const uid = "fixture-operator";
const email = "operator@example.invalid";

for (const viewport of [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`registration preserves its draft and waits for Create at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const idToken = `${encode({ alg: "none" })}.${encode({
      sub: uid,
      iat: now,
      exp: now + 3600,
      firebase: { sign_in_provider: "password" },
    })}.fixture`;
    const signInRequests: unknown[] = [];
    const failingAttempt = Promise.withResolvers<void>();
    const failAttempt = Promise.withResolvers<void>();
    const successfulAttempt = Promise.withResolvers<void>();
    const finishAttempt = Promise.withResolvers<void>();
    await page.route(
      "https://identitytoolkit.googleapis.com/**",
      async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/accounts:signInWithPassword")) {
          signInRequests.push(route.request().postDataJSON());
          if (signInRequests.length === 1) {
            failingAttempt.resolve();
            await failAttempt.promise;
            await route.fulfill({
              status: 400,
              json: { error: { message: "INVALID_LOGIN_CREDENTIALS" } },
            });
          } else {
            successfulAttempt.resolve();
            await finishAttempt.promise;
            await route.fulfill({
              json: {
                localId: uid,
                email,
                idToken,
                refreshToken: "fixture",
                expiresIn: "3600",
              },
            });
          }
        } else if (path.endsWith("/accounts:lookup")) {
          await route.fulfill({ json: { users: [{ localId: uid, email }] } });
        } else {
          await route.abort();
        }
      },
    );

    const venueRequests: unknown[] = [];
    await page.route("https://api.sneat.cloud/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/list_manageable")) {
        await route.fulfill({ json: { spaces: [] } });
      } else if (path.endsWith("/init_user_record")) {
        await route.fulfill({ json: {} });
      } else if (path.endsWith("/register_space")) {
        venueRequests.push(route.request().postDataJSON());
        await route.fulfill({
          json: { spaceID: "fixture-space", modules: ["gametable"] },
        });
      } else {
        await route.abort();
      }
    });

    await page.goto("/register/start");
    await expect(page.locator("sneat-sign-in")).toHaveCount(0);
    await page.getByRole("textbox", { name: "Venue name" }).fill("Test Venue");
    await page
      .getByRole("textbox", { name: "Public web address" })
      .fill("test-venue");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page).toHaveURL(/\/register\/sign-in$/);
    await expect(
      page.getByRole("heading", { name: "gametable.space/v/test-venue" }),
    ).toBeVisible();

    await page.reload();
    const signIn = page.locator("sneat-sign-in");
    await expect(
      signIn.getByRole("button", { name: "Sign in with Google" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "gametable.space/v/test-venue" }),
    ).toBeVisible();
    await expect(
      signIn.getByRole("button", { name: "Forgot password?" }),
    ).toHaveCount(0);
    await signIn.getByRole("button", { name: "Create an account" }).click();
    await expect(signIn.getByLabel("Password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    await signIn.getByRole("button", { name: "Back to sign in" }).click();
    const edit = page.getByRole("button", { name: "Edit details" });
    // The prior entry is on this Angular document, so browser Back exercises
    // the route guard rather than doing a full document navigation.
    await edit.click();
    await expect(page.getByRole("textbox", { name: "Venue name" })).toHaveValue(
      "Test Venue",
    );
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await signIn.getByLabel("Email address").fill(email);
    await signIn.getByLabel("Password").fill("fixture-password");
    const submit = signIn.getByRole("button", { name: "Sign in", exact: true });
    try {
      await submit.click();
      await failingAttempt.promise;
      await expect(edit).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Back to site" }),
      ).toBeDisabled();
      await page.evaluate(
        () =>
          new Promise<void>((complete) => {
            window.addEventListener("popstate", () => complete(), {
              once: true,
            });
            window.history.back();
          }),
      );
      await expect(page).toHaveURL(/\/register\/sign-in$/);
      await expect(submit).toHaveAttribute("aria-disabled", "true");
    } finally {
      failAttempt.resolve();
    }

    await expect(
      signIn.getByText("Check your email and password and try again."),
    ).toBeVisible();
    await expect(edit).toBeEnabled();

    // The canceled Back must preserve the older Start entry. Native Back
    // after rejection returns to that entry with the whole draft intact.
    await page.goBack();
    await expect(page).toHaveURL(/\/register\/start$/);
    await expect(page.getByRole("textbox", { name: "Venue name" })).toHaveValue(
      "Test Venue",
    );
    await expect(
      page.getByRole("textbox", { name: "Public web address" }),
    ).toHaveValue("test-venue");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await signIn.getByLabel("Email address").fill(email);
    await signIn.getByLabel("Password").fill("fixture-password");
    try {
      await submit.click();
      await successfulAttempt.promise;
      await expect(edit).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Create Test Venue" }),
      ).toHaveCount(0);
    } finally {
      finishAttempt.resolve();
    }

    const create = page.getByRole("button", { name: "Create Test Venue" });
    await expect(create).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "gametable.space/v/test-venue" }),
    ).toBeVisible();
    expect(signInRequests).toEqual([
      expect.objectContaining({ email }),
      expect.objectContaining({ email }),
    ]);
    expect(venueRequests).toHaveLength(0);

    await create.click();
    await expect(page).toHaveURL(/\/register\/plan$/);
    expect(venueRequests).toEqual([
      expect.objectContaining({
        extensionID: "gametable",
        requestID: expect.any(String),
        title: "Test Venue",
        slug: "test-venue",
      }),
    ]);
  });
}
