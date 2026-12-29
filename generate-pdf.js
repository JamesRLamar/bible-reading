const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const inputFile = path.resolve(process.argv[2] || path.join(__dirname, 'full-reading-plan.md'));
const outputBase = inputFile.replace(/\.md$/i, '');
const outputFile = `${outputBase}.pdf`;
const htmlFile = `${outputBase}.html`;
const assetsDir = path.join(__dirname, 'assets');

const INTRO_PARAGRAPHS = [
  'This Bible reading plan takes many of the themes and verses in Lost Christianity and puts them in front of you one day at a time, for a full year.',
  'Each week follows one theme. Most weeks reach across the whole of Scripture, from the Torah, the Prophets, and the wisdom books to the Gospels and the letters of the apostles. Read side by side, they all tell one story.',
  'Each week has a short explainer that connects the verses to the theme and ends with one practical question. Each day gives you a key verse and a chapter to read.',
  'If you miss a day, pick up on the current day and keep going. The goal is not to finish a checklist. The goal is to grow closer to God by studying His divine Word daily.',
];

const CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
];

function findChrome() {
  for (const chromePath of CHROME_PATHS) {
    if (fs.existsSync(chromePath)) return chromePath;
  }
  return null;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function assetUrl(filename) {
  return `file://${path.join(assetsDir, filename)}`;
}

function parseWeeks(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const weeks = [];
  let current = null;
  let currentDay = null;

  const pushDay = () => {
    if (current && currentDay) {
      current.days.push(currentDay);
      currentDay = null;
    }
  };

  const pushWeek = () => {
    pushDay();
    if (current) weeks.push(current);
    current = null;
  };

  for (const line of lines) {
    if (line.startsWith('## ')) {
      pushWeek();
      current = { title: line.slice(3).trim(), explainer: '', days: [] };
      continue;
    }

    if (!current) continue;

    const headingLinkMatch = line.match(/^###\s+(.+?)\s+-\s+\[Read ([^\]]+)\]\(([^)]+)\)\s*$/);
    if (headingLinkMatch) {
      pushDay();
      currentDay = {
        heading: headingLinkMatch[1].trim(),
        quote: '',
        citation: '',
        href: headingLinkMatch[3],
        linkText: `Read ${headingLinkMatch[2]}`,
      };
      continue;
    }

    if (line.startsWith('### ')) {
      pushDay();
      currentDay = { heading: line.slice(4).trim(), quote: '', citation: '', href: '', linkText: '' };
      continue;
    }

    const quoteMatch = line.match(/^>\s*"?(.+?)"?\s*(\([^)]+\))?\s*$/);
    if (quoteMatch && currentDay) {
      currentDay.quote = quoteMatch[1].trim();
      currentDay.citation = quoteMatch[2] ? quoteMatch[2].trim() : '';
      continue;
    }

    const linkMatch = line.match(/^\s*\[Read ([^\]]+)\]\(([^)]+)\)\s*$/);
    if (linkMatch && currentDay) {
      currentDay.linkText = `Read ${linkMatch[1]}`;
      currentDay.href = linkMatch[2];
      continue;
    }

    if (line.trim() === '') continue;

    if (!currentDay && !current.explainer) {
      current.explainer = line.trim();
    }
  }

  pushWeek();
  return weeks;
}

function renderDay(day) {
  const citation = day.citation ? ` <cite>${escapeHtml(day.citation)}</cite>` : '';
  const quote = day.quote
    ? `<blockquote><p>&ldquo;${escapeHtml(day.quote)}&rdquo;${citation}</p></blockquote>`
    : '';
  const link = day.href
    ? `<a class="read-link" href="${escapeHtml(day.href)}">${escapeHtml(day.linkText)}</a>`
    : '';

  return `<article class="day">
      <div class="day-heading">
        <h3>${escapeHtml(day.heading)}</h3>
        ${link}
      </div>
      ${quote}
    </article>`;
}

function renderWeek(week, weekNumber) {
  const days = week.days.map(renderDay).join('\n');
  return `<section class="week">
    <header class="week-header">
      <p class="week-kicker">Week ${weekNumber}</p>
      <h2>${escapeHtml(week.title)}</h2>
      <div class="rule" aria-hidden="true"></div>
    </header>
    <p class="explainer">${escapeHtml(week.explainer)}</p>
    <div class="days">
      ${days}
    </div>
    <footer class="week-footer">Lost Christianity &middot; Bible Reading Plan</footer>
  </section>`;
}

function renderTitlePage(year, weekCount, rangeLabel) {
  const rangeLine = rangeLabel ? `<p class="title-range">${escapeHtml(rangeLabel)}</p>` : '';
  return `<section class="title-page">
    <img class="title-cover" src="${assetUrl('cover-front.png')}" alt="Cover of Lost Christianity by James R. Lamar">
    <div class="rule" aria-hidden="true"></div>
    <h1>Bible Reading Plan</h1>
    <p class="title-year">${escapeHtml(year)}</p>
    ${rangeLine}
    <p class="title-meta">${weekCount} weeks &middot; Daily readings in canonical order</p>
  </section>`;
}

function renderIntroPage() {
  const paragraphs = INTRO_PARAGRAPHS.map((text) => `<p>${escapeHtml(text)}</p>`).join('\n');
  return `<section class="intro-page">
    <div class="intro-body">
      <img class="intro-seal" src="${assetUrl('lamb-seal.png')}" alt="">
      <p class="week-kicker">Lost Christianity</p>
      <h2>Introduction</h2>
      <div class="rule" aria-hidden="true"></div>
      ${paragraphs}
    </div>
    <p class="intro-site"><a href="https://lostchristianity.com">LostChristianity.com</a></p>
  </section>`;
}

function buildHtmlDocument(weeks, year, weekCount, rangeLabel, startWeek) {
  const title = rangeLabel
    ? `Bible Reading Plan ${year}: ${rangeLabel}`
    : `Bible Reading Plan ${year}`;

  const weekHtml = weeks
    .map((week, index) => renderWeek(week, startWeek + index))
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <style>
    :root {
      --color-paper: #ffffff;
      --color-linen: #f7f5f0;
      --color-seal: #aa0605;
      --color-gold: #c98a1a;
      --color-gold-text: #915604;
      --color-ink: #161515;
      --color-muted: #5c564d;
      --color-rule: #e5dfd4;
    }

    @page {
      size: letter;
      margin: 0.48in 0.62in 0.46in;
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--color-paper);
      color: var(--color-ink);
    }

    body {
      font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
      font-size: 10.5pt;
      line-height: 1.32;
    }

    h1, h2, h3, p {
      margin: 0;
    }

    .rule {
      position: relative;
      width: 8.5rem;
      height: 1px;
      margin: 0.42em auto 0.55em;
      background: var(--color-gold);
    }

    .rule::after {
      content: "";
      position: absolute;
      top: 50%;
      left: 50%;
      width: 6px;
      height: 6px;
      background: var(--color-paper);
      border: 1px solid var(--color-gold);
      transform: translate(-50%, -50%) rotate(45deg);
    }

    .title-page,
    .intro-page,
    .week {
      page-break-after: always;
      break-after: page;
    }

    .week:last-child {
      page-break-after: auto;
      break-after: auto;
    }

    .title-page {
      min-height: 9.9in;
      display: flex;
      flex-direction: column;
      justify-content: center;
      text-align: center;
      padding-bottom: 0.2in;
    }

    .title-cover {
      display: block;
      width: 4.15in;
      height: auto;
      margin: 0 auto 0.22in;
    }

    .title-page h1 {
      margin-top: 0.12in;
      font-size: 22pt;
      font-weight: normal;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--color-ink);
    }

    .title-year,
    .title-range,
    .title-meta {
      margin-top: 0.2em;
      color: var(--color-muted);
    }

    .title-year {
      font-size: 13pt;
      color: var(--color-gold-text);
      letter-spacing: 0.08em;
    }

    .intro-page {
      min-height: 9.9in;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 0.55in 0.15in 0.15in;
    }

    .intro-body {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .intro-seal {
      display: block;
      width: 0.78in;
      height: auto;
      margin: 0 auto 0.34in;
    }

    .intro-site {
      margin: 0.4in 0 0;
      text-align: center;
      font-size: 11pt;
    }

    .intro-site a {
      color: var(--color-seal);
      text-decoration: none;
    }

    .intro-page h2,
    .week h2 {
      font-size: 16.5pt;
      font-weight: normal;
      line-height: 1.2;
      color: var(--color-seal);
      text-align: center;
    }

    .intro-page .rule {
      margin-top: 0.48em;
      margin-bottom: 0.95em;
    }

    .week .rule {
      margin-top: 0.85em;
      margin-bottom: 0.95em;
    }

    .intro-page p {
      margin: 0 0 1.05em;
      font-size: 12.5pt;
      line-height: 1.5;
    }

    .week {
      min-height: 9.95in;
      display: flex;
      flex-direction: column;
    }

    .week-kicker {
      text-align: center;
      font-size: 9pt;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--color-gold-text);
      margin-bottom: 0.48em;
    }

    .explainer {
      margin: 0 0 0.78em;
      font-size: 10pt;
      line-height: 1.34;
      color: var(--color-ink);
    }

    .days {
      flex: 1 1 auto;
    }

    .day {
      margin: 0 0 0.68em;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .day:last-child {
      margin-bottom: 0;
    }

    .day-heading {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 0.75em;
      margin: 0 0 0.18em;
    }

    .day h3 {
      font-size: 10.5pt;
      font-weight: normal;
      letter-spacing: 0.02em;
      color: var(--color-gold-text);
      margin: 0;
    }

    blockquote {
      margin: 0;
      padding: 0.08em 0 0.08em 0.55em;
      border-left: 2.5px solid var(--color-gold);
      color: #2b2824;
      font-style: italic;
    }

    blockquote p {
      margin: 0;
      font-size: 10pt;
      line-height: 1.3;
    }

    blockquote cite {
      font-style: normal;
      font-size: 0.92em;
      color: var(--color-muted);
    }

    .read-link {
      flex: 0 0 auto;
      font-size: 9.5pt;
      color: var(--color-seal);
      text-decoration: none;
      white-space: nowrap;
    }

    .week-footer {
      margin-top: 0.42em;
      padding-top: 0.28em;
      border-top: 1px solid var(--color-rule);
      text-align: center;
      font-size: 8.5pt;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--color-muted);
    }
  </style>
</head>
<body>
  ${renderTitlePage(year, weekCount, rangeLabel)}
  ${renderIntroPage()}
  ${weekHtml}
</body>
</html>`;
}

function extractYear(markdown) {
  const match = markdown.match(/Bible Reading Plan (\d{4})/);
  return match ? match[1] : new Date().getFullYear().toString();
}

function extractRangeLabel(markdown) {
  const match = markdown.match(/Weeks: (\d+-\d+)/);
  return match ? `Weeks ${match[1]}` : '';
}

function extractStartWeek(markdown) {
  const match = markdown.match(/Weeks: (\d+)-\d+/);
  return match ? parseInt(match[1], 10) : 1;
}

function main() {
  if (!fs.existsSync(inputFile)) {
    console.error(`Missing ${inputFile}. Run: node compile-weeks.js`);
    process.exit(1);
  }

  const chrome = findChrome();
  if (!chrome) {
    console.error('Chrome/Chromium not found. Install Google Chrome to generate PDFs.');
    process.exit(1);
  }

  if (!fs.existsSync(path.join(assetsDir, 'cover-front.png')) || !fs.existsSync(path.join(assetsDir, 'lamb-seal.png'))) {
    console.error('Missing cover assets in assets/.');
    process.exit(1);
  }

  const rawMarkdown = fs.readFileSync(inputFile, 'utf-8');
  const markdown = rawMarkdown
    .replace(/^<!--[\s\S]*?-->\s*/m, '')
    .trim();

  const year = extractYear(rawMarkdown);
  const rangeLabel = extractRangeLabel(rawMarkdown);
  const startWeek = extractStartWeek(rawMarkdown);
  const weeks = parseWeeks(markdown);
  const weekCount = weeks.length;
  const html = buildHtmlDocument(weeks, year, weekCount, rangeLabel, startWeek);
  fs.writeFileSync(htmlFile, html);

  if (fs.existsSync(outputFile)) {
    fs.unlinkSync(outputFile);
  }

  execFileSync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--no-pdf-header-footer',
    '--run-all-compositor-stages-before-draw',
    '--virtual-time-budget=15000',
    `--print-to-pdf=${outputFile}`,
    `file://${htmlFile}`,
  ], { stdio: 'inherit' });

  if (!fs.existsSync(outputFile)) {
    console.error('PDF generation failed.');
    process.exit(1);
  }

  const sizeKb = Math.round(fs.statSync(outputFile).size / 1024);
  console.log(`✓ Generated ${outputFile} (${sizeKb} KB)`);
}

main();
