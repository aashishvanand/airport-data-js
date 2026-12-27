# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).


## [4.2.0] - 2026-12-23

### 🆕 New Features

- **Optional dataset preloading** ([#248](https://github.com/aashishvanand/airport-data-js/issues/248)). Call `preload()` or its alias `warmUp()` before the first query in the full or lite bundle. `isDataLoaded()` reports whether the rows are ready.
- **Added `convertAirportTime(fromCode, toCode, date)`** ([#262](https://github.com/aashishvanand/airport-data-js/issues/262)), with a matching tool definition. It shows one instant in the local time of two airports, with the difference in hours.
- **Added `findNearestAirports(lat, lon, options)`** ([#260](https://github.com/aashishvanand/airport-data-js/issues/260)), combining optional `radiusKm`, `limit`, and any `AirportFilters` criteria in one nearest-first query (defaulting to 10 results when `radiusKm` is omitted, or all matches within `radiusKm` when specified).
- **Added `distanceAndBearing()`, `getRouteGeoJSON()` and `airportsToGeoJSON()`** ([#261](https://github.com/aashishvanand/airport-data-js/issues/261)). `distanceAndBearing(from, to)` returns the great-circle distance with the bearings on departure and arrival, and has a tool definition. The other two export routes, as great-circle lines cut at the antimeridian, and airports for mapping libraries.
- **Added `getDatasetInfo()`** ([#257](https://github.com/aashishvanand/airport-data-js/issues/257)), exposing generation timestamp, data sources, SHA-256 hash, schema version, timezone-data version, dataset variant (`full` / `lite`), and record counts. Payload metadata is embedded by `scripts/compress_json.ts` and retained after decompression.
- **Search in local scripts** ([#259](https://github.com/aashishvanand/airport-data-js/issues/259)). `search`, `getAutocompleteSuggestions`, `searchByName` and `getAirportsByCity` accept names such as `東京`, `Москва`, `دبي` and `羽田空港`: 160 major cities, and 346 airports whose local names come from OurAirports. Queries in other scripts no longer throw; an unknown name returns `[]`. `npm run refresh:local-names` updates the airport names.
- **`executeTool` is now generically typed** ([#256](https://github.com/aashishvanand/airport-data-js/issues/256)): calling `executeTool` with a known tool-name literal infers both its argument shape (`ToolArgsMap`) and resolved return type (`ToolResultMap`) instead of `Promise<unknown>`. Exports `ToolName`, `ToolArgsMap`, and `ToolResultMap`. Wrong arguments for a known name are now compile errors; names typed as plain `string` still take any arguments and return `Promise<unknown>`.
- **Added `getAirportByFaaCode()` and `getAirportByAnyCode()` with matching tool definitions** ([#258](https://github.com/aashishvanand/airport-data-js/issues/258)). `getAirportByAnyCode` documents lookup precedence: 4-character codes check ICAO; 3-character codes check IATA first (letters only), then FAA location identifier.
- **Added `airport-data-js/runways`** ([#263](https://github.com/aashishvanand/airport-data-js/issues/263)). `getRunways(code)` returns the length, width, surface, lighting, designators and closed status of 18,339 runways at 13,683 airports. It is a separate import with its own data, so the other bundles do not grow. `npm run refresh:runways` updates it.
- **Typed errors** ([#254](https://github.com/aashishvanand/airport-data-js/issues/254)). `AirportNotFoundError` (`code: 'AIRPORT_NOT_FOUND'`, with the `codes` that did not match) and `ValidationError` (`code: 'INVALID_ARGUMENT'`) replace plain `Error`. Both extend `Error` and the messages are unchanged; `error.name` and `String(error)` now show the class name.

### ⚠️ Deprecations

- **Not-found results become consistent in v5** ([#254](https://github.com/aashishvanand/airport-data-js/issues/254)). Nothing changes in v4 by default, but the affected functions log one deprecation warning each when they give a result that will change. Call `setFutureFlags({ v5_notFound: true })` to switch now, or `false` to hide the warnings.
  - `calculateDistance`, `distanceAndBearing`, `getUtcOffset`, `getLocalTime`, `convertAirportTime`, `formatAirportTime` and `getAirportLinks` return `null` for an unknown airport; in v5 they throw `AirportNotFoundError`.
  - `getAirportByCountryCode`, `getAirportByContinent` and `getLargestAirportsByContinent` throw when nothing matches; in v5 they return `[]`.

### 🔒 Security

- **`executeTool` only dispatches its own tools.** `executeTool('constructor', {})`, `'toString'`, `'__proto__'` and other inherited names used to resolve to `Object.prototype` members; they now throw `Unknown tool`.
- **`executeTool` validates arguments at runtime** against the tool's JSON Schema before calling the library: required fields, types (finite numbers, integers), enums, ranges, string length, patterns, and array items and sizes. Errors read `Invalid arguments for <tool>: …`. Arguments the schema doesn't declare are not checked and behave as before (e.g. `findAirports({city: 'London'})` still works). Declared arguments that are out of range now fail instead of being passed on: for example a 1-character `search` query, `limit: 1.5`, `lat: 91`, or an unknown `type` or `continent`.
- **OurAirports refresh script hardened** ([#244](https://github.com/aashishvanand/airport-data-js/issues/244)): `scripts/refresh_ourairports.ts` now caps downloaded response bytes (50 MiB), disables automatic redirects to reject non-HTTPS or unexpected-host redirects, validates and normalizes URLs with `new URL()` (rejecting credentials and control/whitespace characters), and checks anomaly thresholds for bulk record additions/removals, coordinate shifts, and URL host changes (override with `--allow-anomalies`).

### 🚀 Performance

- **Loading both the CommonJS and ES module builds in one Node process no longer doubles the data in memory** ([#250](https://github.com/aashishvanand/airport-data-js/issues/250)). Both builds share one set of decompressed rows; the full and lite datasets stay separate.
- **`findNearestAirport` reuses the latitude-sorted index** built for nearby searches instead of scanning every airport when no filters are given. Results are unchanged; airports outside the latitude band around the best match so far are skipped. The benchmark script now measures nearest-airport lookups so dataset growth stays visible.
- **`search` and `getAutocompleteSuggestions` look up candidate airports in an index** ([#249](https://github.com/aashishvanand/airport-data-js/issues/249)) instead of checking all 18,765. Typical searches take well under 1 ms instead of 2-13 ms. Results and ranking are unchanged. Typos are only looked for when there is room left in the results, and searches narrowed to a small country or type check just those airports.
- **Repeated time functions are faster** ([#251](https://github.com/aashishvanand/airport-data-js/issues/251)). `getLocalTime` takes about 6 µs instead of 21 µs for a zone it has seen, and `formatAirportTime` about 1.5 µs instead of 28 µs for the same options. Formatters and yearly offsets are kept in caches of limited size. `getAirportCount` counts matches without building an array, and city lookups reuse the importance scores computed for `search`.

### 🐛 Fixes

- **Tool schemas match the API better:** `search` now lists `types` and `fuzzy`. `findAirports`, `findNearestAirport` and `getAirportCount` share one filter set (`country_code`, `continent`, `type`, `has_scheduled_service`, `min_runway_ft`, `time`, `city_code`).
- **Filter objects are checked before use:** `getAirportCount([])`, `getAirportCount(null)` and `findNearestAirport(lat, lon, [])` throw `Invalid filters` instead of returning the total, ignoring the array, or a raw `TypeError`.
- **`getAirportsByCity` rejects names over 100 characters.**
- **Tool schemas and `executeTool` dispatch metadata are generated from a single source (`TOOL_SPECS` in `src/tools.ts`)** ([#255](https://github.com/aashishvanand/airport-data-js/issues/255)), removing hand-written argument mapping in `src/execute.ts` and sharing `TOOL_FILTER_KEYS`. `airportTools` remains pure JSON Schema with no dispatch properties.
- **Cleared foreign ICAO codes, ICAO-derived tracker URLs, and bogus elevations on 13 Dutch rail/bus station records** (`QAR`, `QNQ`, `QPT`, `QYC`, `QYE`, `QYH`, `QYI`, `QYL`, `QYM`, `QYP`, `QYT`, `QYV`, `QYZ`) ([#270](https://github.com/aashishvanand/airport-data-js/issues/270)). Added country ICAO prefix validation (starting with `NL` → `EH` and an allow-list) to `scripts/check_duplicates.ts`.
- **`getLocalTime().isDst` handles years when a zone's standard offset changes partway through** ([#240](https://github.com/aashishvanand/airport-data-js/issues/240)). Almaty (Jan–Feb 2024), Juba (Jan 2021), and São Tomé (2018) no longer report as DST, and Grand Turk (2018) correctly marks summer `-04:00` (EDT) as DST and winter `-05:00` (EST) / Jan–Mar `-04:00` (AST) as standard. Morocco's Ramadan shift remains DST and Moscow after October 2014 remains standard.
- **Distances between exactly opposite points are no longer `NaN`** because of rounding.
- **Bishkek (BSZ) has a city code again.** `city_code` was empty after the airport's code changed from `FRU`; it is now `BSZ`, and a data refresh keeps it.

### 🗃️ Data

- **OurAirports refresh** ([#272](https://github.com/aashishvanand/airport-data-js/issues/272)): added Zaozhuang Yiyun Airport (`ZZH`/`ZSZF`), which opened in December 2026; updated 11 city names and 10 elevations.
- **Runway lengths corrected** ([#294](https://github.com/aashishvanand/airport-data-js/issues/294)). `runway_length` was only set when an airport was added, so some values were in metres (Istanbul IST had 4,100 ft; it is 13,451), cut short (Buffalo BUF had 15 ft; it is 8,829) or from before a runway was extended. Each airport now takes its longest open runway in OurAirports: 3,340 corrected, 3,905 filled in, and 6 helipad-sized or impossible values cleared. Where OurAirports has no usable length, the current value stays. For 14 airports where OurAirports looks wrong, such as Valencia VLC (10,548 ft) and Malta MLA (11,627 ft), the length comes from Wikipedia, also in `getRunways()`.
  - Results that use runway length change: `min_runway_ft` filters, `getLargestAirportsByContinent`, average runway lengths, and the order of some `search` and autocomplete results. For example, `search('Paris')` now starts with CDG instead of ORY.
  - The data refresh keeps the lengths up to date, and `npm run check:duplicates` fails on lengths outside 300 to 16,500 ft (heliports can be shorter).

## [4.1.2] - 2026-12-04

### 🐛 Fixes

- **Elevations corrected for about 9,600 airports** ([#8](https://github.com/aashishvanand/airport-data-js/issues/8)). Many `elevation_ft` values were wrong, some by thousands of feet (Key West EYW had 19,371 ft; it is 3). Each airport now takes the OurAirports value when a record with its code lies within 10 km: 5,971 corrected, 3,681 filled in, and 3 impossible values cleared. Seven airports where OurAirports is wrong too are overridden from Wikipedia: Zhangjiajie DYG (712 ft), Mianyang MIG (1,703 ft) and Delingha HXD (9,380 ft), where it stores the runway length; Chongqing Xiannüshan CQW (5,730 ft), Huatugou HTT (9,662 ft) and Camooweal CML (780 ft), where it stores metres; and Panzhihua PZI (6,483 ft). No airport is now above 14,600 ft; Daocheng DCY, the highest in the world, is 14,472 ft.
- **Fuzzy search matches typos in multi-word names.** Only single-word queries were compared with the words of airport names, so `search('John F Kenedy')` and `search('Charles de Gaule')` returned nothing. Now every query word must match a different word of the name, as a prefix or within its own typo budget (1 edit from 4 letters, 2 from 8), and the edits must add up to no more than the whole query's budget. `search('kenedy john')` finds JFK; `search('john john kenedy')` does not, because JFK's name has one "john".
- **Each query word needs its own name word in exact matches too**: `search('john john kennedy')` no longer returns JFK.
- **A closer name match decides the fuzzy score.** A typo query that was close enough to the city was never compared with the name, so `search('sa josee')` scored SJC on its city ("San Jose", 2 edits) instead of its name ("San" + "Jose", 1 edit) and ranked it below SJE, SJP and GSJ. SJC now comes first.
- **Retired time zone spellings renamed**: `America/Godthab` (56 airports) → `America/Nuuk` and `Europe/Kiev` (3) → `Europe/Kyiv`, the two in the data from the tz database's list of alternate names for the same location. Zones IANA merged into others, such as `America/Yellowknife`, keep their own name. Offsets are unchanged.
- **`getAirportsByTimezone` and `findAirports({ time })` accept retired spellings**: `'Europe/Kiev'` returns the same airports as `'Europe/Kyiv'`, and `'America/Godthab'` the same as `'America/Nuuk'`. Surrounding whitespace is ignored, and a blank name throws.
- **City names**: Cam Ranh CXR is in Nha Trang (was `Nha Trang/nha Trang aiurportCam Ranh`) and Enugu ENU in Enugu (was `Enegu`). Both come from OurAirports and are now overridden on refresh.
- **Izmir**: `getAirportsByCity('Izmir')` and `search('izmir')` find both airports of the metro area, ADB and IGL.
- **`getLocalTime().isDst` is false after a permanent offset change.** Moscow after October 2014, Turkey after September 2016 and Morocco after October 2026 read as DST, because that year's January and July offsets agreed with each other but not with the new one. Real summer time is unchanged, including Turkey's in summer 2016 and Morocco's Ramadan shift.
- **`search`'s `types` filter ignores surrounding whitespace**, as its validation already did: `types: [' LARGE_AIRPORT ']` used to return nothing.

### 🔧 Tooling

- The weekly OurAirports refresh sets `elevation_ft` on every matched airport (`scripts/elevation.ts`), so the corrections stay. `npx tsx scripts/fix_elevations.ts` applies the same step on its own.
- `npm run check:duplicates` fails on retired time zone spellings and on elevations outside -1,500 to 14,600 ft.
- The elevation step checks every OurAirports row that shares a code, not only the first, and never copies an impossible value.

### 🔄 Changes

- `searchByName` and `search` errors say a query needs at least 2 **Latin** letters or digits: other scripts are not indexed (accents are ignored).

## [4.1.1] - 2026-11-25

### 🆕 New Features

- **`executeTool(name, args)`** — runs any `airport-data-js/tools` definition against the library, so an LLM tool call can be dispatched in one line instead of a hand-written switch. Exported from the main and `lite` entry points (not from `tools`, which stays small).
- **`Airport.faa_code`** — FAA location identifier for US airports whose FAA code is not a 4-character ICAO code (e.g. ATE → `80F`, BFG → `U07`; set on 87 records). These codes were previously stored in `icao`. Also a new `findAirports` filter.
- **`findNearbyAirports(lat, lon, radiusKm, limit?)`** — results now come back nearest first with a `distance` field (km), and an optional `limit` caps them.
- **`getAirportsByType(type, limit?)`** — optional `limit`.

### 🔄 Changes

- **Codes are case- and whitespace-insensitive.** IATA, ICAO, country, continent and city-code arguments are trimmed and uppercased, so `'lhr'`, `' LHR '` and `'LHR'` are equivalent (lowercase input used to throw). This applies to lookups, `validateIataCode`/`validateIcaoCode`, `findAirports` filters and `search`'s `country_code`.
- **Stricter input validation.** `findAirports`, `findNearestAirport` and `getAirportCount` filters are type-checked: numbers must be finite, `scheduled_service` accepts a boolean or `"TRUE"`/`"FALSE"`, `undefined` values are ignored, and a non-object argument throws. `search` and `formatAirportTime` reject malformed options; `null` is no longer accepted as a date; `getLargestAirportsByContinent` requires an integer `limit`.
- **Search queries** must contain at least 2 letters or digits after normalization. A query like `"!!"` now throws instead of returning `[]`. Letters that Unicode does not decompose are folded too, so `Tromsø`, `Łódź` and `Straße` match.
- **LLM tool schemas** set `additionalProperties: false` and declare `pattern`, `minimum`/`maximum` and `minItems`/`maxItems` constraints, so frameworks can reject bad arguments before the call.
- **Faster and smaller.**
  - The published package is down from 5.6 MB to 3.9 MB unpacked: the CommonJS and ESM builds share one copy of the dataset (`lib/payload.*.js`) instead of embedding four.
  - Node, Bun and Deno decompress with built-in zlib and `Buffer` instead of pako.
  - The compressed payload is released from memory once loaded.
  - Nearby searches binary-search a latitude-sorted index.
  - Search importance scores and continent sorts are cached.
- `package.json` declares `sideEffects` for better tree-shaking, and `license` is now the SPDX identifier `CC-BY-4.0`.
- The browser bundle targets Babel's `defaults` browserslist and no longer bundles `path-browserify`.

### 🐛 Fixes

- **Alexandria, Egypt** — Borg El Arab was renamed Alexandria International Airport and took over the `ALY`/`HEAX` codes; the old El Nouzha record is marked closed. **`HBE` no longer exists**: look it up as `ALY`. Its elevation is corrected from 6,930 ft to 171 ft, and its city code is `ALY`.
- **Codes that are not ICAO codes removed from `icao`** — 87 US records stored a 3-character FAA identifier there (e.g. `80F`); it is now in `faa_code` and `icao` is `""`. Their RadarBox/FlightAware URLs, which used that identifier, are cleared. Vejrø (Denmark) had the invalid `EK_4`, now `""`.
- **Duplicate airports merged** — 13 airports were stored two or three times, usually a stale code next to the current one. Each is now one record with OurAirports' current code and name, keeping the city, Wikipedia link, elevation and runway length from whichever copy had them. **These codes no longer exist**: `MX31` (now `MMGA`, Creel), `1AA0` (`K1A0`, Dallas Bay Sky Park, marked closed), `K8M8` (`88MI`, Eagle II), `1SC6` and `2Q0` (`K2Q0`, Flying W), `SI7F` (`SI4O`), `KI19` (`KGDK`, Greene County/Lewis A. Jackson), `EFJI` (`EFIJ`), `KI43` (`KJRO`, James A Rhodes), `LSKV` (`LZKV`, Kvetoslavov), `KF97` (`TT97`, Seagraves), `UHQO` (`UHPS`, Sobolevo), and FAA identifiers `O48` (`KO48`, Salmon Bar) and `2N4` (`K2N4`, Owasco). Also removed a duplicate Kiskunlacháza (Hungary) record with the invalid ICAO `lhkk` (the `LHKK` record remains).
- **Separate facilities that shared one position** — moved to their own coordinates, with names and types from OurAirports: Chame (MPCM, MPMC), Dillon Field (CZF2, ~135 km from where it was), Grand River Executive (CPP6), and the airport and seaplane base pairs at Carcross (CFA4, CEB7), Orillia (CNJ4, CNV6) and Carey Lake (CNX3, CNJ5). The seaplane bases were typed `medium_airport`; they are now `seaplane_base`, and the three airports are `small_airport`.
- **BSZ** (Bosteri) — Flightradar24 link pointed at `FRU`.
- **Cities** — stray trailing commas removed ("Baker,", "Isla Puná,", "White Springs,"), "Campo Do Meio" → "Campo do Meio", and Zephyr filled in for Dillon Field.
- **HTTPS links** — 1,111 `website`/`wikipedia` links upgraded from `http://` to `https://` on hosts that serve TLS.

### 🔧 Tooling

- **Weekly data refresh opens an issue instead of a PR.** It runs as a dry run and lists new scheduled-service airports (with OurAirports links), IATA codes to set, continent and city changes, and IATA mismatches for review. Airports are only added after review: run the workflow with `mode: apply` and the checked codes in `add` to open a PR. New `refresh:data` flags: `--no-auto-add` (list candidates instead of adding them) and `--json` (counts for automation).
- `refresh:data` keeps the existing city when OurAirports only appends a region ("Balivanich" → "Balivanich, Eilean Siar"), which would break exact city lookups, and strips trailing commas from city names. It also retries downloads with a timeout, refuses a truncated OurAirports export, and skips rows with invalid coordinates, country codes, types or URLs.
- `npm run upgrade:https` (`scripts/upgrade_https.ts`) probes `http://` links and rewrites those whose hosts support HTTPS (dry run by default; `-- --write` saves).
- `npm run build:payload` writes the shared dataset modules; `npm run build` now cleans output directories first.
- `npm run check:duplicates` also validates ICAO format, `faa_code` format and `website`/`wikipedia` URLs, and fails when two records share exact coordinates.
- CI runs typecheck, test typecheck (tests are now `strict`), dataset validation, `npm audit --audit-level=high` and a check that generated `types/` are committed. The release workflow audits at `high` instead of `critical` and creates releases with `gh`. All workflows set job timeouts and checkout with `persist-credentials: false`.

### 📦 Dependencies

- **`pako` is no longer a runtime dependency.** It is bundled into the browser build, so installing the package pulls no dependencies.
- Removed dev dependencies `fs-extra`, `path-browserify` and `@babel/plugin-transform-modules-commonjs`, and `.babelrc`.
- Dev: `@babel/core` 8.1.0 → 8.1.3.
- GitHub Actions: `github/codeql-action` 4.38.3 → 4.39.4, `actions/checkout` pin comment corrected to v7.0.1.

## [4.1.0] - 2026-11-10

### 🆕 New Features

- **City data** — every airport now has `city` (municipality from OurAirports; set on 16,274 records) and `city_code` (IATA city/metro code such as `NYC`, `LON`, `TYO`; set on 9,609 records). Both are `""` when unknown. `findAirports` accepts `city` and `city_code` filters.
- **`search(query, options)`** — unified, ranked search: exact IATA > ICAO > metro code > exact city > city prefix > name prefix > substring > typo-tolerant match, with major scheduled-service airports first. Case- and accent-insensitive (`zurich` finds `Zürich`). An exact city match pulls in the rest of the metro area, so `search('New York')` returns JFK, EWR and LGA. Results include `score` and `matchType`. Options: `limit`, `scheduledOnly`, `types`, `country_code`, `fuzzy`.
- **`getAirportsByCity(city)`** and **`getAirportsByCityCode(cityCode)`** — city and metro-area lookups, major airports first.
- **City aliases** — `search` and `getAirportsByCity` recognize common former and alternative names (Bombay, Bangalore, Peking, Saigon, Kiev, Athens, Brussels, Roma, München, ...).
- **DST-aware time helpers** — `getUtcOffset(code, date?)`, `getLocalTime(code, date?)` and `formatAirportTime(code, { date, locale, ...Intl options })`, built on `Intl.DateTimeFormat` with no new dependencies.
- **ES module builds** — `import` now resolves to `lib/*.mjs` with matching `.d.mts` types, alongside the existing CommonJS build.
- **`airport-data-js/lite`** — same API with a ~540 KB bundle (vs ~1.3 MB): only airports with an IATA code, no `wikipedia`/`website`/tracker URL fields, coordinates rounded to 4 decimals. Also available as `dist/airport-data.lite.min.js`.
- **LLM tools** — `search`, `getAirportsByCity`, `getAirportsByCityCode`, `getUtcOffset`, `getLocalTime` and `formatAirportTime` added to `airport-data-js/tools`.

### 🔄 Changes

- **`getAutocompleteSuggestions`** now uses the `search` ranking (codes, cities, metro codes and names; major airports first) instead of returning the first 10 name/IATA substring matches in dataset order. Partial ICAO codes also match (`EGL` suggests `EGLL`).
- **`searchByName`** is now accent-insensitive.
- **`Airport.utc`** is marked `@deprecated`: it is a July snapshot and is wrong for about half the year in DST regions (8,434 airports on 2026-11-10). Use `getUtcOffset`.
- The bundled dataset is now stored column by column, which cuts the full bundle from ~1.5 MB to ~1.3 MB with no API change.

### 🐛 Fixes

- **`findNearbyAirports`** now finds airports across the ±180° antimeridian. The longitude pre-filter compared raw values, so a search at -179.99° skipped airports at +179.87° (e.g. Taveuni, Fiji) ([#207](https://github.com/aashishvanand/airport-data-js/issues/207)). Searches whose circle contains a pole now cover every longitude, and the longitude bound is exact for large radii.
- **Continents** — 238 records corrected. Each country now has one continent, except countries split by geography: Hawaii is `OC` ([#195](https://github.com/aashishvanand/airport-data-js/issues/195): OGG, BSF, HDH, HIK, WKL, Tern Island); Russia is split at the Urals (60°E; 122 records); Turkey at the Bosphorus (IST is `EU`, SAW is `AS`); Egypt's Sinai is `AS` (SSH, ELT, SKV, ...); Spain's Canary Islands, Ceuta and Melilla are `AF`; Colombia's San Andrés and Providencia are `NA`. Also fixed stray values such as UK railway stations in `NA`, German airports in `SA`/`OC` and US airports in `AS`/`AF`/`SA`/`EU`.
- **QSI, QDY, QSX** (US) — continent, Wikipedia link and elevation had been copied from other airports that share the IATA code (Moshi, Tanzania; New Amsterdam, Guyana; ...). QSI elevation 4,971 → 236 ft, QDY 7,359 → 2,417 ft (renamed "Ryan Field"), QSX 4,128 → 583 ft.
- **ICAO codes from other airports removed**: BYL (`KBYL`, Liberia), LNQ (`KLNQ`, Papua New Guinea), SCA (`KSCA`, Colombia), LIJ (`ZSLI` is Lishui, China) and Lipetsk Air Base (`UUWL` is Luzhki Heliport). Their RadarBox/FlightAware URLs, which used the wrong code, are cleared.
- **Coordinates**: MPT (Maliana, Timor-Leste) moved ~100 km from the sea to the airport; LNQ (Loani) corrected per OurAirports.
- **ANM** (Antsirabato) — city `Antsirabe` → `Antalaha` (the airport is on the northeast coast, 500+ km from Antsirabe).
- **JPN** (Pentagon) — city code `OCW` (Washington, NC) → `WAS`, so it groups with IAD and DCA.
- **BIBA, BIBR, BISF** — Icelandic airports filed under Greenland; country `GL` → `IS`.
- **1Q9 (Mili) and 03N (Utirik)** — Marshall Islands strips filed under `US` with the wrong longitude sign; now `MH`, `Pacific/Majuro`.
- **KKM** (Khok Kathiam) — time zone `"Asia/ Bangkok"` → `"Asia/Bangkok"`.
- **CKQ7** (Vermilion Bay, Ontario) — time zone `"Vermillion Bay"` → `"America/Winnipeg"`; name corrected to "Vermilion Bay Airport".
- **KTKI** (McKinney National) — IATA `QQT` → `DTX` (`QQT` belongs to Qeqertaq Heliport); longitude corrected from -95.59 to -96.59 and elevation from 16,233 ft to 585 ft.
- **SWOO** (Fazenda San Diego, Brazil) — ICAO was the number `2136`; corrected to `SWOO`.
- **HTO** (East Hampton, NY) — the airport existed twice: a stale `HTO`/`KHTO` record and the current one under `JPX`/`KJPX` (`JPX` is the FAA code, not IATA). Merged into one record, `HTO`/`KJPX`.
- **GYB** (Wodgina, Australia) — the code now belongs to the new Port Hedland/Wodgina Airport (`YWGA`), which carried `QBW` (Batemans Bay's code). The old Wodgina strip (`YWDC`) is marked closed.
- **FYG** (Fuyong Ferry Port, Shenzhen) — removed the ICAO `KFYG`, which belongs to Washington Regional Airport, Missouri.

### 🗺️ Data updates

- Added: **FSH** Syekh Hamzah Fansyuri (Indonesia, scheduled service), **BZJ** Bozhou (China, under construction), **DEJ** Tongren Dejiang (China, under construction), **DHH** Barkol Dahe (China), **BQR** Maulana Prins Mandapar Airstrip (Indonesia).
- IATA codes set on existing records, from OurAirports: **LTH** (VVLT, Long Thanh), **QHR** (HAHM, Harar Meda), IMU (WAYG), GXM (WAGA), IAX (WAMS), KUB (WBAK), UCZ (SPIZ), ZLR (SCLN), IZM (LTFB), AIY (SNUI), CHE (EECL), UTE (FABU), AHG (FIMA), FDA (SKFU), DJR (YDAJ).

### 🔧 Tooling

- `scripts/refresh_ourairports.ts` (`npm run refresh:data`) syncs with the latest OurAirports export: adds scheduled-service airports (or any codes passed with `--add`), sets newly assigned IATA codes, fills `city`/`city_code`, and lists IATA mismatches for review. Source records only count as a match within 50 km, so a reused code can't attach another airport's data. It also sets `continent` from the country and location (`scripts/continent.ts`) rather than copying OurAirports' per-airport value, which is inconsistent (e.g. Vladivostok-area airports tagged `EU`).
- New weekly GitHub Action (`data-refresh.yml`) runs the refresh, validates, builds, tests and opens a PR.
- `npm run check:duplicates` now also fails on invalid IANA time zones, malformed `city`/`city_code`, and non-string `iata`/`icao`.
- The npm package now ships only `dist/airport-data.min.js` and `dist/airport-data.lite.min.js` from `dist/`, so stray local build output can't be published.

### 📦 Dependencies

- Runtime: `pako` 3.0.2 → 3.0.3.
- Dev: `vitest` 5.0.2 → 5.1.0, `vite` 8.3.1 → 8.3.5, `webpack` 5.111.1 → 5.112.2, `webpack-cli` 7.2.3 → 7.3.1, `@babel/core` 8.0.6 → 8.1.0, `@babel/preset-env` 8.0.6 → 8.0.7, `@types/node` 26.6.3 → 26.6.6.
- GitHub Actions: `actions/setup-node` 7.0.0 → 7.1.0, `actions/upload-artifact` 7.0.1 → 7.0.2, `ossf/scorecard-action` 2.4.4 → 2.5.0, `github/codeql-action` → 4.38.3.

## [4.0.0] - 2026-09-12

### 💥 Breaking Changes

- **`Airport.latitude` / `longitude`**: `string` → `number`. These fields were always numeric in the underlying data; the type now matches reality.
- **`Airport.utc`**: `string` → `number` (hours, e.g. `8`, `5.5`, `-3.5`). Previously typed as a string but stored as a mix of numbers and empty strings.
- **`Airport.elevation_ft`**: `string` → `number | null`. Empty values are now `null` instead of `""`.
- **`Airport.runway_length`**: `string | undefined` → `number | null`. Empty values are now `null` instead of `""`.
- **Removed `Airport.elevation`** (and the matching `AirportFilters.elevation`) — this field never existed in the actual dataset (only `elevation_ft` does); several internal functions read it anyway and silently no-op'd (see Fixes below).
- **`AirportFilters.utc` / `latitude` / `longitude` / `elevation_ft` / `runway_length`** updated to match the new numeric types above.

Consumers doing `parseFloat(airport.latitude)`, `parseInt(airport.runway_length, 10)`, etc. should drop the parsing — these fields are already numbers (or `null`).

### 🐛 Fixes

- **`has_scheduled_service` filter and `withScheduledService` stats always wrong** — `findAirports({ has_scheduled_service: true })` and `getAirportStatsByCountry`/`getAirportStatsByContinent` compared `scheduled_service` against the string `"yes"`, but the dataset stores `"TRUE"`/`"FALSE"`. The filter never matched and the stat was always `0`. Fixed via a shared `hasScheduledService` helper (also now used internally by `isAirportOperational`).
- **`averageElevation` stat and elevation sort were no-ops** — `getAirportStatsByCountry`/`getAirportStatsByContinent`'s `averageElevation` and `getLargestAirportsByContinent(..., 'elevation')` read a phantom `airport.elevation` field that doesn't exist in the dataset (only `elevation_ft` does), so the average was always `0` and the elevation ranking never actually sorted. Fixed to use `elevation_ft`.
- **Airports on the equator or prime meridian could be silently dropped** — `findNearbyAirports`/`findNearestAirport` used truthy checks (`if (airport.latitude && airport.longitude)`) which treat `0` as missing. Fixed to check the field type instead.
- **Istanbul Airport (`IST`)** — `runway_length` was the string `"4,100"` (thousands separator), which would break numeric parsing; corrected to `4100`.
- **Loon Creek Airport (`CLC4`, Saskatchewan, Canada)** — latitude and longitude were swapped; corrected.
- **Mazamari Airport (`MZA`, Peru)** and **Yongchuan Da'an General Airport (`YGA`, China)** — both had `continent: "US"`, not a valid continent code; corrected to `SA` and `AS` respectively.
- **Edenvale Airport (`CNV8`, Ontario, Canada)** — had a blank `country_code`/`continent`; corrected to `CA`/`NA`.
- **`elevation_ft` corruption on 503 airports** — a stale join with flightradar24's internal airport ID had overwritten `elevation_ft` with that ID instead of the real elevation (e.g. `ABQ` showed `56992` ft instead of `5,355` ft). All 503 affected records restored from OurAirports/live data; 502 of the 503 corrupted values matched flightradar24's ID exactly, confirming the root cause.

### 🗺️ Data updates

- **Nusantara International Airport** (`IVD`/`WALK`) added — Indonesia's new capital-city airport in East Kalimantan.
- 1,190 records with a blank `scheduled_service` normalized to `"FALSE"`.
- 4,266 records with a blank `utc` backfilled from their IANA `time` zone at a fixed July 2024 reference date, matching the DST-snapshot convention already used by the rest of the dataset (e.g. `America/New_York` reads `-4`, not the standard `-5`).
- 8,773 blank `runway_length` and 6,235 blank `elevation_ft` values normalized from `""` to `null`.
- **PBI → DJT** — Palm Beach International Airport's IATA/ICAO codes changed to `DJT`/`KDJT` (now "President Donald J. Trump International Airport"). Added as a new record; the original `PBI`/`KPBI` record is kept as a legacy alias so existing lookups keep working, with its name and website updated to match the airport's current branding. ([#164](https://github.com/aashishvanand/airport-data-js/issues/164))
- **PHH** — corrected: this IATA code was reassigned from Phan Thiet Airport to Pokhara International Airport (`VNPR`, Nepal); the record had a stale name, country, coordinates and timezone from the previous holder
- **AVR** — corrected: this IATA code was reassigned from Alverca Airport to Amravati Airport (`VAAM`, India); the record had a stale name, country, coordinates and timezone from the previous holder
- **CSW** — added: Cabo San Lucas International Airport, Mexico (`MMSL`). The dataset previously carried a broken record under IATA `CSL` that mixed this airport's ICAO code and Wikipedia link with an unrelated US Army heliport's name; that record has been replaced
- **LSG** — added: Leshan Airport, China
- **BFY** — added: Bengbu Tenghu Airport, China (`ZSBA`)
- **TVT** — added: Tashkent-Khumo International Airport, Uzbekistan (`UZTP`)

### 🔧 Tooling

- `npm run check:duplicates` now also validates latitude/longitude ranges, the continent code enum, the airport type enum, country code format, `scheduled_service` value, and `utc` numeric type as hard failures, plus reports missing IATA/ICAO/`runway_length`/`elevation_ft` counts (informational only, does not fail the check). This is what caught the `CLC4`/`MZA`/`YGA`/`CNV8` data issues above.

## [3.1.0] - 2026-04-03

### 🆕 New Features

- **TypeScript rewrite** — Entire library converted from JavaScript to TypeScript with strict types, including test suite
- **Exported interfaces** — `Airport`, `AirportWithDistance`, `AirportFilters`, `AirportLinks`, `AirportCountryStats`, `AirportContinentStats`, `DistanceMatrix`, `SortBy` available for consumers
- **LLM tool definitions** — New `airport-data-js/tools` subpath export with JSON Schema definitions for all 22 functions, compatible with OpenAI function calling, Anthropic tool use, Vercel AI SDK, and LangChain

### 📦 Packaging

- Added `types` field pointing to `types/index.d.ts` for TypeScript consumers
- Added `exports` map with `./tools` subpath for LLM tool schema import
- Added `types/` directory to `files` whitelist for npm distribution
- Generated `.d.ts` declaration files with full JSDoc for all public functions and interfaces

### 📖 Documentation

- Added `@example` blocks with runnable TypeScript snippets to all 22 public functions
- Per-field JSDoc comments on all exported interfaces
- Rich descriptions on tool definitions written as LLM-optimized prompts

### 🔧 Build

- Added `tsconfig.json` with strict mode, ESNext module output, and declaration generation
- Added `ts-loader` for webpack TypeScript compilation
- Added `webpack.tools.cjs` for standalone tools bundle
- Added `build:types` and `build:tools` scripts
- Updated `webpack.node.cjs` and `webpack.browser.cjs` for `.ts` entry points

### 🔄 Dependencies

- Added `typescript` ^5.7.3
- Added `ts-loader` ^9.5.1
- Added `ts-jest` ^29.4.9 and `@types/jest` ^30.0.0

### ⚠️ Migration Notes

- **No breaking API changes** — all 22 functions have identical signatures and behavior
- **No runtime changes** — the built `lib/index.js` and `dist/airport-data.min.js` output is functionally identical
- TypeScript consumers now get full type inference and autocompletion automatically
- JavaScript consumers are unaffected — no changes needed

## [3.0.2] - 2026-03-11

### 🚀 Performance

- Added lazy-loaded lookup indices for country, continent, timezone, and type fields for O(1) access
- Pre-computed geographic data (parsed lat/lon) to avoid repeated `parseFloat` calls in spatial queries
- Optimized `getAirportByRadius` with bounding-box pre-filtering to skip expensive Haversine calculations
- Extracted standalone `haversineDistance` helper with `DEG_TO_RAD` constant for faster math

### 🔒 Data Integrity

- All public API functions now return shallow copies of airport objects to prevent mutation of cached data
- Added comprehensive input validation across all public functions

### 📦 Packaging

- Set `main` to `lib/index.js` (Node CJS) and added `browser` field for `dist/airport-data.min.js`
- Added explicit `files` whitelist (`lib/`, `dist/`, `LICENSE`, `README.md`) for leaner npm package
- Removed `.npmignore` in favour of the `files` field
- Updated project homepage to `https://airportdata.dev/`

### 🔄 Dependencies

- Bumped `@babel/core` to 7.29.0, `@babel/preset-env` to 7.29.0
- Bumped `webpack` to 5.105.4, `fs-extra` to 11.3.4, `countries-list` to 3.3.0
- Bumped GitHub Actions: `actions/checkout` 6.0.2, `actions/setup-node` 6.3.0, `actions/upload-artifact` 7.0.0, `github/codeql-action` 4.32.5

## [3.0.1] - 2026-01-24

### 🔄 Improvements

- Airport data update Jan 2026

### [3.0.0] - 2025-12-05

#### 🆕 New Features

- **`getAirportStatsByCountry(countryCode)`** - Get comprehensive statistics for airports in a country
- **`getAirportStatsByContinent(continentCode)`** - Get comprehensive statistics for airports on a continent
- **`getLargestAirportsByContinent(continentCode, limit, sortBy)`** - Get largest airports by runway or elevation
- **`getMultipleAirports(codes)`** - Bulk fetch multiple airports in one call
- **`calculateDistanceMatrix(codes)`** - Calculate distances between all pairs of airports
- **`findNearestAirport(lat, lon, filters)`** - Find single nearest airport with optional filters
- **`validateIataCode(code)`** - Validate IATA code existence
- **`validateIcaoCode(code)`** - Validate ICAO code existence
- **`getAirportCount(filters)`** - Get count of airports matching filters
- **`isAirportOperational(code)`** - Check if airport has scheduled service

#### 🔄 Improvements

- Enhanced bulk operations for better performance
- Added comprehensive statistical analysis capabilities
- Improved validation utilities for code checking
- Better support for route planning and analysis
- Professional build pipeline with duplicate checking
- Automated release notes from changelog

## [2.0.0] - 2024-07-24

### 🆕 New Features

- **`getAirportsByTimezone(timezone)`** - Find airports by timezone
- **`getAirportLinks(code)`** - Get external links for airports
- **`findAirports(filters)`** - Advanced multi-criteria filtering
- **`getAutocompleteSuggestions(query)`** - Autocomplete functionality
- **Enhanced `getAirportsByType(type)`** - Now supports convenience search for "airport" type
- **External links support** - Wikipedia, websites, and flight tracking URLs
- **Timezone information** - Complete timezone data for all airports
- **Runway length data** - Airport runway information included
- **Scheduled service indicator** - Whether airports have commercial scheduled service

### 🔄 Improvements

- Better error handling and validation
- More comprehensive airport data structure
- Improved type filtering with partial matching
- Enhanced geographic calculations
- Case-insensitive search improvements

### ❌ Breaking Changes

- Legacy data format no longer supported
- Simplified airport objects expanded to include more fields
- Basic filtering replaced with advanced `findAirports` function

## [1.0.6] - 2022-11-24

### 🔄 Improvements

- Data updates

## [1.0.5] - 2022-11-20

### 🔄 Improvements

- Data updates

## [1.0.4] - 2022-11-18

### 🔄 Improvements

- Data updates

## [1.0.3] - 2022-11-15

### 🔄 Improvements

- Data updates

## [1.0.2] - 2022-11-12

### 🔄 Improvements

- Data updates

## [1.0.1] - 2022-11-10

### 🐛 Bug Fixes

- Fixed initial release issues
- Improved error handling

## [1.0.0] - 2022-11-08

### 🆕 Initial Release

- Basic airport lookup by IATA and ICAO codes
- Search by country and continent
