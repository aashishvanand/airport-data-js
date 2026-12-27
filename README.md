# Airport Data JS

A comprehensive JavaScript library for retrieving airport information by IATA codes, ICAO codes, and various other criteria. This library provides easy access to a large dataset of airports worldwide with detailed information including coordinates, timezone, type, and external links.

## Installation

```bash
npm install airport-data-js
```

### Entry points

| Import | Contents | Size (minified) |
|--------|----------|-----------------|
| `airport-data-js` | Full dataset (~18,800 airports, all fields) | ~1.3 MB |
| `airport-data-js/lite` | Same API, only airports with an IATA code (~10,200), without the `wikipedia`/`website`/tracker URL fields; coordinates rounded to 4 decimals (~11 m) | ~620 KB |
| `airport-data-js/runways` | [`getRunways(code)`](#runways): runways of ~13,700 airports. Works on its own, without the airport dataset | ~310 KB |
| `airport-data-js/tools` | LLM tool definitions (JSON Schema) | ~17 KB |

Both CommonJS and ES modules are supported:

```javascript
// ESM (Node, Vite, Next.js, Deno, bundlers)
import { search, getLocalTime } from 'airport-data-js';
import { search as searchLite } from 'airport-data-js/lite';

// CommonJS
const { search, getLocalTime } = require('airport-data-js');
```

## Features

- 🌍 Comprehensive airport database with worldwide coverage
- 🔍 Search by IATA codes, ICAO codes, city, country, continent, and more
- 🏙️ City-aware, ranked search: `search('New York')` returns JFK, EWR and LGA; metro codes like `NYC`/`LON`; accent-insensitive and typo-tolerant
- 🕰️ DST-aware local time and UTC offsets for any airport, using built-in `Intl` (no dependencies)
- 📦 ESM + CommonJS builds, plus a ~620 KB `lite` entry point
- 📍 Geographic proximity search with customizable radius
- 🛬 Runway details (length, width, surface, lighting) from the optional `runways` entry point
- 🔗 External links to Wikipedia, airport websites, and flight tracking services
- 📏 Distance calculation between airports
- 🏷️ Filter by airport type (large_airport, medium_airport, small_airport, heliport, seaplane_base)
- 🕒 Timezone-based airport lookup
- 💡 Autocomplete suggestions for search interfaces
- 🎯 Advanced multi-criteria filtering
- 📊 Statistical analysis by country and continent
- 🔢 Bulk operations for multiple airports
- ✅ Code validation utilities
- 🎚️ Airport ranking by runway length and elevation

## Airport Data Structure

Each airport object contains the following fields:

```javascript
{
  iata: "SIN",                    // 3-letter IATA code
  icao: "WSSS",                   // 4-letter ICAO code ("" when unknown)
  faa_code: "80F",                // Optional: FAA/local identifier for airports without a 4-character ICAO code
  time: "Asia/Singapore",         // IANA timezone identifier
  utc: 8,                         // Deprecated: July snapshot of the UTC offset; use getUtcOffset(code, date) instead
  country_code: "SG",             // 2-letter country code
  continent: "AS",                // 2-letter continent code (AS, EU, NA, SA, AF, OC, AN)
  airport: "Singapore Changi Airport",  // Airport name
  city: "Singapore",              // City/municipality served ("" when unknown)
  city_code: "SIN",               // IATA city/metro code, e.g. "NYC" for JFK/LGA/EWR ("" when unknown)
  latitude: 1.35019,              // Latitude in decimal degrees
  longitude: 103.994003,          // Longitude in decimal degrees
  elevation_ft: 22,               // Elevation in feet, or null when unknown
  type: "large_airport",          // Airport type
  scheduled_service: "TRUE",      // "TRUE" or "FALSE" (has scheduled commercial service)
  wikipedia: "https://en.wikipedia.org/wiki/Singapore_Changi_Airport",
  website: "https://www.changiairport.com",
  runway_length: 13200,           // Longest runway in feet, or null when unknown
  flightradar24_url: "https://www.flightradar24.com/airport/SIN",
  radarbox_url: "https://www.radarbox.com/airport/WSSS",
  flightaware_url: "https://www.flightaware.com/live/airport/WSSS"
}
```

## Basic Usage

```javascript
const {
  getAirportByIata,
  getAirportByIcao,
  searchByName,
  findNearbyAirports
} = require('airport-data-js');

// Get airport by IATA code
const [airport] = await getAirportByIata('SIN');
console.log(airport.airport); // "Singapore Changi Airport"

// Get airport by ICAO code
const [airport] = await getAirportByIcao('WSSS');
console.log(airport.country_code); // "SG"

// Search airports by name
const airports = await searchByName('Singapore');
console.log(airports.length); // Multiple airports matching "Singapore"

// Find nearby airports (within 50km of coordinates)
const nearby = await findNearbyAirports(1.35019, 103.994003, 50);
console.log(nearby); // Airports near Singapore Changi
```

## API Reference

Code arguments (IATA, ICAO, country, continent, city, and mixed code lookups) are trimmed and accepted in any case, so `'lhr'`, `' LHR '` and `'LHR'` are equivalent.

### Dataset loading

Both the full and lite entry points load airport rows on the first query by default. To move that work out of the first request, call `preload()` (alias `warmUp()`) at startup or during idle time.

```javascript
import { preload, isDataLoaded } from 'airport-data-js';

console.log(isDataLoaded()); // false before the first query or preload
await preload();
console.log(isDataLoaded()); // true
```

`isDataLoaded()` reads the current bundle's state synchronously. The first `preload()` decompresses and builds the rows synchronously before its promise resolves. Repeated calls reuse those rows. Lookup indexes are still built on demand.

### Core Search Functions

#### `getAirportByIata(iataCode)`
Finds airports by their 3-letter IATA code.

```javascript
const airports = await getAirportByIata('LHR');
// Returns array of airports with IATA code 'LHR'
```

#### `getAirportByIcao(icaoCode)`
Finds airports by their 4-character ICAO code.

```javascript
const airports = await getAirportByIcao('EGLL');
// Returns array of airports with ICAO code 'EGLL'
```

#### `getAirportByFaaCode(faaCode)`
Finds airports by their 3-character FAA location identifier.

```javascript
const [airport] = await getAirportByFaaCode('80F');
console.log(airport.airport); // "Antlers Airport"
```

#### `getAirportByAnyCode(code)`
Finds airports by IATA, ICAO, or FAA code. 4-character codes are looked up as ICAO; 3-character codes as IATA first, then FAA.

```javascript
const [heathrow] = await getAirportByAnyCode('EGLL');
const [antlers] = await getAirportByAnyCode('80F');
```

#### `searchByName(query)`
Searches for airports by name (case- and accent-insensitive, minimum 2 characters). For city-aware, ranked results use [`search`](#searchquery-options).

```javascript
const airports = await searchByName('Heathrow');
// Returns airports with 'Heathrow' in their name
```

### City & Ranked Search

#### `search(query, options)`
Unified, ranked search across codes, cities and names. This is the best default for search boxes.

Ranking: exact IATA > exact ICAO > IATA metro code (`NYC`, `LON`) > exact city > city prefix > name prefix > name word prefix > substring > typo-tolerant match. Within each tier, large airports with scheduled service come first. An exact city match also pulls in the other airports of that city's metro area (EWR is in "Newark" but belongs to `NYC`).

```javascript
await search('New York');   // JFK, EWR, LGA, ...
await search('LON');        // LHR, LGW, STN, LTN, LCY, ...
await search('zurich');     // ZRH ("Zürich" also works)
await search('frankfrut');  // FRA (typo-tolerant, matchType: 'fuzzy')
await search('paris', { scheduledOnly: true, country_code: 'FR', limit: 3 });

const [best] = await search('heathrow');
console.log(best.iata, best.matchType); // "LHR" "name"
```

Options: `limit` (1-100, default 10), `scheduledOnly`, `types` (e.g. `['large_airport']`), `country_code`, `fuzzy` (default `true`).

Queries are matched against ASCII-folded names, so accented and non-decomposing letters work (`Zürich`, `Tromsø`). Names in other scripts work too, for 160 major cities (`東京`, `Москва`, `دبي`) and the 346 airports with a local name in OurAirports (`羽田空港`, `Шереметьево`). They are matched without typo tolerance; an unknown name returns `[]`.

#### `getAirportsByCity(city)`
Airports whose city matches (case- and accent-insensitive), major airports first. Qualified municipalities match their base name ("Paris (Orly, Val-de-Marne)" matches "Paris").

```javascript
const airports = await getAirportsByCity('London');
console.log(airports[0].iata); // "LHR"
```

#### `getAirportsByCityCode(cityCode)`
All airports in an IATA city/metropolitan area code.

```javascript
await getAirportsByCityCode('NYC'); // JFK, EWR, LGA, ...
await getAirportsByCityCode('TYO'); // NRT, HND, ...
```

### Time Zone & Local Time

The `utc` field is a fixed July snapshot, so it is wrong for about half the year in regions with daylight saving time (JFK reads `-4`, but it is `-5` in winter). These functions use the airport's IANA time zone with the built-in `Intl` API instead. `date` can be a `Date`, epoch milliseconds, or an ISO string, and defaults to now. Each returns `null` for an unknown airport.

#### `getUtcOffset(code, date)`

```javascript
await getUtcOffset('JFK', '2026-07-01T12:00:00Z'); // -4
await getUtcOffset('JFK', '2026-12-01T12:00:00Z'); // -5
await getUtcOffset('DEL');                          // 5.5
```

#### `getLocalTime(code, date)`

```javascript
await getLocalTime('LHR', '2026-07-01T12:00:00Z');
// {
//   timeZone: 'Europe/London',
//   iso: '2026-07-01T13:00:00+01:00',
//   date: '2026-07-01',
//   time: '13:00:00',
//   utcOffset: 1,
//   utcOffsetString: '+01:00',
//   isDst: true
// }
```

#### `convertAirportTime(fromCode, toCode, date)`
Shows one instant in the local time of two airports. Returns `null` if either airport is unknown.

```javascript
const t = await convertAirportTime('JFK', 'LHR', '2026-07-01T09:00:00-04:00');
t.from.time;        // "09:00:00"
t.to.time;          // "14:00:00"
t.differenceHours;  // 5
```

`date` is an instant, not a wall-clock time at the first airport, so include `Z` or an offset in strings.

#### `formatAirportTime(code, options)`
Formats a moment in the airport's local time. Accepts `date`, `locale` (default `en-US`) and any `Intl.DateTimeFormat` option; defaults to `{ dateStyle: 'medium', timeStyle: 'short' }`.

```javascript
await formatAirportTime('NRT', { date: '2026-11-10T00:00:00Z' });                // "Nov 10, 2026, 9:00 AM"
await formatAirportTime('CDG', { locale: 'fr-FR', timeStyle: 'short' });          // "14:05"
```

### Geographic Functions

#### `findNearbyAirports(lat, lon, radiusKm, limit?)`
Finds airports within a specified radius of given coordinates, nearest first. Each result has a `distance` field in kilometers.

```javascript
const nearby = await findNearbyAirports(51.5074, -0.1278, 100);
// Returns airports within 100km of London coordinates, sorted by distance
console.log(nearby[0].iata, nearby[0].distance);

// Optional limit
const closest = await findNearbyAirports(51.5074, -0.1278, 100, 5);
```

#### `calculateDistance(code1, code2)`
Calculates the great-circle distance between two airports using IATA or ICAO codes.

```javascript
const distance = await calculateDistance('LHR', 'JFK');
// Returns distance in kilometers (approximately 5540)
```

#### `distanceAndBearing(fromCode, toCode)`
Great-circle distance with the true bearing on departure and arrival. Returns `null` if either airport is unknown.

```javascript
const leg = await distanceAndBearing('LHR', 'JFK');
// { distanceKm: 5540.7, initialBearing: 288, finalBearing: 231.4 } (rounded here)
```

#### `getRouteGeoJSON(codes)`
Builds a GeoJSON FeatureCollection for a route of 2-100 airports: one great-circle line per leg, then one point per airport. Legs that cross the antimeridian are cut there, so maps draw them correctly.

```javascript
const route = await getRouteGeoJSON(['LHR', 'SIN', 'SYD']);
L.geoJSON(route).addTo(map); // Leaflet; also works with Mapbox, MapLibre, deck.gl, geojson.io
```

#### `airportsToGeoJSON(airports)`
Converts the airports returned by any lookup to a GeoJSON FeatureCollection of points. This one is synchronous.

```javascript
const points = airportsToGeoJSON(await findNearbyAirports(51.5074, -0.1278, 100));
```

### Filtering Functions

#### `getAirportByCountryCode(countryCode)`
Finds all airports in a specific country.

```javascript
const usAirports = await getAirportByCountryCode('US');
// Returns all airports in the United States
```

#### `getAirportByContinent(continentCode)`
Finds all airports on a specific continent.

```javascript
const asianAirports = await getAirportByContinent('AS');
// Returns all airports in Asia
// Continent codes: AS, EU, NA, SA, AF, OC, AN
```

#### `getAirportsByType(type, limit?)`
Finds airports by their type.

```javascript
const largeAirports = await getAirportsByType('large_airport');
// Available types: large_airport, medium_airport, small_airport, heliport, seaplane_base

// Optional limit
const firstTen = await getAirportsByType('large_airport', 10);

// Convenience search for all airports
const allAirports = await getAirportsByType('airport');
// Returns large_airport, medium_airport, and small_airport
```

#### `getAirportsByTimezone(timezone)`
Finds all airports within a specific timezone.

```javascript
const londonAirports = await getAirportsByTimezone('Europe/London');
// Returns airports in London timezone
```

### Advanced Functions

#### `findAirports(filters)`
Finds airports matching multiple criteria.

```javascript
// Find large airports in Great Britain with scheduled service
const airports = await findAirports({
  country_code: 'GB',
  type: 'large_airport',
  has_scheduled_service: true
});

// Find airports with minimum runway length
const longRunwayAirports = await findAirports({
  min_runway_ft: 10000
});
```

Filter values are type-checked: numbers must be finite (`NaN`/`Infinity` throw), `country_code`/`continent`/`iata`/`icao`/`city_code` accept any case, `type` is case-insensitive, and `scheduled_service` accepts a boolean or `"TRUE"`/`"FALSE"`. `undefined` values are ignored; an unknown key or a non-object argument throws.

#### `getAutocompleteSuggestions(query)`
Provides autocomplete suggestions for search interfaces (returns max 10 results). Uses the same ranking as `search` (without typo tolerance) and returns plain airport objects.

```javascript
const suggestions = await getAutocompleteSuggestions('Lon');
// LHR, LGW, STN, LTN, LCY, ...
```

#### `getAirportLinks(code)`
Gets external links for an airport using IATA or ICAO code.

```javascript
const links = await getAirportLinks('SIN');
// Returns:
// {
//   website: "https://www.changiairport.com",
//   wikipedia: "https://en.wikipedia.org/wiki/Singapore_Changi_Airport",
//   flightradar24: "https://www.flightradar24.com/airport/SIN",
//   radarbox: "https://www.radarbox.com/airport/WSSS",
//   flightaware: "https://www.flightaware.com/live/airport/WSSS"
// }
```

### Statistical & Analytical Functions

#### `getAirportStatsByCountry(countryCode)`
Gets comprehensive statistics about airports in a specific country.

```javascript
const stats = await getAirportStatsByCountry('US');
// Returns:
// {
//   total: 5432,
//   byType: {
//     large_airport: 139,
//     medium_airport: 467,
//     small_airport: 4826
//   },
//   withScheduledService: 606,
//   averageRunwayLength: 5234,
//   averageElevation: 1245,
//   timezones: ['America/New_York', 'America/Chicago', ...]
// }
```

#### `getAirportStatsByContinent(continentCode)`
Gets comprehensive statistics about airports on a specific continent.

```javascript
const stats = await getAirportStatsByContinent('AS');
// Returns statistics including count by type, by country, 
// scheduled service count, average runway length, elevation, and timezones
```

#### `getLargestAirportsByContinent(continentCode, limit, sortBy)`
Gets the largest airports on a continent by runway length or elevation.

```javascript
// Get top 5 airports in Asia by runway length
const airports = await getLargestAirportsByContinent('AS', 5, 'runway');

// Get top 10 airports in South America by elevation
const highAltitude = await getLargestAirportsByContinent('SA', 10, 'elevation');
```

### Bulk Operations

#### `getMultipleAirports(codes)`
Fetches multiple airports by their IATA or ICAO codes in one call.

```javascript
const airports = await getMultipleAirports(['SIN', 'LHR', 'JFK', 'WSSS']);
// Returns array of airport objects (null for codes not found)
// Efficiently fetches multiple airports at once
```

#### `calculateDistanceMatrix(codes)`
Calculates distances between all pairs of airports in a list.

```javascript
const matrix = await calculateDistanceMatrix(['SIN', 'LHR', 'JFK']);
// Returns:
// {
//   airports: [
//     { code: 'SIN', name: 'Singapore Changi Airport', iata: 'SIN', icao: 'WSSS' },
//     { code: 'LHR', name: 'London Heathrow Airport', iata: 'LHR', icao: 'EGLL' },
//     { code: 'JFK', name: 'John F Kennedy International Airport', iata: 'JFK', icao: 'KJFK' }
//   ],
//   distances: {
//     SIN: { SIN: 0, LHR: 10872, JFK: 15344 },
//     LHR: { SIN: 10872, LHR: 0, JFK: 5540 },
//     JFK: { SIN: 15344, LHR: 5540, JFK: 0 }
//   }
// }
```

#### `findNearestAirport(lat, lon, filters)`
Finds the single nearest airport to given coordinates, optionally with filters.

```javascript
// Find nearest airport to coordinates
const nearest = await findNearestAirport(1.35019, 103.994003);
// Returns airport object with additional 'distance' field in km

// Find nearest large airport with scheduled service
const nearestHub = await findNearestAirport(1.35019, 103.994003, {
  type: 'large_airport',
  has_scheduled_service: true
});
```

#### `findNearestAirports(lat, lon, options)`
Finds several airports nearest to a point, closest first. `options` takes `radiusKm`, `limit`, and any `findAirports` filter. Returns 10 results by default, or every match when only `radiusKm` is given.

```javascript
const airports = await findNearestAirports(51.5074, -0.1278, {
  radiusKm: 150,
  limit: 5,
  type: 'large_airport',
});
```

### Validation & Utilities

#### `getDatasetInfo()`
Returns metadata about the loaded dataset: generation time, sources, SHA-256 hash, schema and time zone data versions, variant (`full` or `lite`), and record counts. Useful for caching and bug reports.

```javascript
const info = await getDatasetInfo();
console.log(info.variant, info.generatedAt, info.counts.total);
```

#### `validateIataCode(code)`
Validates if an IATA code exists in the database.

```javascript
const isValid = await validateIataCode('SIN'); // true
const isInvalid = await validateIataCode('XYZ'); // false
const isBadFormat = await validateIataCode('ABCD'); // false
```

#### `validateIcaoCode(code)`
Validates if an ICAO code exists in the database.

```javascript
const isValid = await validateIcaoCode('WSSS'); // true
const isInvalid = await validateIcaoCode('XXXX'); // false
```

#### `getAirportCount(filters)`
Gets the count of airports matching the given filters without fetching all data.

```javascript
// Get total airport count
const total = await getAirportCount();

// Get count of large airports in the US
const count = await getAirportCount({
  country_code: 'US',
  type: 'large_airport'
});
```

#### `isAirportOperational(code)`
Checks if an airport has scheduled commercial service.

```javascript
const operational = await isAirportOperational('SIN'); // true
const notOperational = await isAirportOperational('SOME_SMALL_AIRPORT'); // false
```

### Runways

`airport-data-js/runways` is a separate import, so its data is only loaded by apps that use it.

#### `getRunways(code)`
Returns the runways of an airport by IATA or ICAO code, open ones first and the longest first within each group. Returns `[]` when the airport has no runway data, and throws `AirportNotFoundError` for an unknown code.

```javascript
import { getRunways } from 'airport-data-js/runways';

const runways = await getRunways('LHR');
// [
//   {
//     ident: '09L/27R', le_ident: '09L', he_ident: '27R',
//     length_ft: 12799, width_ft: 164,   // null when unknown
//     surface: 'ASP',                    // as written in the source
//     surface_type: 'asphalt',           // for filtering, see below
//     lighted: true, closed: false
//   },
//   ...
// ]
```

`surface_type` is one of `asphalt`, `concrete`, `paved` (a mix, or not specified further), `gravel`, `grass`, `dirt`, `water`, `ice`, `other` or `unknown`. Closed runways are included; filter on `closed` to leave them out. The first open runway matches the airport's `runway_length`, except for helipads and implausible lengths, which `runway_length` leaves out, and runways of unknown length (`length_ft: null`), where `runway_length` can hold an older value.

## Error Handling

Query functions return promises. Errors have a stable `code`, so there is no need to compare messages:

| Class | `error.code` | When |
|-------|--------------|------|
| `AirportNotFoundError` | `AIRPORT_NOT_FOUND` | Nothing matches the code you asked for. `error.codes` lists the codes. |
| `ValidationError` | `INVALID_ARGUMENT` | An argument has the wrong type or format, or is out of range. |

```javascript
try {
  const [airport] = await getAirportByIata('XYZ');
} catch (error) {
  if (error.code === 'AIRPORT_NOT_FOUND') {
    console.log(`No such airport: ${error.codes.join(', ')}`);
  } else {
    throw error;
  }
}
```

Both extend `Error`. The CommonJS, ES module and lite builds each have their own copy of the classes, so check `error.code` rather than `instanceof` if your app loads more than one.

### Preparing for v5

Today some functions return `null` for an unknown airport while others throw. In v5 there is one rule: **asking for a specific airport that does not exist throws `AirportNotFoundError`, and a list with no matches is `[]`.**

| Functions | v4 | v5 |
|-----------|----|----|
| `calculateDistance`, `distanceAndBearing`, `getUtcOffset`, `getLocalTime`, `convertAirportTime`, `formatAirportTime`, `getAirportLinks` | `null` for an unknown airport | throw `AirportNotFoundError` |
| `getAirportByCountryCode`, `getAirportByContinent`, `getLargestAirportsByContinent` | throw when nothing matches | return `[]` |

Nothing changes in v4 unless you opt in. The first time each of these functions gives a result that v5 changes, it logs a deprecation warning. Switch early, or hide the warnings:

```javascript
import { setFutureFlags } from 'airport-data-js';

setFutureFlags({ v5_notFound: true });  // use the v5 behaviour now
setFutureFlags({ v5_notFound: false }); // keep the v4 behaviour, without warnings
```

The setting applies to the entry point it is imported from (`airport-data-js` or `airport-data-js/lite`).

## Examples

### Find airports near a city
```javascript
// Find airports within 100km of Paris
const parisAirports = await findNearbyAirports(48.8566, 2.3522, 100);
console.log(`Found ${parisAirports.length} airports near Paris`);
```

### Get flight distance
```javascript
// Calculate distance between Singapore and London
const distance = await calculateDistance('SIN', 'LHR');
console.log(`Distance: ${Math.round(distance)} km`);
```

### Build an airport search interface
```javascript
const results = await search('New York', { scheduledOnly: true });
results.forEach(airport => {
  console.log(`${airport.iata} - ${airport.airport} (${airport.city})`);
});
// JFK - John F. Kennedy International Airport (New York)
// EWR - Newark Liberty International Airport (Newark)
// LGA - LaGuardia Airport (New York)
```

### Show local departure time
```javascript
const departure = '2026-12-24T15:30:00Z';
const local = await getLocalTime('JFK', departure);
console.log(`Departs ${local.time} local (UTC${local.utcOffsetString})`); // Departs 10:30:00 local (UTC-05:00)
```

### Filter airports by multiple criteria
```javascript
// Find large airports in Asia with scheduled service
const asianHubs = await findAirports({
  continent: 'AS',
  type: 'large_airport',
  has_scheduled_service: true
});
```

### Get airport statistics
```javascript
// Get comprehensive statistics for US airports
const usStats = await getAirportStatsByCountry('US');
console.log(`Total airports: ${usStats.total}`);
console.log(`Large airports: ${usStats.byType.large_airport}`);
console.log(`Average runway length: ${usStats.averageRunwayLength} ft`);

// Get statistics for Asian airports
const asiaStats = await getAirportStatsByContinent('AS');
console.log(`Countries with airports: ${Object.keys(asiaStats.byCountry).length}`);
```

### Bulk operations
```javascript
// Fetch multiple airports at once
const airports = await getMultipleAirports(['SIN', 'LHR', 'JFK', 'NRT']);
airports.forEach(airport => {
  if (airport) {
    console.log(`${airport.iata}: ${airport.airport}`);
  }
});

// Calculate distance matrix for route planning
const matrix = await calculateDistanceMatrix(['SIN', 'LHR', 'JFK']);
console.log(`Distance from SIN to LHR: ${matrix.distances.SIN.LHR} km`);
console.log(`Distance from LHR to JFK: ${matrix.distances.LHR.JFK} km`);
```

### Validation utilities
```javascript
// Validate airport codes before processing
const codes = ['SIN', 'XYZ', 'LHR', 'ABCD'];
for (const code of codes) {
  const isValid = await validateIataCode(code);
  console.log(`${code}: ${isValid ? 'Valid' : 'Invalid'}`);
}

// Check if airport is operational
const operational = await isAirportOperational('SIN');
console.log(`Singapore Changi is operational: ${operational}`);
```

### Find nearest airport
```javascript
// Find nearest airport to current location
const nearest = await findNearestAirport(1.35019, 103.994003);
console.log(`Nearest airport: ${nearest.airport} (${nearest.distance} km away)`);

// Find nearest large airport with scheduled service
const nearestHub = await findNearestAirport(1.35019, 103.994003, {
  type: 'large_airport',
  has_scheduled_service: true
});
```

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the full version history and release notes.

## Data Source

This library builds and maintains its worldwide airport dataset from the following sources:

- **[OurAirports](https://ourairports.com/data/)** — Primary source for ongoing refreshes of airport records, IATA/ICAO codes, coordinates, elevations, municipalities (`city`), country/continent data, runway lengths, and links. Refreshed via `scripts/refresh_ourairports.ts` from [`airports.csv`](https://davidmegginson.github.io/ourairports-data/airports.csv) and [`runways.csv`](https://davidmegginson.github.io/ourairports-data/runways.csv). Airport names in local scripts come from the same `airports.csv`, but only `npm run refresh:local-names` updates them (`src/local_names.data.json`); the weekly refresh does not. OurAirports data is released to the **Public Domain** (no attribution required, though credited here).
- **Additional manual corrections and overrides** — Maintained directly in `data/airports.json` and the override tables in `scripts/refresh_ourairports.ts` and `scripts/elevation.ts` (see [CHANGELOG.md](CHANGELOG.md) for specific entries).

The compiled dataset and library distributed in this repository are licensed under **CC BY 4.0** (see [License](#license) below).

## License

This project is licensed under the Creative Commons Attribution 4.0 International (CC BY 4.0) - see the [LICENSE](LICENSE) file for details.

## Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/aashishvanand/airport-data-js/issues).

### Getting Started

```bash
# Clone the repository
git clone https://github.com/aashishvanand/airport-data-js.git
cd airport-data-js

# Install dependencies
npm install

# Run the test suite
npm test

# Build both Node.js and browser bundles
npm run build
```

### Project Structure

```
airport-data-js/
├── src/
│   ├── core.ts                   # Library source code (all functions and types)
│   ├── index.ts                  # Full entry point: registers the full dataset
│   ├── lite.ts                   # Lite entry point: registers the lite dataset
│   ├── errors.ts                 # Error classes and the v5 opt-in
│   ├── runways.ts                # Runways entry point
│   ├── state.ts                  # Holds the dataset registered by the entry point
│   ├── tools.ts                  # LLM tool-definition exports
│   ├── airports.data.json        # Gzip+base64 columnar dataset (generated)
│   └── airports.lite.data.json   # Gzip+base64 lite dataset (generated)
├── .tsbuild/                     # Intermediate tsc output (generated, not committed)
├── lib/                          # Node.js CJS (.js) and ESM (.mjs) build output
├── dist/                         # Browser build output
├── data/
│   ├── airports.csv              # Raw source data
│   └── airports.json             # Converted JSON (source of truth for compression)
├── scripts/
│   ├── csv_to_json.ts            # Converts airports.csv to airports.json
│   ├── compress_json.ts          # Gzips airports.json into the full and lite payloads
│   ├── refresh_ourairports.ts    # Syncs with OurAirports: new airports, IATA codes, cities
│   ├── upgrade_https.ts          # Upgrades http:// links to https:// where the host supports TLS
│   ├── build_payload.ts          # Writes the shared lib/payload.*.js dataset modules
│   ├── build_esm_types.ts        # Creates .d.mts declarations for the ESM exports
│   ├── check_duplicates.ts       # Validates no duplicate IATA/ICAO codes
│   ├── extract_latest_changelog.ts # Extracts changelog for GitHub releases
│   └── benchmark.ts              # Performance benchmarks
├── tests/
│   ├── index.test.ts             # Vitest test suite
│   └── v4_1.test.ts              # City search, time zone, lite and ESM tests
├── webpack.node.cjs              # Webpack config for Node.js bundle
├── webpack.browser.cjs           # Webpack config for browser bundles (full + lite)
├── webpack.esm.cjs               # Webpack config for the ESM bundles
└── webpack.tools.cjs             # Webpack config for the tools bundle
```

Scripts are plain TypeScript run directly via [`tsx`](https://github.com/privatenumber/tsx) (no separate compile step needed for dev tooling).

### Available Scripts

| Command | Description |
|---------|-------------|
| `npm test` | Run the Vitest test suite |
| `npm run build` | Build declarations, transpile, then bundle Node.js (`lib/`) and browser (`dist/`) output |
| `npm run build:lib` | Build only the Node.js bundle |
| `npm run build:dist` | Build only the browser bundles |
| `npm run build:esm` | Build only the ESM bundles (`lib/*.mjs`) |
| `npm run build:payload` | Write the shared dataset modules (`lib/payload.full.js`, `lib/payload.lite.js`) |
| `npm run download:ourairports -- <dir>` | Download the OurAirports exports once, to pass to `refresh:data` (`--csv`, `--runways`) and `refresh:runways` |
| `npm run refresh:data` | Diff against the latest OurAirports export (dry run; add `-- --write` to save, `-- --add FSH,BZJ` to force-add codes) |
| `npm run refresh:local-names` | Update airport names in local scripts from the latest OurAirports export |
| `npm run refresh:runways` | Rebuild the runway data from the latest OurAirports export (run it after `refresh:data` or adding airports) |
| `npm run upgrade:https` | Probe `http://` links and upgrade hosts that support HTTPS (dry run; add `-- --write` to save) |
| `npm run check:duplicates` | Validate the dataset: duplicate IATA/ICAO codes, coordinate ranges, continent/type enums, country code format, `scheduled_service`/`utc` types, plus a data-completeness report |
| `npm run generate:json` | Regenerate `data/airports.json` from `data/airports.csv` |
| `npm run generate:compressed` | Regenerate `src/airports.data.json` and `src/airports.lite.data.json` from `data/airports.json` |
| `npm run benchmark` | Run performance benchmarks against the built browser bundle |

### Development Workflow

1. **Create a branch** from `main` for your changes
2. **Make your changes** in `src/core.ts` or `data/airports.json`
3. **Add or update tests** in `tests/index.test.ts`
4. **Run tests** to make sure everything passes: `npm test`
5. **Build** to verify the bundles compile: `npm run build`
6. **Submit a pull request** against `main`

### Updating Airport Data

A [weekly workflow](.github/workflows/data-refresh.yml) compares the dataset with OurAirports every Monday without changing it, and opens an issue (label `data-refresh`) when there is something to review: new scheduled-service airports (with links to their OurAirports pages), newly assigned IATA codes on existing records, continent changes, city updates, and IATA codes that differ between the two. Airports are never added automatically. After checking them, run the workflow from the Actions tab with `mode: apply` and the checked IATA codes in `add` (e.g. `FSH,BZJ`); it opens a PR with those airports plus the routine updates. IATA mismatches are never changed automatically. Elevation and runway length changes are counted in the report and applied with the rest, but do not open an issue on their own. `apply` also updates the `getRunways()` data, and opens a PR when only that has changed.

Locally, `npm run refresh:data -- --no-auto-add` lists new airports as candidates instead of adding them, and `--add FSH,BZJ --write` adds only the listed ones.

To add or update airport entries by hand:

1. Edit `data/airports.json` directly (or run `npm run refresh:data -- --write`)
2. Optionally run `npm run upgrade:https -- --write` to upgrade links on hosts that serve HTTPS
3. Run `npm run generate:compressed` to regenerate `src/airports.data.json`
4. After running the refresh, adding airports or changing codes, run `npm run refresh:runways` so `airport-data-js/runways` has the same airports and runway lengths
5. Run `npm run check:duplicates` to validate the dataset (it reads the compressed file)
6. Run `npm test` to verify the changes
7. Submit a pull request with both the JSON and generated data changes

## Publishing a New Version

Releases are automated via the [release workflow](.github/workflows/release.yml). To publish a new version:

1. **Update the version** in `package.json` (follow [Semantic Versioning](https://semver.org/))
2. **Update `CHANGELOG.md`** with a new section for the version (follow [Keep a Changelog](https://keepachangelog.com/) format)
3. **Build and test locally** to confirm everything works:
   ```bash
   npm run build && npm test
   ```
4. **Commit your changes** to `main`
5. **Push or merge to the `release` branch** -- this triggers the CI pipeline which will:
   - Run tests across Node.js 22.x and 24.x
   - Run a security audit (`npm audit --audit-level=high`)
   - Check for duplicate airport codes
   - Build the package
   - Compare the version in `package.json` against the published npm version
   - **Publish to npm** with provenance (if the version is new)
   - **Create a GitHub Release** with notes extracted from `CHANGELOG.md`

The workflow can also be triggered manually via `workflow_dispatch` from the Actions tab.

### Version Policy

- **Patch** (e.g., 3.0.1 -> 3.0.2): Data updates, bug fixes, performance improvements, dependency bumps
- **Minor** (e.g., 3.0.x -> 3.1.0): New functions or non-breaking feature additions
- **Major** (e.g., 3.x.x -> 4.0.0): Breaking API changes or data format changes
