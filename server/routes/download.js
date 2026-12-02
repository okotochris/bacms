// routes/resultsPdf.js
const express = require("express");


const router = express.Router();

/* ------------------------------ Config (.env) ------------------------------ */
// Public URL of your Next.js frontend, no trailing slash. e.g. https://bacms.vercel.app
const FRONTEND_URL = process.env.FRONTEND_URL;
// Public URL of THIS Express server, no trailing slash. e.g. https://api.bacms.com
const API_URL = process.env.API_URL;
// Path of the results page in the frontend
const RESULT_PAGE_PATH = "/staff_dashboard/print-result/view-results"
// Puppeteer is heavy, so only allow a few PDFs at the same time
const MAX_CONCURRENT = 2;
/* -------------------------------------------------------------------------- */

let browserPromise = null;
let active = 0;

// One shared Chrome instance, started on first use and restarted if it crashes
function getBrowser() {
  if (!browserPromise) {
    browserPromise = import("puppeteer")
      .then(({ default: puppeteer }) =>
    puppeteer.launch({
    headless: true,
    channel: "chrome", // uses your installed Google Chrome
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    })
      )
      .then((browser) => {
        browser.on("disconnected", () => {
          browserPromise = null;
        });
        return browser;
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

const closeBrowser = async () => {
  if (browserPromise) {
    try {
      (await browserPromise).close();
    } catch (_) {}
  }
};
process.on("SIGTERM", closeBrowser);
process.on("SIGINT", closeBrowser);

const clean = (value) => String(value || "").trim().slice(0, 100);

/**
 * GET /api/results/pdf?studentClass=...&term=...&session=...
 * Add your auth middleware before the handler, e.g.
 *   router.get("/pdf", requireAuth, handler)
 */
router.get("/results/pdf", async (req, res) => {
  const studentClass = clean(req.query.studentClass || req.query.className);
  const term = clean(req.query.term);
  const session = clean(req.query.session);

  if (!studentClass || !term || !session) {
    return res.status(400).json({ error: "className, term and session are required" });
  }
  if (!FRONTEND_URL || !API_URL) {
    return res.status(500).json({ error: "FRONTEND_URL and API_URL are not configured" });
  }
  if (active >= MAX_CONCURRENT) {
    return res.status(503).json({ error: "Server is busy, please try again in a moment" });
  }

  // The page Puppeteer opens: the same results page users see
  const target = new URL(RESULT_PAGE_PATH, FRONTEND_URL);
  target.searchParams.set("studentClass", studentClass);
  target.searchParams.set("term", term);
  target.searchParams.set("session", session);

  // Forward the logged-in user's cookies (they were sent to this server)
  const cookies = (req.headers.cookie || "")
    .split(";")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const i = c.indexOf("=");
      return { name: c.slice(0, i), value: c.slice(i + 1) };
    });

  active++;
  let page;

  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });

    // The results page calls this API with credentials, so the cookie must exist
    // for the API domain. Also set it for the frontend domain in case it is needed.
    for (const url of new Set([API_URL, FRONTEND_URL])) {
      if (cookies.length) await page.setCookie(...cookies.map((c) => ({ ...c, url })));
    }

    await page.goto(target.toString(), { waitUntil: "networkidle0", timeout: 45000 });

    // page.tsx renders <div id="pdf-ready"> when loading has finished
    await page.waitForSelector("#pdf-ready", { timeout: 30000 });

    if (!(await page.$(".a4-sheet"))) {
      return res.status(404).json({ error: "No results found for this selection" });
    }

    // Wait for fonts and all images (logo watermark, passports, signature)
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images).map((img) =>
          img.complete
            ? null
            : new Promise((resolve) => {
                img.onload = img.onerror = () => resolve(null);
              })
        )
      );
    });

    await page.emulateMediaType("print");

    const pdf = await page.pdf({
      format: "A4",
      printBackground: true, // purple headers + watermark
      preferCSSPageSize: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });

    const filename = `${studentClass}-${term}-${session}-results.pdf`.replace(/[^\w.-]+/g, "_");

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": pdf.length,
      "Cache-Control": "no-store",
    });
    return res.end(pdf);
  } catch (error) {
    console.error("PDF generation failed:", error);
    return res.status(500).json({ error: "Unable to generate PDF" });
  } finally {
    active--;
    if (page) await page.close().catch(() => {});
  }
});

module.exports = router;