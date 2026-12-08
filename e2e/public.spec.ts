import { expect, test } from "@playwright/test";

/*
 * Public, unauthenticated flows and security boundaries. These run without a
 * Supabase project; the authenticated journeys are covered by the database
 * suite (npm run test:db) and the checklist in README.md.
 */

test.describe("landing experience", () => {
  test("hero copy, CTAs and scroll cue @mobile", async ({ page }) => {
    await page.goto("/?quality=fallback");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Make Christmas A Little More Magical");
    await expect(page.getByText("Bring your favorite people together.", { exact: false })).toBeVisible();
    await expect(page.getByRole("link", { name: /Create Your Secret Santa/i }).first()).toHaveAttribute("href", "/events/new");
    await expect(page.getByRole("link", { name: /Join an Exchange/i }).first()).toHaveAttribute("href", "/join");
    await expect(page.getByText(/scroll to discover the magic/i)).toBeVisible();
  });

  test("non-WebGL fallback shows the pre-rendered story", async ({ page }) => {
    await page.goto("/?quality=fallback");
    const story = page.getByTestId("fallback-story");
    await expect(story).toBeAttached();
    await expect(story.locator("img").first()).toHaveAttribute("src", /\/story\/frame-00\.jpg/);
  });

  test("how it works and footer", async ({ page }) => {
    await page.goto("/?quality=fallback");
    const how = page.locator("#how-it-works");
    for (const step of ["Create your group", "Draw names", "Share the joy"]) await expect(how.getByText(step, { exact: false }).first()).toBeAttached();
    const footer = page.locator("footer");
    await expect(footer).toContainText("The Best Gifts Aren't Always Wrapped.");
    await expect(footer).toContainText("They're the memories we create together.");
    await expect(footer.getByRole("link", { name: /start your secret santa/i })).toBeAttached();
  });

  test("ships security headers", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-powered-by"]).toBeUndefined();
  });
});

test.describe("authentication screens", () => {
  test("login offers email and guest-username sign-in", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
    await page.getByRole("tab", { name: /guest username/i }).click();
    await expect(page.getByLabel("Username")).toBeVisible();
  });

  test("protected pages send visitors to sign in", async ({ page }) => {
    for (const path of ["/dashboard", "/wishlist", "/events/new", "/account"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
  });
});

test.describe("admin control center is not reachable without authorization", () => {
  for (const path of ["/admin", "/admin/assignments", "/admin/accounts", "/admin/activity", "/admin/settings"]) {
    test(`${path} → admin sign-in, no data`, async ({ page }) => {
      const res = await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/login/);
      await expect(page.getByRole("heading", { name: "Control Center" })).toBeVisible();
      const html = (await res?.text()) ?? "";
      expect(html).not.toContain("Assigned recipient");
      expect(html).not.toContain("Activity logs");
    });
  }

  test("admin pages are marked noindex and uncacheable", async ({ request }) => {
    const res = await request.get("/admin/login");
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
    expect(res.headers()["cache-control"]).toContain("no-store");
  });

  test("the public site never links to /admin", async ({ page }) => {
    await page.goto("/?quality=fallback");
    expect(await page.locator('a[href^="/admin"]').count()).toBe(0);
  });
});

test.describe("joining and invitations", () => {
  test("join page validates links and codes", async ({ page }) => {
    await page.goto("/join");
    await page.getByLabel(/invite link or code/i).fill("not a code");
    await page.getByRole("button", { name: /continue/i }).click();
    await expect(page.getByText(/doesn't look like an invite link/i)).toBeVisible();

    const code = "f".repeat(64);
    await page.getByLabel(/invite link or code/i).fill(`https://example.com/join/${code}`);
    await page.getByRole("button", { name: /continue/i }).click();
    await expect(page).toHaveURL(new RegExp(`/join/${code}$`));
    await expect(page.getByRole("heading", { name: /isn't valid/i })).toBeVisible();
  });

  test("unknown invitation token shows a friendly message", async ({ page }) => {
    await page.goto(`/invite/${"0".repeat(64)}`);
    await expect(page.getByRole("heading", { name: /couldn't find that invitation/i })).toBeVisible();
  });
});

test.describe("hardening", () => {
  test("reminder job rejects unauthenticated calls", async ({ request }) => {
    const res = await request.get("/api/cron/reminders");
    expect(res.status()).toBe(401);
  });

  test("a stray GET to /signout does not sign anyone out", async ({ request }) => {
    const res = await request.get("/signout", { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toMatch(/\/$/);
  });
});
