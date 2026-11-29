const API_BASE = "https://sunnahsource.org/hadithapis/api/";

const BOOK_KEYS = {
  bukhari: "HADITH_KEY_BUKHARI",
  muslim: "HADITH_KEY_MUSLIM",
  abudawud: "HADITH_KEY_ABUDAWUD",
  tirmidhi: "HADITH_KEY_TIRMIDHI",
  nasai: "HADITH_KEY_NASAI",
  ibnmajah: "HADITH_KEY_IBNMAJAH",
  malik: "HADITH_KEY_MALIK",
  ahmad: "HADITH_KEY_AHMAD",
  riyadussalihin: "HADITH_KEY_RIYADUSSALIHIN",
  adab: "HADITH_KEY_ADAB",
  bulugh: "HADITH_KEY_BULUGH",
  mishkat: "HADITH_KEY_MISHKAT",
  shamail: "HADITH_KEY_SHAMAIL",
  hisn: "HADITH_KEY_HISN",
  nawawi40: "HADITH_KEY_NAWAWI40",
  qudsi40: "HADITH_KEY_QUDSI40",
  shahwaliullah40: "HADITH_KEY_SHAHWALIULLAH40",
  virtues: "HADITH_KEY_VIRTUES"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (request.method !== "GET") {
      return json({ error: "Method not allowed" }, 405);
    }

    if (url.pathname === "/health") {
      return json({
        status: "ok",
        service: "Noor Al-Tilawa Hadith API",
        books: Object.keys(BOOK_KEYS).length
      });
    }

    if (url.pathname !== "/api/hadith") {
      return json({ error: "Endpoint not found" }, 404);
    }

    const book = (url.searchParams.get("book") || "").toLowerCase();
    const number = url.searchParams.get("number");
    const page = url.searchParams.get("page");

    if (!Object.hasOwn(BOOK_KEYS, book)) {
      return json({ error: "Unknown book" }, 400);
    }

    if ((number && page) || (!number && !page)) {
      return json({
        error: "Provide either number or page, not both"
      }, 400);
    }

    const value = number || page;

    if (!/^[1-9]\d{0,8}$/.test(value)) {
      return json({ error: "Invalid number or page" }, 400);
    }

    const apiKey = env[BOOK_KEYS[book]];

    if (!apiKey) {
      return json({ error: "Book API key is not configured" }, 503);
    }

    const upstreamUrl = new URL(API_BASE);
    upstreamUrl.searchParams.set("book", book);
    upstreamUrl.searchParams.set(number ? "number" : "page", value);

    try {
      const upstream = await fetch(upstreamUrl.toString(), {
        method: "GET",
        headers: {
          "X-API-Key": apiKey,
          "Accept": "application/json"
        }
      });

      const body = await upstream.text();

      return new Response(body, {
        status: upstream.status,
        headers: {
          "Content-Type":
            upstream.headers.get("Content-Type") ||
            "application/json; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store"
        }
      });
    } catch (error) {
      console.error("Hadith provider request failed:", error);

      return json({
        error: "Unable to retrieve hadith data"
      }, 502);
    }
  }
};
