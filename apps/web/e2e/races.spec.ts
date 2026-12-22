import { expect, test } from "@playwright/test";

// Relies on demo data from `pnpm db:seed`.

test("guest browses races, filters by distance and opens a race", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find your next race" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Demo Kyiv Half Marathon" })).toBeVisible();
  await expect(page.getByText("✓ In your season")).toHaveCount(0);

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
  // Until races are imported, every logged-in runner can add races (was admin-only).
  await expect(page.getByRole("link", { name: "Add race" })).toBeVisible();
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
  await expect(page.getByRole("button", { name: "Dark mode" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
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

test("guest is asked to log in to plan a race", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();
  await expect(page.getByText("to add this race to your season")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to season" })).toHaveCount(0);
});

test("runner adds a race to their season, updates it and removes it", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Season Runner");
  await page.getByLabel("Email").fill(`e2e-season-${Date.now()}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("link", { name: "My season" })).toBeVisible();

  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();
  const season = page.getByRole("region", { name: "My season" });
  await season.getByRole("radio", { name: "Marathon (42.2 km)" }).check();
  await season.getByLabel("Priority").selectOption("A");
  await season.getByLabel("Hours").fill("3");
  await season.getByLabel("Minutes").fill("30");
  await season.getByRole("button", { name: "Add to season" }).click();

  // The added distance stays in the list, marked. One distance per race: the other
  // distance is locked too, with a note on how to switch.
  const marathon = season.getByRole("radio", { name: /^Marathon \(42\.2 km\)/ });
  await expect(marathon).toBeDisabled();
  await expect(marathon).toBeChecked();
  await expect(season.getByText("A: goal race · Planned · target 3:30:00")).toBeVisible();
  await expect(season.getByText("✓ In your season")).toHaveCount(1);
  await expect(season.getByRole("radio", { name: "10K (10 km)" })).toBeDisabled();
  await expect(season.getByText("You're running Marathon in this race.")).toBeVisible();
  await expect(season.getByRole("button", { name: "Add to season" })).toHaveCount(0);

  // The races list marks the race and the planned distance; other races stay plain.
  await page.getByRole("link", { name: "← All races" }).click();
  const lviv = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: "Demo Lviv Marathon" }) });
  await expect(lviv.getByText("✓ In your season · Marathon")).toBeVisible();
  await expect(lviv.getByText("Marathon (42.2 km) · A, in your season")).toBeVisible();
  const kyiv = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: "Demo Kyiv Half Marathon" }) });
  await expect(kyiv.getByText("✓ In your season")).toHaveCount(0);
  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();

  // The race is next year or this one, depending on today: the link carries the year.
  await season.getByRole("link", { name: /Open my \d{4} season/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /My \d{4} season/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Demo Lviv Marathon" })).toBeVisible();

  const status = page.getByLabel("Status for Demo Lviv Marathon Marathon");
  // Wait for the save before reloading, or the reload could cancel the request.
  const saved = page.waitForResponse(
    (res) => res.url().includes("/api/me/season/") && res.request().method() === "PATCH",
  );
  await status.selectOption("registered");
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(page.getByLabel("Status for Demo Lviv Marathon Marathon")).toHaveValue("registered");

  // Change the target, then clear it; the status set above must survive both.
  const entry = page.getByRole("listitem").filter({ hasText: "Demo Lviv Marathon" });
  await page
    .getByRole("button", { name: "Edit target time for Demo Lviv Marathon Marathon" })
    .click();
  await expect(entry.getByLabel("Hours")).toHaveValue("3");
  await expect(entry.getByLabel("Minutes")).toHaveValue("30");
  await entry.getByLabel("Minutes").fill("20");
  await entry.getByRole("button", { name: "Save target" }).click();
  await expect(entry.getByText("target 3:20:00")).toBeVisible();

  await page
    .getByRole("button", { name: "Edit target time for Demo Lviv Marathon Marathon" })
    .click();
  await entry.getByLabel("Hours").fill("");
  await entry.getByLabel("Minutes").fill("");
  await entry.getByRole("button", { name: "Save target" }).click();
  await expect(
    page.getByRole("button", { name: "Edit target time for Demo Lviv Marathon Marathon" }),
  ).toHaveText("Set target");
  await expect(entry.getByText(/target \d/)).toHaveCount(0);
  await expect(page.getByLabel("Status for Demo Lviv Marathon Marathon")).toHaveValue("registered");

  await page
    .getByRole("button", { name: "Remove Demo Lviv Marathon Marathon from season" })
    .click();
  await expect(page.getByText(/No races planned for \d{4} yet/)).toBeVisible();

  // Adding another race starts from the season page: the race list for that year.
  const year = (await page.getByRole("heading", { level: 1 }).innerText()).match(/\d{4}/)![0];
  await page.getByRole("link", { name: "+ Add a race" }).click();
  await expect(page).toHaveURL(`/?from=${year}-01-01&to=${year}-12-31`);
  await expect(page.getByText(`Races in ${year}`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Demo Lviv Marathon" })).toBeVisible();

  // Searching keeps the year; "Show all dates" drops only the year, not the search.
  await page.getByLabel("Race or city").fill("Lviv");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(`/?q=Lviv&from=${year}-01-01&to=${year}-12-31`);
  await page.getByRole("link", { name: "Show all dates" }).click();
  await expect(page).toHaveURL("/?q=Lviv");
  await expect(page.getByRole("link", { name: "Demo Lviv Marathon" })).toBeVisible();
});

test("the next user on the same browser never sees the previous user's season", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("First Runner");
  await page.getByLabel("Email").fill(`e2e-first-${Date.now()}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();

  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();
  const season = page.getByRole("region", { name: "My season" });
  await season.getByRole("radio", { name: "Marathon (42.2 km)" }).check();
  await season.getByRole("button", { name: "Add to season" }).click();
  await expect(season.getByText("B: important · Planned")).toBeVisible();

  // Log out and sign up as someone else in the same tab: no reload, so the
  // query cache survives, as it would on a shared computer.
  await page.getByRole("button", { name: "Log out" }).click();

  // Hold the second user's season requests (the races list loads the season too):
  // whatever shows meanwhile can only come from the cache, and it must not be the
  // first user's entry.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/me/season**", async (route) => {
    await held;
    await route.continue();
  });

  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("Name").fill("Second Runner");
  await page.getByLabel("Email").fill(`e2e-second-${Date.now()}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Demo Lviv Marathon" })).toBeVisible();
  await expect(page.getByText("✓ In your season")).toHaveCount(0);

  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();
  await expect(page.getByText("Loading your season…")).toBeVisible();
  await expect(page.getByText("B: important · Planned")).toHaveCount(0);

  release();
  await expect(season.getByRole("radio", { name: "Marathon (42.2 km)" })).toBeEnabled();
  await expect(season.getByRole("radio", { name: "10K (10 km)" })).toBeEnabled();
  await expect(season.getByText("✓ In your season")).toHaveCount(0);
});

test("a race added in another tab gets marked after the 409", async ({ page, context }) => {
  await page.goto("/register");
  await page.getByLabel("Name").fill("Two Tabs Runner");
  await page.getByLabel("Email").fill(`e2e-tabs-${Date.now()}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByRole("link", { name: "Demo Lviv Marathon" }).click();
  const raceUrl = page.url();

  // Second tab, same session, opened before the first tab adds anything.
  const other = await context.newPage();
  await other.goto(raceUrl);
  const otherSeason = other.getByRole("region", { name: "My season" });
  await expect(otherSeason.getByRole("radio", { name: "Marathon (42.2 km)" })).toBeEnabled();

  const season = page.getByRole("region", { name: "My season" });
  await season.getByRole("radio", { name: "Marathon (42.2 km)" }).check();
  await season.getByRole("button", { name: "Add to season" }).click();
  await expect(season.getByText("✓ In your season")).toBeVisible();

  // The second tab still offers every distance. Another distance of the same race is a
  // 409 (one distance per race); then the list refreshes: Marathon marked, 10K locked.
  await otherSeason.getByRole("radio", { name: "10K (10 km)" }).check();
  await otherSeason.getByRole("button", { name: "Add to season" }).click();
  await expect(otherSeason.getByRole("radio", { name: "10K (10 km)" })).toBeDisabled();
  await expect(otherSeason.getByRole("radio", { name: /^Marathon \(42\.2 km\)/ })).toBeChecked();
  await expect(otherSeason.getByText("✓ In your season")).toBeVisible();
  await expect(otherSeason.getByText("You're running Marathon in this race.")).toBeVisible();
});

test("a runner adds a race, edits it, and can't remove a distance that is planned", async ({
  page,
}) => {
  const name = `E2E Edit ${Date.now()}`;
  await page.goto("/register");
  await page.getByLabel("Name").fill("Race Owner");
  await page.getByLabel("Email").fill(`e2e-owner-${Date.now()}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();

  // Any logged-in runner can add a race.
  await page.getByRole("link", { name: "Add race" }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("City").fill("Dnipro");
  await page.getByLabel("Date").fill("2031-05-01");
  await page.getByRole("button", { name: "+ Add distance" }).click();
  await page.getByLabel("Label").nth(1).fill("Half");
  await page.getByLabel("Km").nth(1).fill("21.1");
  await page.getByRole("button", { name: "Save race" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const raceUrl = page.url();

  // Plan the 10K, so it can't be removed any more.
  const season = page.getByRole("region", { name: "My season" });
  await season.getByRole("radio", { name: "10K (10 km)" }).check();
  await season.getByRole("button", { name: "Add to season" }).click();
  await expect(season.getByText("✓ In your season")).toBeVisible();

  await page.getByRole("link", { name: "Edit race" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Edit ${name}` })).toBeVisible();
  await page.getByLabel("Name").fill(`${name} changed`);
  await page.getByRole("button", { name: "Remove distance 10K" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "10K is in 1 runner's season, so it can't be removed. You can rename it or change its length.",
  );

  // Nothing was saved. Start over and change what may change.
  await page.reload();
  await expect(page.getByLabel("Name")).toHaveValue(name);
  await page.getByLabel("Name").fill(`${name} Night`);
  await page.getByLabel("Date").fill("2031-06-15");
  await page.getByLabel("Description").fill("Evening start");
  await page.getByLabel("Label").first().fill("10K road");
  await page.getByRole("button", { name: "Save changes" }).click();

  await expect(page.getByRole("heading", { level: 1, name: `${name} Night` })).toBeVisible();
  await expect(page).toHaveURL(raceUrl); // the slug stays
  await expect(page.getByText("15 Jun 2031")).toBeVisible();
  await expect(page.getByText("Evening start")).toBeVisible();
  // The season entry followed the renamed distance.
  await expect(season.getByRole("radio", { name: /^10K road \(10 km\)/ })).toBeChecked();
  await expect(season.getByText("✓ In your season")).toBeVisible();

  // Someone else sees the race but can't edit it.
  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("Name").fill("Other Runner");
  await page.getByLabel("Email").fill(`e2e-other-${Date.now()}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL("/");
  await page.goto(raceUrl);
  await expect(page.getByRole("heading", { level: 1, name: `${name} Night` })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit race" })).toHaveCount(0);
  await page.goto(`${raceUrl}/edit`);
  await expect(page.getByText("Only the person who added this race can edit it.")).toBeVisible();
});

test("season shows pace and splits for a target, and warns about marathons too close together", async ({
  page,
}) => {
  const stamp = Date.now();
  await page.goto("/register");
  await page.getByLabel("Name").fill("Pace Runner");
  await page.getByLabel("Email").fill(`e2e-pace-${stamp}@test.dev`);
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("link", { name: "My season" })).toBeVisible();

  // Two marathons two weeks apart, across New Year: each season page has only one of them.
  const plans = [
    { name: `Pace December ${stamp}`, startDate: "2034-12-24" },
    { name: `Pace January ${stamp}`, startDate: "2035-01-07" },
  ];
  const slugs: string[] = [];
  for (const plan of plans) {
    const res = await page.request.post("/api/races", {
      data: {
        ...plan,
        city: "Kyiv",
        distances: [
          { label: "10K", distanceM: 10000 },
          { label: "Marathon", distanceM: 42195 },
        ],
      },
    });
    expect(res.status()).toBe(201);
    slugs.push(((await res.json()) as { slug: string }).slug);
  }

  // The pace follows what is typed, and the chosen distance.
  await page.goto(`/races/${slugs[0]}`);
  await page.getByLabel("Priority").selectOption("A");
  await page.getByLabel("Hours").fill("3");
  await page.getByLabel("Minutes").fill("30");
  await expect(page.getByText("Pace: 21:00 /km")).toBeVisible(); // 10K is preselected
  await page.getByRole("radio", { name: "Marathon (42.2 km)" }).check();
  await expect(page.getByText("Pace: 4:59 /km")).toBeVisible();
  await page.getByRole("button", { name: "Add to season" }).click();
  await expect(page.getByText("✓ In your season")).toBeVisible();

  await page.goto("/season?year=2034");
  await expect(page.getByText("target 3:30:00 (4:59 /km)")).toBeVisible();
  await page.getByText("Splits").click();
  const splits = page.getByRole("table", { name: /^Splits for Pace December/ });
  await expect(splits.getByRole("row", { name: "5 km 24:53" })).toBeVisible();
  await expect(splits.getByRole("row", { name: "42.2 km 3:30:00" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check your plan" })).toHaveCount(0);

  await page.goto(`/races/${slugs[1]}`);
  await page.getByRole("radio", { name: "Marathon (42.2 km)" }).check();
  await page.getByRole("button", { name: "Add to season" }).click();
  await expect(page.getByText("✓ In your season")).toBeVisible();

  const warning = page.getByText(/are both marathons or longer, 14 days apart/);
  await page.goto("/season?year=2034");
  await expect(warning).toBeVisible();
  await page.goto("/season?year=2035");
  await expect(warning).toBeVisible();
  await expect(page.getByText(/are both A races/)).toHaveCount(0);

  // Raising the second one to A adds the other warning.
  await page.getByLabel(/^Priority for Pace January/).selectOption("A");
  await expect(page.getByText(/are both A races, 14 days apart/)).toBeVisible();
});
