import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const url = process.env.DARTBOARD_URL;
if (!url) throw new Error("DARTBOARD_URL is required");
await mkdir("artifacts", { recursive: true });

const browser = await chromium.launch({ headless: true });
const report = { url, testedAt: new Date().toISOString(), viewports: [], errors: [] };

async function waitForPreview(page) {
  let lastError = null;
  for (let attempt = 0; attempt < 18; attempt++) {
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 });
      if (response && response.ok()) {
        await page.waitForSelector("#wheel .slice .cell", { timeout: 30000 });
        return response.status();
      }
      lastError = new Error(`Preview HTTP ${response?.status() ?? "no response"}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 10000));
  }
  throw lastError || new Error("Preview did not become available");
}

async function testViewport(name, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const diagnostics = { pageErrors: [], consoleErrors: [], failedRequests: [] };
  page.on("pageerror", (error) => diagnostics.pageErrors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") diagnostics.consoleErrors.push(message.text()); });
  page.on("requestfailed", (request) => diagnostics.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));

  const httpStatus = await waitForPreview(page);
  await page.waitForTimeout(700);
  const initial = await page.evaluate(() => ({
    institution: document.querySelector("#inst")?.value ?? null,
    tallyChildren: document.querySelector("#tally")?.children.length ?? -1,
    slices: document.querySelectorAll("#wheel .slice").length,
    cells: document.querySelectorAll("#wheel .slice .cell").length,
    freshness: document.querySelector("#fresh")?.textContent ?? "",
    hint: document.querySelector(".hint")?.textContent ?? ""
  }));
  if (initial.institution !== "") throw new Error(`${name}: board should start without a selected institution; got ${initial.institution}`);
  if (initial.tallyChildren !== 0) throw new Error(`${name}: unselected space above the board is not empty (${initial.tallyChildren} children)`);
  if (!initial.slices || !initial.cells) throw new Error(`${name}: Dartboard cells did not render`);
  if (!initial.hint.includes("physical record check") || !initial.hint.includes("court action")) throw new Error(`${name}: outer-to-inner rights ring explanation is missing`);

  await page.screenshot({ path: `artifacts/dartboard-${name}-empty.png`, fullPage: true });
  await page.locator("#wheel .slice .cell").first().click({ force: true });
  await page.waitForSelector("#tally .selection-card", { timeout: 10000 });
  const selected = await page.evaluate(() => ({
    institution: document.querySelector("#inst")?.value ?? null,
    institutionName: document.querySelector("#inst option:checked")?.textContent ?? "",
    tallyChildren: document.querySelector("#tally")?.children.length ?? -1,
    selection: document.querySelector("#tally")?.innerText ?? "",
    rampLabels: [...document.querySelectorAll("#ramps .ramp-lbl")].map((e) => e.textContent.trim()),
    rampCount: document.querySelectorAll("#ramps .ramp").length,
    dialogVisible: document.querySelector("#sheet")?.hidden === false
  }));
  report.viewports.push({ name, viewport, httpStatus, initial, selected, diagnostics });
  await page.screenshot({ path: `artifacts/dartboard-${name}-selected.png`, fullPage: true });
  if (!selected.institution) throw new Error(`${name}: selecting a cell did not select its institution`);
  if (selected.tallyChildren !== 1) throw new Error(`${name}: selected cell summary should be exactly one card`);
  if (!selected.selection.includes("FOI") && !selected.selection.includes("records request")) throw new Error(`${name}: selected cell summary does not identify the request avenue`);
  if (!selected.rampCount || !selected.rampLabels.length) throw new Error(`${name}: institution-specific Donkey Kong ramps did not render`);
  if (!selected.rampLabels[0]?.toLowerCase().includes("request") || !selected.rampLabels[1]?.toLowerCase().includes("physical record check")) throw new Error(`${name}: institution ramp sequence is not in the requested order for ${selected.institutionName}: ${JSON.stringify(selected.rampLabels)}`);

  if (diagnostics.pageErrors.length) throw new Error(`${name}: page errors: ${diagnostics.pageErrors.join(" | ")}`);
  await page.close();
}

try {
  await testViewport("desktop", { width: 1440, height: 1100 });
  await testViewport("mobile", { width: 390, height: 844 });
} catch (error) {
  report.errors.push(String(error?.stack || error));
  await writeFile("artifacts/dartboard-browser-report.json", JSON.stringify(report, null, 2));
  throw error;
} finally {
  await browser.close();
}
await writeFile("artifacts/dartboard-browser-report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
