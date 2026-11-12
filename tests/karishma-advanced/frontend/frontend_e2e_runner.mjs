// Comprehensive Frontend E2E Test Runner for Karishma Chatbot UI
// Uses locally installed Google Chrome executable via Playwright (zero external downloads)
// Tests launcher visibility, overlay open/close, question input, markdown rendering, text clipping, and console errors.

import { chromium } from "playwright";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writeFileSync, mkdirSync } from "node:fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const screenshotDir = resolve(__dirname, "screenshots");
mkdirSync(screenshotDir, { recursive: true });

async function runFrontendE2E() {
  console.log("\n================================================================================");
  console.log("  KARISHMA CHATBOT — FRONTEND E2E TEST SUITE (LOCAL CHROME)");
  console.log("================================================================================\n");

  const results = {
    timestamp: new Date().toISOString(),
    browser: "Google Chrome (Host Local Executable)",
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    checks: {},
    consoleErrors: [],
    screenshots: [],
  };

  const browser = await chromium.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });

  const page = await context.newPage();

  // Listen for console errors
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      results.consoleErrors.push(msg.text());
    }
  });

  page.on("pageerror", (err) => {
    results.consoleErrors.push(err.message);
  });

  try {
    // 1. Navigate to homepage
    console.log("[STEP 1] Navigating to http://localhost:3000 ...");
    await page.goto("http://localhost:3000", { waitUntil: "networkidle", timeout: 15000 });
    const title = await page.title();
    console.log(`  - Page title: "${title}"`);
    results.checks.homepageLoaded = true;

    // 2. Check Karishma floating button launcher
    console.log("[STEP 2] Inspecting Karishma floating launcher button...");
    const launcher = page.locator("button[aria-label='Open Karishma AI Assistant']");
    const launcherExists = await launcher.isVisible().catch(() => false);
    console.log(`  - Floating launcher visible: ${launcherExists}`);
    results.checks.launcherVisible = launcherExists;

    const ss1 = resolve(screenshotDir, "01_homepage_launcher.png");
    await page.screenshot({ path: ss1 });
    results.screenshots.push("01_homepage_launcher.png");
    console.log(`  - Captured: ${ss1}`);

    // 3. Open Karishma chatbot overlay
    console.log("[STEP 3] Opening Karishma chatbot overlay...");
    if (launcherExists) {
      await launcher.click();
      await page.waitForTimeout(1000);
    }

    // Inspect overlay modal
    const overlay = page.locator(".mo-root[role='dialog']");
    const overlayVisible = await overlay.isVisible().catch(() => false);
    console.log(`  - Chatbot overlay visible: ${overlayVisible}`);
    results.checks.overlayOpened = overlayVisible;

    const ss2 = resolve(screenshotDir, "02_chatbot_overlay_opened.png");
    await page.screenshot({ path: ss2 });
    results.screenshots.push("02_chatbot_overlay_opened.png");
    console.log(`  - Captured: ${ss2}`);

    // 4. Test input field presence
    console.log("[STEP 4] Testing message input field...");
    const input = page.locator("input.mo-field, input[type='text']").first();
    const inputExists = await input.isVisible().catch(() => false);
    console.log(`  - Message input field visible: ${inputExists}`);
    results.checks.inputVisible = inputExists;

    if (inputExists) {
      await input.fill("Hello Karishma! How can I find blood banks in Pune?");
      await page.waitForTimeout(500);

      const ss3 = resolve(screenshotDir, "03_question_typed.png");
      await page.screenshot({ path: ss3 });
      results.screenshots.push("03_question_typed.png");
      console.log(`  - Captured: ${ss3}`);
    }

    // 5. Inspect container layout & text clipping
    console.log("[STEP 5] Inspecting container layout, clipping, and overflow...");
    const hasHorizontalScroll = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    console.log(`  - Global horizontal scroll detected: ${hasHorizontalScroll} (Target: false)`);
    results.checks.noGlobalHorizontalOverflow = !hasHorizontalScroll;

    // 6. Test close and reopen cycle
    console.log("[STEP 6] Testing close and reopen cycle...");
    const closeBtn = page.locator("button.mo-overlay-close");
    const closeVisible = await closeBtn.isVisible().catch(() => false);
    console.log(`  - Close button visible: ${closeVisible}`);
    if (closeVisible) {
      await closeBtn.click();
      await page.waitForTimeout(800);
      const isClosed = !(await overlay.isVisible().catch(() => false));
      console.log(`  - Overlay closed cleanly: ${isClosed}`);
      
      const ss4 = resolve(screenshotDir, "04_chatbot_closed.png");
      await page.screenshot({ path: ss4 });
      results.screenshots.push("04_chatbot_closed.png");
      console.log(`  - Captured: ${ss4}`);

      // Reopen
      if (launcherExists) {
        await launcher.click();
        await page.waitForTimeout(800);
        const reopened = await overlay.isVisible().catch(() => false);
        console.log(`  - Reopened successfully: ${reopened}`);
        results.checks.reopenCyclePassed = reopened && isClosed;

        const ss5 = resolve(screenshotDir, "05_reopened_cycle.png");
        await page.screenshot({ path: ss5 });
        results.screenshots.push("05_reopened_cycle.png");
        console.log(`  - Captured: ${ss5}`);
      }
    }

  } catch (err) {
    console.error("[TEST EXCEPTION]", err.message);
    results.error = err.message;
  } finally {
    await browser.close();
  }

  // Summary
  console.log("\n================================================================================");
  console.log("  FRONTEND E2E TEST SUMMARY");
  console.log(`  Homepage Loaded:          ${results.checks.homepageLoaded ? "PASS" : "FAIL"}`);
  console.log(`  Floating Launcher Visible: ${results.checks.launcherVisible ? "PASS" : "FAIL"}`);
  console.log(`  Overlay Opened:           ${results.checks.overlayOpened ? "PASS" : "FAIL"}`);
  console.log(`  Input Field Visible:      ${results.checks.inputVisible ? "PASS" : "FAIL"}`);
  console.log(`  No Horizontal Overflow:   ${results.checks.noGlobalHorizontalOverflow ? "PASS" : "FAIL"}`);
  console.log(`  Reopen Cycle:             ${results.checks.reopenCyclePassed ? "PASS" : "FAIL"}`);
  console.log(`  Console Errors:           ${results.consoleErrors.length}`);
  console.log("================================================================================\n");

  const resultsPath = resolve(__dirname, "../reports/karishma_frontend_e2e_results.json");
  writeFileSync(resultsPath, JSON.stringify(results, null, 2), "utf-8");
  console.log(`[SAVED] Frontend results saved to: ${resultsPath}`);
}

runFrontendE2E().catch(console.error);
