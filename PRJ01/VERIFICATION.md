# Weather project verification

Audited on December 4, 2026 (Asia/Tehran). All eight pages of `ie-midterm-weather.pdf`, including its examples, table, footnotes, implementation rules, and deployment instructions, were read initially and reread during the final audit.

Application revision tested: `f44d911b8be0966c93465523f2d0c0ddf85012a3`. The final delivery commit adds this report; its full hash is provided in the delivery message and can be retrieved with `git log -1 --format=%H -- PRJ01/VERIFICATION.md`.

The three application files are at the existing repository root: `index.html`, `style.css`, and `script.js`. No application dependencies, backend, build system, or extra repository were introduced. Existing course assignments and untracked source documents were preserved.

| Mandatory requirement | Status | Verification |
| --- | --- | --- |
| Vanilla HTML/CSS/JavaScript; three named files; external styles/scripts | PASS | Source audit and browser DOM check; no frameworks or inline CSS/JavaScript. |
| Persian interface and RTL | PASS | `lang="fa"`, `dir="rtl"`; desktop/mobile visual review. |
| CSS block comments; a comment for every JavaScript function; no Finglish | PASS | Source review plus comment checks on all 29 JavaScript functions. |
| Geocoding GET, `count=5`, `language=fa` | PASS | Browser request assertions and real HTTP 200 responses. |
| Persian and English city searches | PASS | `Tabriz` and `تبریز` tested locally and on the published site against the real service. |
| Button and Enter; no page reload | PASS | Both submission paths exercised; navigation count remained zero. |
| Empty/whitespace input makes no request | PASS | Request counts remained zero; inline validation appeared. |
| Missing/empty results | PASS | Both cases displayed exactly `شهری با این نام پیدا نشد`. |
| Multiple-result selection; city/province/country | PASS | No forecast request before selection; full labels and selected coordinates checked. |
| Single result selects automatically | PASS | Forecast loaded with no intermediate choice. |
| Required forecast fields, `timezone=auto`, seven days | PASS | Actual request parameters and parallel daily arrays checked. |
| Current city/country, temperature, feels-like, humidity, wind, correct units | PASS | All displayed readings compared with response values; Celsius and km/h requested explicitly. |
| Persian weather description and symbol | PASS | Current and daily cards use the shared weather-code function. |
| CSS class follows `is_day` | PASS | Day/night backgrounds differed; no inline colors; clear-night moon checked. |
| Seven forecast cards, Persian weekdays, first card `امروز` | PASS | All seven labels, min/max temperatures, and precipitation probabilities asserted. |
| Complete WMO table and unknown fallback | PASS | All 28 codes tested; unknown codes displayed `نامشخص` in current and daily cards. |
| Seven cards in one row on wide screens | PASS | One row measured at 900px and 1280px. |
| Cards stack below 600px, without horizontal overflow | PASS | 320px, 390px, and 599px measured; exact 600px breakpoint also checked. |
| Coordinate-based localStorage weather cache with timestamp | PASS | Persian/English queries shared `weather:38.08,46.2919`; cache survived reload. |
| Strict 30-minute expiration and cache replacement | PASS | Fixed-clock checks at 29:59.999 and exactly 30:00.000; expired data refreshed. |
| Cached-data source and age in minutes | PASS | Fresh, cached, and 31-minute-old fallback labels checked. |
| Disabled search while waiting; no duplicate requests | PASS | Forced repeated form submissions during both API stages produced one request per stage. |
| Inline messages; no `alert()` | PASS | Validation, progress, and errors tested; source scan found no alert calls. |
| Real services in final version | PASS | Both production endpoints returned HTTP 200 from the published page. |
| Public existing repository, root index, Pages from main/root | PASS | GitHub API confirmed public visibility and Pages source `main` / `/`; successful build and HTTPS 200. |
| Text file containing repository and website URLs | PASS | `PRJ01/submission.txt` contains both URLs. |
| Temporary sample JSON / extended-outage email | NOT APPLICABLE | Real APIs were available; no qualifying extended outage was observed. No sample-data path is deployed and no email was sent. |

| Bonus requirement | Status | Verification |
| --- | --- | --- |
| Network/API errors and stale weather fallback | PASS | Forecast/geocoding HTTP errors, rejected fetches, invalid JSON, and timeout tested. Same-city stale weather retains its age and outdated label; another city's cache is never substituted. Chrome offline mode was also exercised on the published site. |
| Celsius/Fahrenheit toggle without requests; saved preference | PASS | Numeric conversion checked for current, feels-like, and all 14 daily min/max values. Request counts did not change; round-trip conversion and reload persistence passed. |
| Five recently viewed cities below the form; no repeated geocoding | PASS | Six visits left the newest five; order, coordinate deduplication, and persistence checked. Fresh and expired recent-city entries bypassed geocoding; expired entries requested new weather only. |

Testing used Playwright with installed Chrome `155.0.8059.84`. The final edge-case suite passed **24/24 groups**, supplemented by targeted cache and bonus suites and real-API browser checks locally and on GitHub Pages. Mock responses and fixed clocks covered deterministic failures and expiration boundaries; the published-page test additionally used Chrome's actual offline mode. Test scripts, downloaded responses, packages, screenshots, and logs remained under `/tmp` and were not committed.

Additional successful checks covered malformed city coordinates, incomplete/null weather fields, malformed dates, corrupt JSON in storage, future cache timestamps, invalid saved preferences, unavailable localStorage, literal rendering of API text, and timeout recovery. `node --check script.js` and `git diff --check` passed. Normal online use produced zero browser console errors and zero uncaught JavaScript exceptions. The intentional offline test produced the expected `ERR_INTERNET_DISCONNECTED` resource error, with a readable message and stale-data fallback in the page.

Two reproducible issues were found and fixed:

- A long unbroken city name overflowed a recent-city button at 320px. Width limits and text wrapping fixed it; the edge suite then passed all 24 groups.
- Chrome requested a missing favicon and reported a 404. An empty data favicon removed the request without adding an asset file; the real-API console check then passed.

Desktop and mobile screenshots were visually inspected. The published HTML matched the local root HTML byte for byte. GitHub Pages completed the application build successfully; search, current/forecast data, cache, units, reload behavior, and mobile layout were verified on the public URL.

Verification limits: browser testing used Chrome; Firefox and Safari were not tested. Saving preferences/cache requires the browser to permit localStorage; blocked-storage behavior was tested and remains usable with an on-page warning. The requested December 4, 2026, 22:00 Asia/Tehran working deadline is separate from the PDF's original three-day submission window; this report does not assert an official extension. The supplied PDF and repository instructions contained no additional AI-use policy; external course policy was not independently available.

Repository: https://github.com/KLX1899/IE-Fall26

Website: https://klx1899.github.io/IE-Fall26/

Submission file: `PRJ01/submission.txt`.
