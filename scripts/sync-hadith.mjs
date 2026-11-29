import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "data", "hadith");
const MANIFEST_PATH = path.join(DATA_DIR, "manifest.json");
const API_BASE = (process.env.HADITH_API_BASE_URL || "https://noor-hadith-api.yasseralayub.workers.dev").replace(/\/$/, "");
const MAX_PAGES = Number(process.env.MAX_PAGES_PER_RUN || 1);
const DELAY_MS = Number(process.env.REQUEST_DELAY_MS || 5000);
const MAX_RETRIES = 1;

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

async function fetchPage(slug, page, book) {
  const url = `${API_BASE}/api/hadith?book=${encodeURIComponent(slug)}&page=${page}`;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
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
    } catch (error) {
      if (attempt === MAX_RETRIES) throw error;

      if (String(error.message).includes("HTTP 429: retry limit")) {
        throw error;
      }

      const wait = Math.min(15000 * (2 ** (attempt - 1)), 240000);
      console.log(`Request failed: ${error.message}. Retrying in ${Math.round(wait / 1000)} seconds (${attempt + 1}/${MAX_RETRIES})...`);
      await sleep(wait);
    }
  }
}

async function main() {
  const rawManifest = await fs.readFile(MANIFEST_PATH, "utf8");
  const manifest = JSON.parse(rawManifest.replace(/^\uFEFF/, ""));

  if (!Array.isArray(manifest.books) || manifest.books.length !== 18) {
    throw new Error("Manifest must contain exactly 18 books.");
  }

  if (!Number.isInteger(MAX_PAGES) || MAX_PAGES < 1) {
    throw new Error("MAX_PAGES_PER_RUN must be a positive integer.");
  }

  let downloadedThisRun = 0;
  let completedPages = 0;
  let totalPages = 0;

  syncLoop: for (const book of manifest.books) {
    const bookDir = path.join(DATA_DIR, "books", book.slug);
    await fs.mkdir(bookDir, { recursive: true });

    for (let page = 1; page <= book.totalPages; page++) {
      totalPages++;

      const file = path.join(bookDir, `page-${String(page).padStart(3, "0")}.json`);
      const existing = await readJson(file);

      if (validPage(existing, book.slug, page, book)) {
        completedPages++;
        continue;
      }

      if (downloadedThisRun >= MAX_PAGES) continue;

      if (downloadedThisRun > 0) await sleep(DELAY_MS);

      console.log(`Downloading ${book.slug}: page ${page}/${book.totalPages}`);

      const data = await fetchPage(book.slug, page, book);
      if (!data) break syncLoop;
      const temporaryFile = `${file}.tmp`;

      await fs.writeFile(temporaryFile, JSON.stringify(data, null, 2) + "\n", "utf8");
      await fs.rename(temporaryFile, file);

      downloadedThisRun++;
      completedPages++;

      console.log(`Saved ${book.slug} page ${page}. Progress: ${completedPages}/${manifest.totalPages}`);
    }
  }

  console.log("");
  console.log(`Pages downloaded this run: ${downloadedThisRun}`);
  console.log(`Valid pages currently saved: ${completedPages}`);
  console.log(`Expected total pages: ${manifest.totalPages}`);

  if (completedPages === manifest.totalPages) {
    console.log("All hadith pages are downloaded and validated.");
  } else {
    console.log("More pages remain. Run the synchronization again to resume.");
  }
}

main().catch(error => {
  console.error("Hadith synchronization stopped:", error.message);
  process.exitCode = 1;
});



