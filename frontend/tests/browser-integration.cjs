const assert = require("node:assert/strict");
const fs = require("node:fs/promises");

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
  const origin = process.env.FRONTEND_URL || "http://127.0.0.1:5188";
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${origin}/chat?api_url=https://invalid.example`);
    await page.getByRole("heading", { name: "Research Gap Analyzer", exact: true }).waitFor();
    await page.getByRole("button", { name: "Search Research Papers", exact: true }).click();
    await page.getByText("Fetched Papers (5)", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Deselect Retrieval evaluation study 1", exact: true }).click();
    await page.getByRole("button", { name: "Upload PDFs", exact: true }).click();
    const pdf = await fetch("http://127.0.0.1:8999/__test__/pdf").then(response => response.arrayBuffer());
    await page.getByLabel("Upload Custom Research Papers (PDF)").setInputFiles({
      name: "integration.PDF", mimeType: "application/pdf", buffer: Buffer.from(pdf),
    });
    await page.getByRole("button", { name: "Academic Search", exact: true }).click();
    const searchedAgain = page.waitForResponse(response => response.url().endsWith("/api/papers/search") && response.request().method() === "POST");
    await page.getByRole("button", { name: "Search Research Papers", exact: true }).click();
    assert.equal((await searchedAgain).status(), 200);
    await page.getByRole("button", { name: "Search Research Papers", exact: true }).waitFor();
    const run = page.getByRole("button", { name: "Run Multi-Paper Gap Analysis", exact: true });
    await run.click();
    await page.getByText("The evaluated retrieval method measured accuracy of 91%", { exact: false }).first().waitFor({ timeout: 60000 });
    assert.ok(await page.getByText("91%", { exact: false }).count());
    const reportText = await page.locator("#report").innerText();
    for (const number of [1, 2, 3, 4]) {
      assert.ok(reportText.includes(`Retrieval evaluation study ${number}`), `Selected paper ${number} missing from report`);
    }
    assert.ok(reportText.includes("integration.PDF"), "Selected upload missing from report");
    const citation = page.locator("#report").getByRole("button", { name: /^Source \d+/ }).first();
    await citation.focus();
    await citation.press("Enter");
    const inspector = page.getByRole("complementary", { name: "Source inspector" });
    await inspector.getByRole("link", { name: "Open source" }).waitFor();
    await inspector.getByRole("button", { name: "Back to citation" }).click();
    assert.equal(await citation.evaluate(element => element === document.activeElement), true);
    assert.equal(await page.getByRole("button", { name: "Save Model", exact: true }).isDisabled(), true);
    const topicInput = page.getByLabel("Research topic", { exact: true });
    const originalTopic = await topicInput.inputValue();
    await topicInput.fill("A different topic for the next search");
    assert.ok((await page.locator("#report").innerText()).includes(originalTopic), "Editing a search must not rename the existing report");
    await topicInput.fill(originalTopic);
    const modelTrigger = page.getByRole("button", { name: "Choose analysis model", exact: true });
    const selectedModel = await modelTrigger.innerText();
    await modelTrigger.click();
    await page.getByLabel("Filter model providers").selectOption("groq");
    await page.keyboard.press("Escape");
    assert.equal(await modelTrigger.innerText(), selectedModel, "Provider filtering must not select a different model");
    assert.equal(await modelTrigger.evaluate(element => element === document.activeElement), true);
    const originalClass = await page.locator("html").getAttribute("class");
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    for (const format of ["Markdown", "text", "PDF"]) {
      const downloading = page.waitForEvent("download", { timeout: 60000 });
      await page.getByRole("button", { name: `Download ${format} report`, exact: true }).click();
      const download = await downloading;
      assert.equal(await download.failure(), null);
      const bytes = await fs.readFile(await download.path());
      if (format === "PDF") {
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        assert.ok(bytes.length > 1000);
      } else {
        const content = bytes.toString("utf8");
        assert.ok(content.includes("Literature Summary") && content.includes("Novel Paper Suggestions"));
        assert.ok(content.includes("91%"));
        if (format === "text") assert.ok(!content.includes("##") && !content.includes("**"));
      }
    }
    await page.evaluate(value => { document.documentElement.className = value || ""; }, originalClass);
    const input = page.getByPlaceholder(/Ask a follow-up|Ask about|Ask a question/i);
    const failFollowup = route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Temporary follow-up failure" }) });
    await page.route("**/api/chat/followup", failFollowup);
    await input.fill("Keep this question if sending fails");
    await input.press("Enter");
    await page.getByText("Temporary follow-up failure", { exact: true }).waitFor();
    assert.equal(await input.inputValue(), "Keep this question if sending fails");
    await page.unroute("**/api/chat/followup", failFollowup);
    await input.fill("What accuracy did they measure?");
    const followupResponse = page.waitForResponse(response => response.url().endsWith("/api/chat/followup") && response.request().method() === "POST");
    await input.press("Enter");
    assert.equal((await followupResponse).status(), 200);
    await page.getByText("The evaluated retrieval method measured accuracy of 91%", { exact: false }).last().waitFor();
    const firstReportIndex = (await followupResponse).request().postDataJSON().source_index_id;
    const reportFailure = route => route.fulfill({
      status: 503, contentType: "application/json",
      body: JSON.stringify({ detail: "Temporary report failure" }),
    });
    await page.route("**/api/analyze/stream", reportFailure);
    await run.click();
    await page.getByText("Temporary report failure", { exact: true }).first().waitFor();
    await page.unroute("**/api/analyze/stream", reportFailure);
    assert.ok((await page.locator("#report").innerText()).includes(originalTopic));
    await input.fill("What accuracy did they measure?");
    const retained = page.waitForResponse(response => response.url().endsWith("/api/chat/followup") && response.request().method() === "POST");
    await input.press("Enter");
    assert.equal((await retained).status(), 200);
    assert.equal((await retained).request().postDataJSON().source_index_id, firstReportIndex);
    await page.getByRole("button", { name: "Clear Chat", exact: true }).waitFor();
    let releaseClear;
    let clearStarted;
    const clearGate = new Promise(resolve => { releaseClear = resolve; });
    const clearing = new Promise(resolve => { clearStarted = resolve; });
    await page.route("**/api/chat/followup?*", async route => {
      if (route.request().method() !== "DELETE") return route.continue();
      const response = await route.fetch();
      clearStarted();
      await clearGate;
      await route.fulfill({ response });
    });
    const cleared = page.waitForResponse(response => new URL(response.url()).pathname === "/api/chat/followup" && response.request().method() === "DELETE");
    await page.getByRole("button", { name: "Clear Chat", exact: true }).click();
    await clearing;
    assert.equal(await input.isDisabled(), true, "Follow-up must wait for history clearing");
    releaseClear();
    assert.equal((await cleared).status(), 200);
    const sessionId = (await cleared).request().headers()["x-chat-session-id"];
    const otherTab = await context.newPage();
    await otherTab.goto(`${origin}/chat`);
    const otherSearch = otherTab.waitForResponse(response => response.url().endsWith("/api/papers/search"));
    await otherTab.getByRole("button", { name: "Search Research Papers", exact: true }).click();
    const otherId = (await otherSearch).request().headers()["x-chat-session-id"];
    assert.notEqual(otherId, sessionId);

    const deleted = page.waitForResponse(response => response.url().endsWith("/api/research/session"));
    await page.getByRole("button", { name: "Clear Session", exact: true }).click();
    assert.equal((await deleted).status(), 200);
    assert.equal((await deleted).request().headers()["x-chat-session-id"], sessionId);
    await page.getByText("Research session deleted.", { exact: true }).waitFor();
    await otherTab.close();

    const racePage = await browser.newPage();
    await racePage.route("**/models", route => route.fulfill({ json: {
      default_model: "fixture-groq",
      models: [
        { id: "fixture-gemini", name: "Unavailable Gemini", provider: "gemini", is_available: false, access_tier: "free" },
        { id: "fixture-groq", name: "Configured Groq", provider: "groq", is_available: true, access_tier: "free" },
      ],
    } }));
    let releaseSearch;
    let searchStarted;
    const searchGate = new Promise(resolve => { releaseSearch = resolve; });
    const searching = new Promise(resolve => { searchStarted = resolve; });
    await racePage.route("**/api/papers/search", async route => {
      const response = await route.fetch();
      searchStarted();
      await searchGate;
      await route.fulfill({ response });
    });
    await racePage.goto(`${origin}/chat`);
    await racePage.getByRole("button", { name: "Choose analysis model", exact: true }).getByText("Configured Groq").waitFor();
    assert.equal(await racePage.getByRole("button", { name: "Save Model", exact: true }).isDisabled(), true);
    await racePage.getByRole("button", { name: "Search Research Papers", exact: true }).click();
    await searching;
    await racePage.getByRole("button", { name: "Upload PDFs", exact: true }).click();
    await racePage.getByLabel("Upload Custom Research Papers (PDF)").setInputFiles({
      name: "late-search.PDF", mimeType: "application/pdf", buffer: Buffer.from(pdf),
    });
    releaseSearch();
    await racePage.getByRole("button", { name: "Academic Search", exact: true }).click();
    await racePage.getByText("Fetched Papers (5)", { exact: true }).waitFor();
    assert.equal(await racePage.getByRole("button", { name: /^Deselect Retrieval evaluation/ }).count(), 4);
    await racePage.route("**/api/analyze/stream", route => route.fulfill({
      status: 503, json: { detail: "Fixture stopped after checking the selected provider." },
    }));
    const configured = racePage.waitForRequest(request => request.url().endsWith("/api/analyze/stream"));
    await racePage.getByRole("button", { name: "Run Multi-Paper Gap Analysis", exact: true }).click();
    assert.match((await configured).postData(), /name="provider"\r?\n\r?\ngroq\r?\n/);
    assert.match((await configured).postData(), /name="model_name"\r?\n\r?\nfixture-groq\r?\n/);
    await racePage.close();
    await page.goto(`${origin}/api-status`);
    await page.getByText("224 tokens", { exact: true }).waitFor();
    await page.getByText("32 tokens", { exact: true }).waitFor();
    for (const path of ["/health", "/status", "/models", "/runtime-summary", "/pipeline-info", "/openapi.json"]) {
      const response = await page.request.get(`${origin}${path}`, {
        headers: { "X-Chat-Session-Id": "00000000-0000-4000-8000-000000000001" },
      });
      assert.equal(response.status(), 200, path);
      assert.ok(response.headers()["content-type"].includes("application/json"), path);
    }
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    await page.setViewportSize({ width: 320, height: 900 });
    for (const path of ["/", "/about", "/terms", "/chat"]) {
      await page.goto(`${origin}${path}`);
      await page.getByRole("heading", { level: 1 }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, path);
    }
    await page.goto(`${origin}/chat`);
    const mobileModel = page.getByRole("button", { name: "Choose analysis model", exact: true });
    const modelName = mobileModel.getByText("Gemini 4 Hydrogen", { exact: true });
    await modelName.waitFor();
    assert.ok(await modelName.evaluate(element =>
      element.clientWidth > 0 && element.scrollWidth <= element.clientWidth
    ), "The selected model name must fit on a narrow screen");

    const menuToggle = page.getByRole("button", { name: "Toggle Menu", exact: true });
    await menuToggle.focus();
    await page.keyboard.press("Enter");
    const mobileMenu = page.locator("#mobile-navigation");
    await mobileMenu.getByRole("link", { name: "Workspace", exact: true }).focus();
    await page.keyboard.press("Escape");
    await mobileMenu.waitFor({ state: "hidden" });
    assert.equal(await menuToggle.getAttribute("aria-expanded"), "false");
    assert.ok(await menuToggle.evaluate(element => element === document.activeElement));

    const privateContext = await browser.newContext();
    try {
      await privateContext.addInitScript(() => {
        Object.defineProperty(window, "localStorage", {
          get() { throw new DOMException("Storage blocked", "SecurityError"); },
        });
      });
      const privatePage = await privateContext.newPage();
      await privatePage.goto(origin);
      await privatePage.getByRole("heading", { name: "Read between the lines.", exact: true }).waitFor();
      await privatePage.getByRole("button", { name: "Switch to light mode", exact: true }).click();
      await privatePage.waitForFunction(() => document.documentElement.classList.contains("light"));
    } finally {
      await privateContext.close();
    }

    assert.deepEqual(errors, []);
    console.log("Real integration passed: production URL safety, search, uppercase PDF upload, mixed-source parsing/indexing/report, follow-up, runtime config, proxy API paths and responsive layouts.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
