import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

process.env.PLAYWRIGHT_BROWSERS_PATH ??= resolve(".cache/browsers");
const { chromium } = await import("@playwright/test");
const { default: AxeBuilder } = await import("@axe-core/playwright");
const baseUrl = process.env.VERIFY_URL || "http://127.0.0.1:3000";
const output = resolve("artifacts");
// The published release every download on the site must point at.
const RELEASE = "0.4.0-beta.4";
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const report = {
  baseUrl,
  viewports: [],
  checks: [],
  errors: [],
  accessibility: [],
  network: [],
};
const check = (label, fn) => {
  try {
    fn();
    report.checks.push({ label, passed: true });
  } catch (error) {
    report.checks.push({ label, passed: false, error: error.message });
  }
};
const context = await browser.newContext({
  locale: "en-US",
  viewport: { width: 1440, height: 1000 },
  reducedMotion: "reduce",
});
const page = await context.newPage();
page.on("pageerror", (error) => report.errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") report.errors.push(message.text());
});
await page.addInitScript(() => {
  window.nanoMetrics = { lcp: 0, cls: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      window.nanoMetrics.lcp = entry.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      if (!entry.hadRecentInput) window.nanoMetrics.cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
});

async function settleImages() {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter(
          (image) =>
            image.getBoundingClientRect().top < innerHeight &&
            image.getBoundingClientRect().bottom > 0 &&
            image.offsetParent !== null,
        )
        .map((image) => image.decode().catch(() => {})),
    );
  });
}

// Every link into a GitHub release (and the release notes file) must be RELEASE,
// and no other version number may be left anywhere in the served page.
async function checkRelease(path) {
  const links = await page
    .locator("a[href*='/releases/'], a[href*='RELEASE_NOTES_']")
    .evaluateAll((anchors) => [...new Set(anchors.map((a) => a.href))]);
  const html = await page.content();
  const base = "https://github.com/coelho97sc/Nano_Assistant";
  check(`Downloads and release links on ${path} are ${RELEASE}`, () => {
    for (const url of [
      `${base}/releases/download/v${RELEASE}/Nano-Setup-${RELEASE}-x64.exe`,
      `${base}/releases/download/v${RELEASE}/NANO-Android-${RELEASE}.apk`,
      `${base}/releases/download/v${RELEASE}/SHA256SUMS.txt`,
      `${base}/releases/tag/v${RELEASE}`,
      `${base}/blob/main/docs/RELEASE_NOTES_${RELEASE}.md`,
    ])
      assert.ok(links.includes(url), `missing ${url}`);
    assert.deepEqual(
      links.filter((url) => !url.includes(RELEASE)),
      [],
    );
    assert.deepEqual(
      [...new Set(html.match(/\d+\.\d+\.\d+-beta\.\d+/g))],
      [RELEASE],
    );
  });
}

// Scrolled header: the menu keeps clear of the wordmark and the buttons stay
// inside the bar. CI draws no scrollbar, so 1185, 1245 and 1263 stand for 1200,
// 1260 and 1280 px screens with a Windows one.
async function checkHeader(path) {
  for (const width of [1001, 1185, 1245, 1263, 1280, 1366, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() =>
      window.scrollTo({ top: 1500, behavior: "instant" }),
    );
    await page.waitForSelector(".is-scrolled");
    const gaps = await page.evaluate(() => {
      const box = (element) => element.getBoundingClientRect();
      const all = (selector) => [...document.querySelectorAll(selector)];
      const links = all(".desktop-nav a").map(box);
      const actions = all(".nav-actions > *").map(box);
      return {
        wordmark:
          Math.min(...links.map((link) => link.left)) -
          Math.max(...all(".site-header .brand img").map((i) => box(i).right)),
        buttons:
          Math.min(...actions.map((action) => action.left)) -
          Math.max(...links.map((link) => link.right)),
        outside:
          Math.max(...actions.map((action) => action.right)) -
          box(document.querySelector(".nav-shell")).right,
      };
    });
    check(`Header has room to breathe on ${path} at ${width}px`, () => {
      assert.ok(gaps.wordmark >= 24, `wordmark gap ${gaps.wordmark}`);
      assert.ok(gaps.buttons >= 24, `buttons gap ${gaps.buttons}`);
      assert.ok(gaps.outside <= 0, `buttons outside by ${gaps.outside}`);
    });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
}

// Nubi is the app's own drawing (one cloud outline, six faces, none of the old
// cheeks or tongue), and she and the Butler voice are only ever announced for
// the next Beta: neither is in RELEASE.
async function checkNubi(path, { next, absent, butler }) {
  const found = await page.evaluate(() => {
    const nubi = [...document.querySelectorAll("#nubi svg.nubi")];
    // Where a word is said, structured data and image texts included.
    const says = (word) =>
      [
        ...document.querySelectorAll(
          "main > *, footer, script[type*='ld+json']",
        ),
      ]
        .filter((part) =>
          new RegExp(word, "i").test(
            part.textContent +
              [...part.querySelectorAll("[alt], [aria-label]")]
                .map((e) => `${e.getAttribute("alt")} ${e.ariaLabel}`)
                .join(" "),
          ),
        )
        .map((part) => part.id || part.className || part.type);
    return {
      moods: nubi.map((svg) => svg.classList[1]),
      outlines: [
        ...new Set(
          nubi.map((svg) =>
            svg.querySelector("path.nubi__edge")?.getAttribute("d"),
          ),
        ),
      ],
      old: nubi.some((svg) => /#8DB8FF|#F08DA0/i.test(svg.innerHTML)),
      alerts: nubi.filter((svg) => svg.querySelector(".nubi__alert")).length,
      states: [...document.querySelectorAll("#nubi li h3")].map(
        (h) => h.textContent,
      ),
      section: document.querySelector("#nubi")?.textContent ?? "",
      roadmap: [...document.querySelectorAll(".roadmap-row")].map(
        (r) => r.textContent,
      ),
      nubiIn: says("nubi"),
      butlerIn: says("butler"),
      meta: [
        document.title,
        ...[...document.querySelectorAll("meta")].map((m) => m.content),
      ].filter((text) => /nubi|butler/i.test(text)),
    };
  });
  check(`Nubi on ${path} is the app's drawing, with its six faces`, () => {
    assert.deepEqual(
      found.moods,
      ["calm", "listening", "thinking", "speaking", "done", "error"].map(
        (mood) => `nubi--${mood}`,
      ),
    );
    assert.equal(found.outlines.length, 1);
    assert.match(found.outlines[0], /^M19\.5 83A15\.5 15\.5 /);
    assert.equal(found.old, false, "old cheeks or tongue");
    assert.equal(found.alerts, 1, "only the problem face carries the warning");
    assert.equal(new Set(found.states).size, 6, "each face is named in words");
  });
  check(`Nubi and Butler on ${path} are the next Beta, not ${RELEASE}`, () => {
    assert.match(found.section, next);
    assert.ok(found.section.includes(absent), `section must say "${absent}"`);
    const rows = found.roadmap.filter((row) => /nubi|butler/i.test(row));
    assert.equal(rows.length, 1, "one roadmap entry announces both");
    assert.match(rows[0], next);
    assert.match(rows[0], butler);
    assert.ok(rows[0].includes(RELEASE), "and says which version has neither");
    assert.deepEqual(found.nubiIn, ["nubi", "section container development"]);
    assert.deepEqual(found.butlerIn, ["section container development"]);
    assert.deepEqual(found.meta, []);
  });
}

// What a first-time visitor needs before downloading, in the first screen; and
// what NANO asks about, in the privacy section.
async function checkClarity(path, { needs, asks }) {
  const found = await page.evaluate(() => ({
    hero: document.querySelector(".hero-copy").innerText,
    bottom:
      document.querySelector(".hero-meta").getBoundingClientRect().bottom +
      scrollY,
    asks: document.querySelector(".consent-asks")?.innerText ?? "",
    never: document.querySelectorAll(".consent-never li").length,
    words: document.querySelector("main").innerText,
  }));
  check(`Hero on ${path} says what NANO does and needs`, () => {
    for (const words of needs) assert.match(found.hero, words);
    assert.ok(found.bottom < 1000, `requirements end at ${found.bottom}px`);
  });
  check(
    `Privacy on ${path} lists what asks first and what never happens`,
    () => {
      for (const words of asks) assert.match(found.asks, words);
      assert.ok(found.never >= 3);
    },
  );
  check(`One name for the AI service on ${path}`, () =>
    assert.doesNotMatch(
      found.words,
      /provedor|fornecedor|failover|AI provider|cloud provider/i,
    ),
  );
}

// Every text between the menu and the footer: at least 12px, sentences at least 13px, and 4.5:1
// (3:1 when large) against the lightest smoke the backdrop can draw, which axe
// cannot see because it is a canvas. #14203F is backdrop.tsx at its maximum:
// base + smoke (f = .97) + pointer glow.
async function checkReading(path, width) {
  const texts = await page.evaluate(() => {
    const lum = (rgb) =>
      rgb.reduce((sum, value, i) => {
        const c = value / 255;
        const l = c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        return sum + l * [0.2126, 0.7152, 0.0722][i];
      }, 0);
    const smoke = lum([0x14, 0x20, 0x3f]);
    const out = [];
    const walker = document.createTreeWalker(
      document.querySelector("main"),
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      const element = walker.currentNode.parentElement;
      if (!text || !element.checkVisibility()) continue;
      if (
        element.closest(
          ".button-primary, .visually-hidden, .marquee, noscript, script, style",
        )
      )
        continue;
      const style = getComputedStyle(element);
      const color = style.color
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number);
      out.push({
        text: text.slice(0, 48),
        size: parseFloat(style.fontSize),
        sentence: text.length > 60,
        contrast: (lum(color) + 0.05) / (smoke + 0.05),
      });
    }
    return out;
  });
  const bad = (test) => [
    ...new Set(
      texts
        .filter(test)
        .map((t) => `${t.size}px ${t.contrast.toFixed(2)}:1 ${t.text}`),
    ),
  ];
  check(
    `Text on ${path} at ${width}px is never under 12px, sentences 13px`,
    () => {
      assert.ok(texts.length > 150, `only ${texts.length} texts measured`);
      assert.deepEqual(
        bad((t) => t.size < (t.sentence ? 13 : 12)),
        [],
      );
    },
  );
  check(`Text on ${path} at ${width}px keeps 4.5:1 over the smoke`, () =>
    assert.deepEqual(
      bad((t) => t.contrast < (t.size >= 24 ? 3 : 4.5)),
      [],
    ),
  );
}

// Titles keep clear of what follows, and the first line of the hero reaches
// both edges on a phone.
async function checkSpacing(path) {
  const gaps = await page.evaluate(() => {
    const box = (selector) =>
      document.querySelector(selector).getBoundingClientRect();
    const hero = box(".hero"),
      line = box(".hero-topline");
    return {
      phone: box(".phone-intro").top - box("#phone-heading").bottom,
      modes: box("#modes-heading").top - box("#modes .eyebrow").bottom,
      topline: Math.abs(hero.right - line.right),
      clipped: [...document.querySelectorAll(".roadmap-status")]
        .filter((e) => e.scrollWidth > e.clientWidth)
        .map((e) => e.textContent),
    };
  });
  check(`Titles and labels have their room on ${path}`, () => {
    assert.ok(gaps.phone >= 20, `phone title to text: ${gaps.phone}px`);
    assert.ok(gaps.modes >= 20, `modes label to title: ${gaps.modes}px`);
    assert.ok(gaps.topline < 1, `hero line ends ${gaps.topline}px short`);
    assert.deepEqual(gaps.clipped, []);
  });
}

const ENGLISH = {
  next: /next beta/i,
  absent: `not in ${RELEASE}`,
  butler: /“Butler”, a calmer offline voice in English/,
  needs: [
    /chats, remembers .* tasks on your PC/,
    /Windows 10\/11/,
    /AI key or Ollama/,
  ],
  asks: [/Closing windows/, /deleting files/, /clipboard/, /screenshot/],
};
const PORTUGUESE = {
  next: /próxima beta/i,
  absent: `Não está na ${RELEASE}`,
  butler: /“Butler”, uma voz offline mais calma, em inglês/,
  needs: [
    /Conversa, lembra-se .* tarefas no teu PC/,
    /Windows 10\/11/,
    /chave de IA grátis ou do Ollama/,
  ],
  asks: [
    /Fechar janelas/,
    /apagar ficheiros/,
    /área de transferência/,
    /Capturar o ecrã/,
  ],
};
async function checkPage(path, copy) {
  await checkNubi(path, copy);
  await checkClarity(path, copy);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await checkReading(path, width);
  }
  await checkSpacing(path);
  await page.setViewportSize({ width: 1440, height: 1000 });
}

async function scrollAll() {
  for (const selector of [
    "#product",
    "#brain",
    "#modes",
    ".capabilities",
    "#privacy",
    "#about",
    "#faq",
    ".development",
    "#download",
    ".footer",
  ]) {
    await page.locator(selector).scrollIntoViewIfNeeded();
    await settleImages();
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

try {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await settleImages();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.match(await page.title(), /NANO.*Windows/);
  report.checks.push({ label: "English language and title", passed: true });
  report.metrics = await page.evaluate(() => ({
    ...window.nanoMetrics,
    transferredBytes: performance
      .getEntriesByType("resource")
      .reduce((sum, item) => sum + item.transferSize, 0),
  }));
  const anchorProblems = await page
    .locator('a[href^="#"]')
    .evaluateAll((anchors) =>
      anchors
        .map((anchor) => anchor.getAttribute("href"))
        .filter((href) => !document.getElementById(href.slice(1))),
    );
  check("Every internal anchor has a target", () =>
    assert.deepEqual(anchorProblems, []),
  );
  const metadata = await page.evaluate(() => ({
    description: document.querySelector('meta[name="description"]')?.content,
    ogImage: document.querySelector('meta[property="og:image"]')?.content,
    twitter: document.querySelector('meta[name="twitter:card"]')?.content,
    icon: document.querySelector('link[rel="icon"]')?.getAttribute("href"),
    manifest: document
      .querySelector('link[rel="manifest"]')
      ?.getAttribute("href"),
    schema: JSON.parse(
      document.querySelector('script[type="application/ld+json"]').textContent,
    ),
  }));
  await checkRelease("/");
  await checkHeader("/");
  await checkPage("/", ENGLISH);
  check("SEO, social image and structured data", () => {
    assert.ok(metadata.description);
    assert.ok(metadata.ogImage?.includes("opengraph-image"));
    assert.equal(metadata.twitter, "summary_large_image");
    assert.equal(metadata.schema[0].softwareVersion, RELEASE);
    assert.equal(metadata.schema[1]["@type"], "FAQPage");
    // Site name for Google results, and a square favicon (Google ignores others).
    assert.equal(metadata.schema[2]["@type"], "WebSite");
    assert.equal(metadata.schema[2].name, "NANO");
    assert.equal(metadata.icon, "/favicon.ico");
    assert.equal(metadata.manifest, "/manifest.webmanifest");
    assert.ok(metadata.schema[1].mainEntity.length >= 6);
  });

  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
    await page.setViewportSize({ width, height: width <= 390 ? 900 : 1000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await settleImages();
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    const overflow = dimensions.document > dimensions.viewport;
    report.viewports.push({ width, overflow });
    check(`No horizontal overflow at ${width}px`, () =>
      assert.equal(overflow, false),
    );
    if (width === 1440 || width === 390) {
      const prefix = width === 1440 ? "desktop" : "mobile";
      await page.screenshot({ path: `${output}/${prefix}-hero.png` });
      await scrollAll();
      await page.screenshot({
        path: `${output}/${prefix}-full.png`,
        fullPage: true,
      });
      for (const [id, name] of [
        ["#brain", "brain"],
        ["#modes", "modes"],
        ["#download", "download"],
      ]) {
        await page.locator(id).scrollIntoViewIfNeeded();
        await settleImages();
        await page.locator(id).screenshot({
          path: `${output}/${prefix}-${name}.png`,
          style: ".site-header { visibility: hidden !important; }",
        });
      }
      await page.locator("#product").scrollIntoViewIfNeeded();
      await page.locator("#product").screenshot({
        path: `${output}/${prefix}-product.png`,
        style: ".site-header { visibility: hidden !important; }",
      });
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      report.accessibility.push({
        width,
        violations: axe.violations.map((violation) => ({
          id: violation.id,
          impact: violation.impact,
          nodes: violation.nodes.map((node) => ({
            target: node.target,
            summary: node.failureSummary,
          })),
        })),
      });
      check(`WCAG A/AA automated scan at ${width}px`, () =>
        assert.equal(axe.violations.length, 0),
      );
    }
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const id of ["thinking", "conversation", "voice", "home"]) {
    await page.locator(`#tab-${id}`).click();
    await settleImages();
    assert.equal(await page.locator(`#panel-${id}`).isVisible(), true);
    assert.equal(
      await page.locator(`#tab-${id}`).getAttribute("aria-selected"),
      "true",
    );
    const loaded = await page
      .locator(`#panel-${id} img`)
      .evaluate((image) => image.complete && image.naturalWidth > 0);
    assert.equal(loaded, true);
    report.checks.push({
      label: `${id} showcase tab selects real capture`,
      passed: true,
    });
    await page.locator(".showcase").screenshot({
      path: `${output}/showcase-${id}.png`,
      style: ".site-header { visibility: hidden !important; }",
    });
  }
  await page.locator("#tab-home").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await page.locator("#tab-thinking").getAttribute("aria-selected"),
    "true",
  );
  await page.keyboard.press("End");
  assert.equal(
    await page.locator("#tab-voice").getAttribute("aria-selected"),
    "true",
  );
  await page.keyboard.press("Home");
  assert.equal(
    await page.locator("#tab-home").getAttribute("aria-selected"),
    "true",
  );
  report.checks.push({
    label: "Arrow, Home and End tab keyboard navigation",
    passed: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const summary = page.locator(".mobile-menu summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".mobile-menu").getAttribute("open"), "");
  await page.screenshot({ path: `${output}/mobile-menu.png` });
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".mobile-menu").getAttribute("open"), null);
  assert.equal(
    await summary.evaluate((element) => element === document.activeElement),
    true,
  );
  await summary.click();
  await page.locator(".mobile-menu a[href='#brain']").click();
  assert.equal(await page.locator(".mobile-menu").getAttribute("open"), null);
  assert.equal(
    await page
      .locator("#brain")
      .evaluate((element) => element === document.activeElement),
    true,
  );
  report.checks.push({
    label:
      "Mobile menu opens with Enter, closes with Escape/link, manages focus",
    passed: true,
  });
  const anchorTop = await page
    .locator("#brain")
    .evaluate((element) => element.getBoundingClientRect().top);
  check("Sticky navigation does not cover section target", () =>
    assert.ok(anchorTop >= 80),
  );

  await page.goto(baseUrl);
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .locator(".skip-link")
      .evaluate((element) => element === document.activeElement),
    true,
  );
  await page.keyboard.press("Enter");
  assert.equal(
    await page
      .locator("main")
      .evaluate((element) => element === document.activeElement),
    true,
  );
  report.checks.push({
    label: "Keyboard skip link moves focus to main",
    passed: true,
  });
  await page.locator(".privacy-disclosure summary").click();
  assert.equal(
    await page.locator(".privacy-disclosure").getAttribute("open"),
    "",
  );
  report.checks.push({ label: "Privacy disclosure opens", passed: true });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".hero-art").hover({ position: { x: 300, y: 150 } });
  const motion = await page.evaluate(() => ({
    transform: getComputedStyle(document.querySelector(".symbol-stage"))
      .transform,
    scroll: getComputedStyle(document.documentElement).scrollBehavior,
    animation: getComputedStyle(document.querySelector(".hero-copy"))
      .animationName,
  }));
  check(
    "Reduced motion disables pointer transforms, animations and smooth scroll",
    () =>
      assert.deepEqual(motion, {
        transform: "none",
        scroll: "auto",
        animation: "none",
      }),
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.mouse.move(1, 1);
  await page.locator(".hero-art").hover({ position: { x: 300, y: 150 } });
  const pointer = await page.locator(".hero-art").getAttribute("style");
  check("Normal-motion pointer interaction responds", () =>
    assert.ok(pointer?.includes("--rx")),
  );
  await page.mouse.move(1, 1);
  await page.screenshot({ path: `${output}/desktop-hero-motion.png` });

  const externalUrls = await page
    .locator('a[href^="https://"]')
    .evaluateAll((anchors) => [
      ...new Set(anchors.map((anchor) => anchor.href.split("#")[0])),
    ]);
  for (const url of process.env.VERIFY_EXTERNAL_LINKS === "0"
    ? []
    : externalUrls) {
    try {
      const response = await fetch(url, {
        method: "HEAD",
        signal: AbortSignal.timeout(20000),
      });
      report.network.push({ url, status: response.status });
      check(`External link ${url}`, () => assert.ok(response.ok));
    } catch (error) {
      report.network.push({ url, error: error.message });
      report.checks.push({ label: `External link ${url}`, passed: false });
    }
  }
  const ogPath = new URL(metadata.ogImage).pathname;
  for (const path of [
    "/robots.txt",
    "/sitemap.xml",
    ogPath,
    "/brand/nano-symbol.png",
  ]) {
    const response = await fetch(new URL(path, baseUrl));
    check(`Metadata endpoint ${path}`, () =>
      assert.equal(response.status, 200),
    );
    if (path === ogPath)
      await writeFile(
        `${output}/social.png`,
        Buffer.from(await response.arrayBuffer()),
      );
  }
  const noJs = await browser.newContext({
    locale: "en-US",
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const fallback = await noJs.newPage();
  await fallback.goto(baseUrl);
  await fallback.locator(".mobile-menu summary").click();
  assert.equal(await fallback.locator(".mobile-menu").getAttribute("open"), "");
  assert.ok(
    await fallback
      .getByRole("link", { name: "Download for Windows", exact: true })
      .getAttribute("href"),
  );
  report.checks.push({
    label: "No-JavaScript mobile navigation and download remain usable",
    passed: true,
  });
  await noJs.close();

  // Portuguese version at /pt, language switch and browser-language redirect.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(new URL("/pt", baseUrl).href, { waitUntil: "networkidle" });
  const portuguese = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    title: document.title,
    download: [...document.querySelectorAll("a")].some(
      (a) => a.textContent.trim() === "Descarregar para Windows",
    ),
    toEnglish: document.querySelector(".nav-language")?.getAttribute("href"),
    ogImage: document.querySelector('meta[property="og:image"]')?.content,
    faq: JSON.parse(
      document.querySelector('script[type="application/ld+json"]').textContent,
    )[1].mainEntity[0].name,
  }));
  await checkRelease("/pt");
  await checkHeader("/pt");
  await checkPage("/pt", PORTUGUESE);
  check("Portuguese page at /pt", () => {
    assert.equal(portuguese.lang, "pt-PT");
    assert.match(portuguese.title, /Assistente pessoal/);
    assert.ok(portuguese.download);
    assert.equal(portuguese.toEnglish, "/?lang=en");
    assert.ok(portuguese.ogImage?.includes("/pt/opengraph-image"));
    assert.match(portuguese.faq, /gratuito/);
  });
  const axePt = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  report.accessibility.push({
    page: "/pt",
    violations: axePt.violations.map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => node.target),
    })),
  });
  check("WCAG A/AA automated scan on /pt", () =>
    assert.equal(axePt.violations.length, 0),
  );
  await page.locator(".faq-item summary").first().click();
  const faqOpen = await page.locator(".faq-item").first().getAttribute("open");
  check("FAQ answer opens", () => assert.equal(faqOpen, ""));
  const ptBrowser = await browser.newContext({
    locale: "pt-PT",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const ptPage = await ptBrowser.newPage();
  await ptPage.goto(baseUrl, { waitUntil: "networkidle" });
  const redirected = new URL(ptPage.url()).pathname;
  await ptPage.locator(".nav-language").click();
  await ptPage.waitForLoadState("networkidle");
  const afterSwitch = {
    path: new URL(ptPage.url()).pathname,
    search: new URL(ptPage.url()).search,
    lang: await ptPage.locator("html").getAttribute("lang"),
  };
  await ptPage.goto(baseUrl, { waitUntil: "networkidle" });
  const remembered = new URL(ptPage.url()).pathname;
  // Switching back to Portuguese must win over the older English choice.
  await ptPage.locator(".nav-language").click();
  await ptPage.waitForLoadState("networkidle");
  const backToPortuguese = {
    path: new URL(ptPage.url()).pathname,
    search: new URL(ptPage.url()).search,
    lang: await ptPage.locator("html").getAttribute("lang"),
  };
  await ptPage.goto(baseUrl, { waitUntil: "networkidle" });
  const rememberedPortuguese = new URL(ptPage.url()).pathname;
  await ptBrowser.close();
  check(
    "Portuguese browser goes to /pt; the last language chosen sticks",
    () => {
      assert.equal(redirected, "/pt");
      assert.deepEqual(afterSwitch, { path: "/", search: "", lang: "en" });
      assert.equal(remembered, "/");
      assert.deepEqual(backToPortuguese, {
        path: "/pt",
        search: "",
        lang: "pt-PT",
      });
      assert.equal(rememberedPortuguese, "/pt");
    },
  );
  check("No browser console errors or uncaught exceptions", () =>
    assert.deepEqual(report.errors, []),
  );
} catch (error) {
  report.checks.push({
    label: "Browser verification completed",
    passed: false,
    error: error.stack,
  });
} finally {
  await browser.close();
  await writeFile(
    `${output}/verification.json`,
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.checks.some((check) => !check.passed)) process.exitCode = 1;
}
