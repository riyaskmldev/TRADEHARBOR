/* Browser flow executed by playwright-cli against a disposable Docker deployment. */
/* global __BASE__, __EMAIL__, __PASSWORD__ */
export default async function audit(page) {
  const base = __BASE__;
  const email = __EMAIL__;
  const password = __PASSWORD__;
  const errors = [];
  const screens = [];
  const modals = [];
  const flows = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const check = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const field = (name) => page.getByRole("textbox", { name, exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const goto = async (route) => {
    const response = await page.goto(base + route);
    check(response.status() === 200, `HTTP ${response.status()} at ${route}`);
    await page.locator("main").waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const choose = async (name, text) => {
    await page.getByRole("combobox", { name, exact: true }).click();
    await page.getByRole("option").filter({ hasText: text }).first().click();
  };
  const save = async (label) => {
    await button(label).click();
    await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 20000 });
  };
  const newDocument = async (route) => {
    await goto(`/${route}?new=1`);
    await page.getByRole("dialog").waitFor();
  };
  await field("Email address").fill(email);
  await field("Password").fill(password);
  await button("Sign in").click();
  await page.locator("main").waitFor();
  await page.setViewportSize({ width: 1440, height: 1000 });
  const suffix = Date.now().toString();
  const clientName = `UI audit client ${suffix}`;
  const vendorName = `UI audit vendor ${suffix}`;
  for (const [route, name, code] of [
    ["clients", clientName, "C"],
    ["vendors", vendorName, "V"],
  ]) {
    await newDocument(route);
    await field("Organization name").fill(name);
    await field("Reference code").fill(`UI-${code}-${suffix}`);
    check(
      (
        await page
          .getByRole("combobox", { name: "Default currency", exact: true })
          .textContent()
      ).includes("SAR"),
      "New party must default to SAR",
    );
    await page
      .getByRole("combobox", { name: "Default currency", exact: true })
      .click();
    for (const code of ["SAR", "AED", "BHD", "KWD", "OMR", "QAR", "INR", "USD"])
      check(
        (await page
          .getByRole("option", { name: code, exact: true })
          .count()) === 1,
        `Missing currency ${code}`,
      );
    await page.getByRole("option", { name: "SAR", exact: true }).click();
    await save(route === "clients" ? "Save client" : "Save vendor");
    await page.getByText(name, { exact: true }).first().waitFor();
    flows.push(`${route}: create and SAR/GCC catalog`);
  }
  await newDocument("rfqs");
  await choose("Client", clientName);
  await field("Description").fill("Audit pump assembly");
  await field("Quantity").fill("2.500000");
  await save("Create enquiry");
  await page.getByRole("table").getByRole("link").first().click();
  await page.getByText("Audit pump assembly", { exact: true }).waitFor();
  await button("Update status").click();
  await page.getByText("open", { exact: true }).waitFor();
  flows.push("RFQ creation, persistence and status");
  for (const route of ["quotes", "orders", "invoices", "payments"]) {
    await newDocument(route);
    await choose("Organization", clientName);
    await field("Document amount").fill(route === "payments" ? "200" : "1000");
    await field("External document number")
      .count()
      .then(async (n) => {
        if (n)
          await field("External document number").fill(`UI-${route}-${suffix}`);
      });
    if (route === "quotes") await choose("Originating RFQ", "RFQ");
    if (route === "orders") await choose("Related quotation", "QUO");
    if (route === "invoices") {
      await field("Due date").fill("2027-01-15");
      await choose("Purchase order", "PO");
    }
    if (route === "payments") {
      await choose("Allocate full payment to invoice", "INV");
      await field("Receipt number").fill(`UI-RCPT-${suffix}`);
    }
    await save(
      route === "invoices"
        ? "Post invoice"
        : route === "payments"
          ? "Post payment"
          : "Save document",
    );
    await page.getByRole("table").getByRole("link").first().click();
    await page.getByRole("heading", { level: 4 }).waitFor();
    if (route === "quotes") {
      await button("Update status").click();
      await page.getByText("issued", { exact: true }).waitFor();
      await button("Update status").click();
      await page.getByText("accepted", { exact: true }).waitFor();
    }
    flows.push(
      `${route}: creation and detail${route === "quotes" ? ", issued/accepted lifecycle" : ""}`,
    );
  }
  await goto("/reports");
  await page.getByText("800", { exact: true }).waitFor();
  flows.push(
    "Posted allocation: 1000 invoice minus 200 receipt = 800 receivable",
  );
  const downloadPromise = page.waitForEvent("download");
  await button("Export report").click();
  const download = await downloadPromise;
  check(download.suggestedFilename().endsWith(".csv"), "CSV export missing");
  flows.push("CSV export");
  await goto("/payments");
  await button("Reverse").first().click();
  await field("Reason for reversal").fill("UI audit reversal verification");
  await save("Confirm reversal");
  await goto("/reports");
  await page.getByText("1,000", { exact: true }).waitFor();
  flows.push("Reversal restores receivable to 1000");
  // Report and modal alignment across five real viewport sizes.
  for (const [width, height] of [
    [1440, 1000],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height });
    for (const route of [
      "",
      "clients",
      "vendors",
      "rfqs",
      "quotes",
      "orders",
      "invoices",
      "payments",
      "reports",
      "insights",
    ]) {
      await goto("/" + route);
      const layout = await page.evaluate(() => ({
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        font: getComputedStyle(document.body).fontFamily,
        loaded: document.fonts.check("400 14px Inter"),
      }));
      check(
        layout.scrollWidth <= width + 1,
        `Horizontal overflow ${route} at ${width}: ${layout.scrollWidth}`,
      );
      check(
        layout.font.includes("Inter") && layout.loaded,
        `Inter not loaded on ${route}`,
      );
      const logout = await button("Log out").boundingBox();
      check(
        logout && logout.x + logout.width <= width && logout.x > width - 100,
        `Header logout misplaced: ${route} at ${width}`,
      );
      if (width === 1440 || width === 390)
        await page.screenshot({
          path: `output/playwright/audit/${route || "overview"}-${width}.png`,
          fullPage: true,
        });
      screens.push({ route: route || "overview", width, height, ok: true });
    }
    for (const route of [
      "clients",
      "vendors",
      "rfqs",
      "quotes",
      "orders",
      "invoices",
      "payments",
    ]) {
      await newDocument(route);
      const rect = await page.getByRole("dialog").boundingBox();
      check(
        rect &&
          Math.abs(rect.x + rect.width / 2 - width / 2) <= 2 &&
          Math.abs(rect.y + rect.height / 2 - height / 2) <= 2,
        `Modal not centered: ${route} at ${width}: ${JSON.stringify(rect)}`,
      );
      check(
        rect.x >= 15 &&
          rect.y >= 15 &&
          rect.x + rect.width <= width - 15 &&
          rect.y + rect.height <= height - 15,
        `Modal outside viewport: ${route} at ${width}`,
      );
      const action = await page
        .getByRole("dialog")
        .getByRole("button")
        .last()
        .boundingBox();
      check(
        action && action.y >= 0 && action.y + action.height <= height - 15,
        `Modal footer clipped: ${route} ${width}`,
      );
      if (width === 1440 || width === 390)
        await page.screenshot({
          path: `output/playwright/audit/${route}-form-${width}.png`,
        });
      modals.push({ route, width, height, centered: true });
      await button("Cancel").click();
    }
  }
  await button("Log out").click();
  await page
    .getByRole("heading", { name: "Sign in to your workspace" })
    .waitFor();
  await page.goto(base + "/reports");
  check(page.url().endsWith("/login"), "Protected report visible after logout");
  flows.push("Header logout and protected-route redirect");
  check(errors.length === 0, `Browser exceptions: ${errors.join("; ")}`);
  return {
    ok: true,
    flows,
    screenChecks: screens.length,
    modalChecks: modals.length,
    screens,
    modals,
    browserErrors: errors,
  };
}
