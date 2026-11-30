import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data", "hadith");
const MANIFEST_PATH = path.join(DATA_DIR, "manifest.json");
const API_BASE = (process.env.HADITH_API_BASE_URL || "https://noor-hadith-api.yasseralayub.workers.dev").replace(/\/$/, "");
const DELAY_MS = Number(process.env.REQUEST_DELAY_MS || 5000);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function validPage(data, slug, page, book) {
  return data &&
    data.book?.slug === slug &&
    Number(data.page) === page &&
    Number(data.total) === book.hadithCount &&
    Number(data.totalPages) === book.totalPages &&
    Array.isArray(data.hadiths) &&
    data.hadiths.length > 0;
}

async function readJson(file) {
  try {
    const content = await fs.readFile(file, "utf8");
    return JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch {
    return null;
  }
}

function getBatchCount(totalPages) {
  if (totalPages <= 10) return 1;
  if (totalPages <= 50) return 2;
  return 3;
}

function getBatchRange(totalPages, batchIndex, batchCount) {
  const start = Math.floor(batchIndex * totalPages / batchCount) + 1;
  const end = Math.floor((batchIndex + 1) * totalPages / batchCount);
  return { start, end };
}

async function fetchPage(slug, page, book) {
  const url = `${API_BASE}/api/hadith?book=${encodeURIComponent(slug)}&page=${page}`;

  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(60000)
  });

  if (response.status === 429) {
    console.log(`HTTP 429 for ${slug} page ${page}. Stopping this run safely.`);
    return null;
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${slug} page ${page}`);
  }

  const data = await response.json();

  if (!validPage(data, slug, page, book)) {
    throw new Error(`Invalid or incomplete response for ${slug} page ${page}`);
  }

  return data;
}

async function main() {
  const rawManifest = await fs.readFile(MANIFEST_PATH, "utf8");
  const manifest = JSON.parse(rawManifest.replace(/^\uFEFF/, ""));

  if (!Array.isArray(manifest.books) || manifest.books.length !== 18) {
    throw new Error("Manifest must contain exactly 18 books.");
  }

  let downloadedThisRun = 0;
  let validPages = 0;
  let selectedBatch = null;
  let stoppedByRateLimit = false;

  for (const book of [...manifest.books].sort((a, b) => a.totalPages - b.totalPages)) {
    const batchCount = getBatchCount(book.totalPages);
    const bookDir = path.join(DATA_DIR, "books", book.slug);
    await fs.mkdir(bookDir, { recursive: true });

    for (let batch = 0; batch < batchCount; batch++) {
      const { start, end } = getBatchRange(book.totalPages, batch, batchCount);
      let missing = [];

      for (let page = start; page <= end; page++) {
        const file = path.join(bookDir, `page-${String(page).padStart(3, "0")}.json`);
        const existing = await readJson(file);

        if (validPage(existing, book.slug, page, book)) {
          validPages++;
        } else {
          missing.push({ page, file });
        }
      }

      if (missing.length === 0) continue;

      selectedBatch = { book, batch, batchCount, start, end, missing };
      break;
    }

    if (selectedBatch) break;
  }

  if (!selectedBatch) {
    console.log("All hadith pages are downloaded and validated.");
    return;
  }

  const { book, batch, batchCount, start, end, missing } = selectedBatch;

  console.log(`Selected book: ${book.slug}`);
  console.log(`Batch ${batch + 1}/${batchCount}: pages ${start}-${end}`);
  console.log(`Missing pages in this batch: ${missing.length}`);

  for (const item of missing) {
    if (downloadedThisRun > 0) await sleep(DELAY_MS);

    console.log(`Downloading ${book.slug}: page ${item.page}/${book.totalPages}`);

    const data = await fetchPage(book.slug, item.page, book);

    if (!data) {
      stoppedByRateLimit = true;
      break;
    }

    const temporaryFile = `${item.file}.tmp`;
    await fs.writeFile(temporaryFile, JSON.stringify(data, null, 2) + "\n", "utf8");
    await fs.rename(temporaryFile, item.file);

    downloadedThisRun++;
    console.log(`Saved ${book.slug} page ${item.page}.`);
  }

  console.log("");
  console.log(`Pages downloaded this run: ${downloadedThisRun}`);
  console.log(`Batch: ${batch + 1}/${batchCount} (${book.slug})`);
  console.log(stoppedByRateLimit
    ? "Stopped safely because the API returned HTTP 429. Run again later to resume."
    : "Batch processing finished. Run synchronization again for the next batch.");
}

main().catch(error => {
  console.error("Hadith synchronization stopped:", error.message);
  process.exitCode = 1;
});

