import { expect, test } from "@playwright/test";

// Relies on demo data from `pnpm db:seed`.

test("guest browses races, filters by distance and opens a race", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find your next race" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Demo Kyiv Half Marathon" })).toBeVisible();

  await page.getByRole("combobox", { name: "Distance" }).selectOption({ label: "Marathon" });
  await page.getByRole("button", { name: "Search" }).click();

  await expect(page).toHaveURL(/minKm=42/);
  await expect(page.getByRole("link", { name: "Demo Lviv Marathon" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Demo Odesa Night Run" })).toHaveCount(0);

  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Demo Lviv Marathon" })).toBeVisible();
  await expect(page.getByText("42.2 km")).toBeVisible();
});

test("user signs up and sees their name in the header", async ({ page }) => {
  const email = `e2e-${Date.now()}@test.dev`;
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E Runner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("E2E Runner")).toBeVisible();
  // Regular users cannot add races
  await expect(page.getByRole("link", { name: "Add race" })).toHaveCount(0);
});

test("theme toggle switches to dark mode and remembers it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  const toggle = page.getByRole("button", { name: "Dark mode" });

  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Dark mode" })).toHaveAttribute("aria-pressed", "true");
});

test("server error shows a reference code the user can report", async ({ page }) => {
  // Simulate an API failure: a real 500 can't be triggered on demand.
  await page.route("**/api/races?*", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: { "x-request-id": "e2e-req-500" },
      body: JSON.stringify({ error: "Internal server error", requestId: "e2e-req-500" }),
    }),
  );
  await page.goto("/");

  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Could not load races");
  await expect(alert).toContainText("Error code: e2e-req-500");
});

test("admin adds a race", async ({ page }) => {
  const name = `E2E Race ${Date.now()}`;
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@medalhang.local");
  await page.getByLabel("Password").fill("admin12345");
  await page.getByRole("button", { name: "Log in" }).click();

  await page.getByRole("link", { name: "Add race" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("City").fill("Dnipro");
  await page.getByLabel("Date").fill("2031-05-01");
  await page.getByRole("button", { name: "Save race" }).click();

  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
});
