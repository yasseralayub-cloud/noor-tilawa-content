\# Noor Al-Tilawa Hadith API



Cloudflare Worker that securely proxies hadith requests to SunnahSource.



\## Endpoints



\- GET /health — service health and supported book count.

\- GET /api/hadith?book=bukhari\&page=1 — retrieve a page.

\- GET /api/hadith?book=bukhari\&number=1 — retrieve a hadith by number.



Provide either page or number, not both.



\## Supported books



The Worker supports 18 book identifiers:



bukhari, muslim, abudawud, tirmidhi, nasai, ibnmajah, malik, ahmad, riyadussalihin, adab, bulugh, mishkat, shamail, hisn, nawawi40, qudsi40, shahwaliullah40, virtues.



\## Cloudflare secrets



Configure these secrets in Cloudflare. Never commit their values to GitHub.



HADITH\_KEY\_BUKHARI

HADITH\_KEY\_MUSLIM

HADITH\_KEY\_ABUDAWUD

HADITH\_KEY\_TIRMIDHI

HADITH\_KEY\_NASAI

HADITH\_KEY\_IBNMAJAH

HADITH\_KEY\_MALIK

HADITH\_KEY\_AHMAD

HADITH\_KEY\_RIYADUSSALIHIN

HADITH\_KEY\_ADAB

HADITH\_KEY\_BULUGH

HADITH\_KEY\_MISHKAT

HADITH\_KEY\_SHAMAIL

HADITH\_KEY\_HISN

HADITH\_KEY\_NAWAWI40

HADITH\_KEY\_QUDSI40

HADITH\_KEY\_SHAHWALIULLAH40

HADITH\_KEY\_VIRTUES



\## Local development



Run locally with:



npx wrangler dev



Use .dev.vars for local secrets. This file is excluded from Git.



\## Deployment



Verify source permissions and configure all required Cloudflare secrets before deployment.



Do not deploy without explicit review and approval.

