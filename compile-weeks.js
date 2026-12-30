const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const weeksDir = path.join(__dirname, 'weeks');
const config = require('./config.js');

function parseWeekRange(argv) {
  const weeksFlagIndex = argv.indexOf('--weeks');
  if (weeksFlagIndex === -1) {
    return { startWeek: 1, endWeek: 52 };
  }

  const range = argv[weeksFlagIndex + 1];
  const match = range && range.match(/^(\d+)-(\d+)$/);
  if (!match) {
    console.error('Use --weeks START-END, for example: node compile-weeks.js --weeks 1-26');
    process.exit(1);
  }

  const startWeek = parseInt(match[1], 10);
  const endWeek = parseInt(match[2], 10);
  if (startWeek < 1 || endWeek > 52 || startWeek > endWeek) {
    console.error('Week range must be between 1 and 52, and START must be <= END.');
    process.exit(1);
  }

  return { startWeek, endWeek };
}

const { startWeek, endWeek } = parseWeekRange(process.argv.slice(2));
const isFullYear = startWeek === 1 && endWeek === 52;
const isPartOne = startWeek === 1 && endWeek === 26;
const planYear = config.startDate.slice(0, 4);
const outputBase = isFullYear
  ? `lost-christianity-bible-reading-${planYear}`
  : isPartOne
    ? `lost-christianity-bible-reading-${planYear}-part-1`
    : `reading-plan-weeks-${startWeek}-${endWeek}`;
const outputFile = path.join(__dirname, `${outputBase}.md`);

// Read all markdown files from the weeks directory
const allFiles = fs.readdirSync(weeksDir)
  .filter(file => file.endsWith('.md'))
  .map(file => file.replace('.md', ''));

// Sort by week number for default ordering
const sortByWeekNum = (a, b) => {
  const numA = parseInt(a.split('-')[0], 10);
  const numB = parseInt(b.split('-')[0], 10);
  return numA - numB;
};

allFiles.sort(sortByWeekNum);

/**
 * Calculate which week number a date falls into (1-indexed)
 */
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcDayNumber(dateStr) {
  // dateStr is YYYY-MM-DD.
  // Use a UTC day number to avoid timezone + DST shifting.
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

function getWeekNumber(startDate, targetDate) {
  const startDay = toUtcDayNumber(startDate);
  const targetDay = toUtcDayNumber(targetDate);
  const diffDays = targetDay - startDay;
  return Math.floor(diffDays / 7) + 1;
}

/**
 * Build the week order based on config
 */
function buildWeekOrder() {
  // If manual order is specified, use it
  if (config.weekOrder && config.weekOrder.length === 52) {
    console.log('Using manual week order from config');
    return config.weekOrder;
  }

  // Start with empty slots for 52 weeks
  const orderedWeeks = new Array(52).fill(null);
  const usedFiles = new Set();

  // Place anchored weeks first
  if (config.anchors) {
    for (const [date, filename] of Object.entries(config.anchors)) {
      const weekNum = getWeekNumber(config.startDate, date);
      
      if (weekNum < 1 || weekNum > 52) {
        console.warn(`⚠ Anchor date ${date} falls outside the 52-week range (week ${weekNum})`);
        continue;
      }

      if (!allFiles.includes(filename)) {
        console.warn(`⚠ Anchored file not found: ${filename}`);
        continue;
      }

      if (orderedWeeks[weekNum - 1] !== null) {
        console.warn(`⚠ Week ${weekNum} already has an anchor, skipping ${filename}`);
        continue;
      }

      orderedWeeks[weekNum - 1] = filename;
      usedFiles.add(filename);
      console.log(`📌 Week ${weekNum}: ${filename} (anchored to ${date})`);
    }
  }

  // Fill remaining slots with unanchored weeks in their natural order
  const remainingFiles = allFiles.filter(f => !usedFiles.has(f));
  let remainingIndex = 0;

  for (let i = 0; i < 52; i++) {
    if (orderedWeeks[i] === null && remainingIndex < remainingFiles.length) {
      orderedWeeks[i] = remainingFiles[remainingIndex];
      remainingIndex++;
    }
  }

  return orderedWeeks.filter(w => w !== null);
}

// Build the ordered week list
const weekOrder = buildWeekOrder();
const selectedWeeks = weekOrder.slice(startWeek - 1, endWeek);

function formatMonthDay(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatWeekRange(startDate, endDate) {
  const startMonth = startDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const endMonth = endDate.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const startDay = startDate.getUTCDate();
  const endDay = endDate.getUTCDate();

  if (startMonth === endMonth) {
    return `${startMonth} ${startDay}-${endDay}`;
  }

  return `${startMonth} ${startDay}-${endMonth} ${endDay}`;
}

function formatDayHeading(date) {
  const weekday = date.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  return `${weekday}, ${formatMonthDay(date)}`;
}

function dateFromDayNumber(dayNumber) {
  return new Date(dayNumber * MS_PER_DAY);
}

// Compile selected weeks into one document
const compiledContent = selectedWeeks.map((filename, index) => {
  const filePath = path.join(weeksDir, filename + '.md');
  let content = fs.readFileSync(filePath, 'utf-8').trim();
  const weekIndex = startWeek - 1 + index;

  const startDay = toUtcDayNumber(config.startDate);
  const weekStartDay = startDay + (weekIndex * 7);
  const weekStartDate = dateFromDayNumber(weekStartDay);
  const weekEndDate = dateFromDayNumber(weekStartDay + 6);
  const dateRange = formatWeekRange(weekStartDate, weekEndDate);

  // Insert the date range into the week heading (## Title -> ## Title (Jan 3-9))
  content = content.replace(/^(## .+?)(\s*)$/m, `$1 (${dateRange})$2`);

  content = content.replace(
    /^### Day (\d+)\s*\n+((?:>.*\n+)*)\s*(\[Read [^\]]+\]\([^)]+\))\s*$/gm,
    (_, dayNumber, quoteBlock, readLink) => {
      const dayOffset = parseInt(dayNumber, 10) - 1;
      const dayDate = dateFromDayNumber(weekStartDay + dayOffset);
      return `### ${formatDayHeading(dayDate)} - ${readLink}\n\n${quoteBlock.trim()}\n`;
    }
  );

  return content;
}).join('\n\n');

const rangeLabel = isFullYear ? '' : ` | Weeks: ${startWeek}-${endWeek}`;
const regenerateCmd = isFullYear
  ? 'node compile-weeks.js'
  : `node compile-weeks.js --weeks ${startWeek}-${endWeek}`;

// Add header with config info (as a comment at the top)
const header = `<!-- Bible Reading Plan ${config.startDate.slice(0, 4)}${rangeLabel} | Start: ${config.startDate} | Regenerate: ${regenerateCmd} (also builds ${outputBase}.pdf) -->\n\n`;

// Write the compiled document
fs.writeFileSync(outputFile, header + compiledContent + '\n');

console.log(`\n✓ Compiled ${selectedWeeks.length} weeks into ${outputFile}`);
console.log(`  Start date: ${config.startDate}`);
console.log(`  Week range: ${startWeek}-${endWeek}`);
console.log(`  Anchored weeks: ${Object.keys(config.anchors || {}).length}`);

const pdfScript = path.join(__dirname, 'generate-pdf.js');
const pdfResult = spawnSync(process.execPath, [pdfScript, outputFile], { stdio: 'inherit' });
if (pdfResult.status !== 0) {
  console.warn(`⚠ PDF generation skipped or failed. Run: node generate-pdf.js ${outputFile}`);
}
