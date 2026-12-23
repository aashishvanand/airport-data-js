import { BoundedCache } from './bounded_cache';
import { AirportNotFoundError, noMatches, unknownAirport, ValidationError } from './errors';
import { hasLocalScript, localAirportNames, localCityCodes, localLength, normalizeLocal } from './local_names';
import { SearchIndex } from './search_index';
import { ungzip } from 'pako';
import {
    greatCircleGeometry,
    initialBearing,
    type GeoJSONFeature,
    type GeoJSONFeatureCollection,
    type GeoJSONLineString,
    type GeoJSONMultiLineString,
    type GeoJSONPoint,
} from './geojson';
import { currentTimeZoneName } from './tz_renames';
import { clearPayload, getPayload, getPayloadMeta, type CompressedPayload } from './state';

// ============================================================================
// Types & Interfaces
// ============================================================================

/**
 * Represents a single airport record from the database.
 *
 * @example
 * ```typescript
 * const [airport] = await getAirportByIata('SIN');
 * console.log(airport.airport); // "Singapore Changi Airport"
 * console.log(airport.country_code); // "SG"
 * ```
 */
export interface Airport {
    /** 3-letter IATA airport code (e.g., "SIN", "LHR", "JFK") */
    iata: string;
    /** 4-letter ICAO airport code (e.g., "WSSS", "EGLL", "KJFK"). Empty when unknown. */
    icao: string;
    /** FAA location identifier for US airports whose FAA code is not a 4-character ICAO code (e.g., "80F"). */
    faa_code?: string;
    /** IANA timezone identifier (e.g., "Asia/Singapore") */
    time: string;
    /**
     * UTC offset in hours (e.g., 8, 5.5, -3.5), captured as a July snapshot.
     * It does not follow daylight saving time, so it is wrong for roughly half the year
     * in DST regions. Use {@link getUtcOffset} or {@link getLocalTime} for the real offset at a given moment.
     * @deprecated Use getUtcOffset(code, date) instead.
     */
    utc: number;
    /** ISO 3166-1 alpha-2 country code (e.g., "SG", "GB", "US") */
    country_code: string;
    /** 2-letter continent code: AF, AN, AS, EU, NA, OC, SA */
    continent: string;
    /** Full airport name (e.g., "Singapore Changi Airport") */
    airport: string;
    /** City or municipality served (e.g., "Singapore", "New York"). Empty string when unknown. */
    city: string;
    /**
     * IATA city/metropolitan area code (e.g., "NYC" for JFK/LGA/EWR, "LON" for LHR/LGW).
     * Equals the airport's own IATA code for single-airport cities. Empty string when unknown.
     */
    city_code: string;
    /** Latitude in decimal degrees */
    latitude: number;
    /** Longitude in decimal degrees */
    longitude: number;
    /** Elevation above sea level in feet, or null when unknown */
    elevation_ft: number | null;
    /** Airport classification: "large_airport" | "medium_airport" | "small_airport" | "heliport" | "seaplane_base" | "closed" */
    type: string;
    /** Whether the airport has scheduled commercial service */
    scheduled_service: boolean | string;
    /** Wikipedia article URL */
    wikipedia?: string;
    /** Airport official website URL */
    website?: string;
    /** Longest runway length in feet, or null when unknown */
    runway_length?: number | null;
    /** FlightRadar24 tracking URL */
    flightradar24_url?: string;
    /** RadarBox tracking URL */
    radarbox_url?: string;
    /** FlightAware tracking URL */
    flightaware_url?: string;
}

/**
 * An airport record with distance from a reference point, returned by proximity search functions.
 *
 * @example
 * ```typescript
 * const nearest = await findNearestAirport(1.35, 103.99);
 * console.log(nearest.distance); // 0.52 (km)
 * ```
 */
export interface AirportWithDistance extends Airport {
    /** Distance from the search point in kilometers */
    distance: number;
}

/**
 * Filter criteria for searching airports. All fields are optional and combined with AND logic.
 *
 * @example
 * ```typescript
 * // Find large airports in the US with scheduled service
 * const airports = await findAirports({
 *     country_code: 'US',
 *     type: 'large_airport',
 *     has_scheduled_service: true
 * });
 * ```
 */
export interface AirportFilters {
    iata?: string;
    icao?: string;
    /** FAA location identifier (US airports without a 4-character ICAO code). */
    faa_code?: string;
    time?: string;
    utc?: number;
    country_code?: string;
    continent?: string;
    airport?: string;
    city?: string;
    city_code?: string;
    latitude?: number;
    longitude?: number;
    elevation_ft?: number | null;
    type?: string;
    scheduled_service?: boolean | string;
    wikipedia?: string;
    website?: string;
    runway_length?: number | null;
    flightradar24_url?: string;
    radarbox_url?: string;
    flightaware_url?: string;
    /** Filter by scheduled service availability (true = has scheduled service) */
    has_scheduled_service?: boolean;
    /** Minimum runway length in feet */
    min_runway_ft?: number;
}

/**
 * External links associated with an airport.
 *
 * @example
 * ```typescript
 * const links = await getAirportLinks('LHR');
 * console.log(links.wikipedia); // "https://en.wikipedia.org/wiki/Heathrow_Airport"
 * ```
 */
export interface AirportLinks {
    website?: string;
    wikipedia?: string;
    flightradar24?: string;
    radarbox?: string;
    flightaware?: string;
}

/**
 * Aggregated statistics for airports in a country.
 *
 * @example
 * ```typescript
 * const stats = await getAirportStatsByCountry('US');
 * console.log(stats.total); // 19000+
 * console.log(stats.byType.large_airport); // 180+
 * ```
 */
export interface AirportCountryStats {
    /** Total number of airports */
    total: number;
    /** Count of airports grouped by type */
    byType: Record<string, number>;
    /** Number of airports with scheduled commercial service */
    withScheduledService: number;
    /** Average runway length in feet across airports that have runway data */
    averageRunwayLength: number;
    /** Average elevation in feet */
    averageElevation: number;
    /** List of unique IANA timezones */
    timezones: string[];
}

/**
 * Aggregated statistics for airports on a continent.
 *
 * @example
 * ```typescript
 * const stats = await getAirportStatsByContinent('EU');
 * console.log(stats.byCountry['GB']); // number of UK airports
 * ```
 */
export interface AirportContinentStats extends AirportCountryStats {
    /** Count of airports grouped by country code */
    byCountry: Record<string, number>;
}

/**
 * Result of a distance matrix calculation between multiple airports.
 *
 * @example
 * ```typescript
 * const matrix = await calculateDistanceMatrix(['SIN', 'LHR', 'JFK']);
 * console.log(matrix.distances['SIN']['LHR']); // 10846
 * ```
 */
export interface DistanceMatrix {
    /** Summary info for each airport in the matrix */
    airports: Array<{
        code: string;
        name: string;
        iata: string;
        icao: string;
    }>;
    /** Symmetric distance matrix: distances[codeA][codeB] = km (rounded) */
    distances: Record<string, Record<string, number>>;
}

/** Great-circle distance and direction between two airports, from {@link distanceAndBearing}. */
export interface DistanceAndBearing {
    /** Great-circle distance in kilometers, as in {@link calculateDistance}. */
    distanceKm: number;
    /** True bearing on departure, in degrees clockwise from north (0 up to 360). */
    initialBearing: number;
    /** True bearing on arrival, in degrees clockwise from north (0 up to 360). */
    finalBearing: number;
}

/** An airport as a GeoJSON point. Its properties are the airport's fields without the coordinates. */
export type AirportFeature<T extends Airport = Airport> = GeoJSONFeature<GeoJSONPoint, Omit<T, 'latitude' | 'longitude'>>;

/** One leg of a route as a GeoJSON line. `from` and `to` are the codes as given, trimmed and uppercased. */
export type RouteLegFeature = GeoJSONFeature<
    GeoJSONLineString | GeoJSONMultiLineString,
    { from: string; to: string } & DistanceAndBearing
>;

/** Sort criteria for ranking airports */
export type SortBy = 'runway' | 'elevation';

/** Which field a {@link search} result matched on. */
export type SearchMatchType = 'iata' | 'icao' | 'city_code' | 'city' | 'name' | 'fuzzy';

/** Options for {@link search}. */
export interface SearchOptions {
    /** Maximum number of results (1-100, default: 10). */
    limit?: number;
    /** Only return airports with scheduled commercial service. */
    scheduledOnly?: boolean;
    /** Restrict to these airport types (e.g., ['large_airport', 'medium_airport']). */
    types?: string[];
    /** Restrict to a 2-letter country code. */
    country_code?: string;
    /** Allow typo-tolerant matching (default: true). */
    fuzzy?: boolean;
}

/**
 * An airport returned by {@link search}, with ranking details.
 *
 * @example
 * ```typescript
 * const [best] = await search('new york');
 * console.log(best.iata, best.matchType); // "JFK" "city"
 * ```
 */
export interface AirportSearchResult extends Airport {
    /** Relevance score; higher is better. Only meaningful for ordering. */
    score: number;
    /** The field that produced the match. */
    matchType: SearchMatchType;
}

/** A date input accepted by the time functions: a Date, epoch milliseconds, or an ISO string. */
export type DateInput = Date | number | string;

/**
 * The local time at an airport for a given instant.
 *
 * @example
 * ```typescript
 * const t = await getLocalTime('JFK', '2026-11-10T12:00:00Z');
 * console.log(t?.iso);       // "2026-11-10T07:00:00-05:00"
 * console.log(t?.utcOffset); // -5
 * console.log(t?.isDst);     // false
 * ```
 */
export interface AirportLocalTime {
    /** IANA time zone of the airport (e.g., "America/New_York") */
    timeZone: string;
    /** Local date-time with offset in ISO 8601 form (e.g., "2026-11-10T07:00:00-05:00") */
    iso: string;
    /** Local calendar date, "YYYY-MM-DD" */
    date: string;
    /** Local wall-clock time, "HH:mm:ss" (24-hour) */
    time: string;
    /** UTC offset in hours at that instant (e.g., -5, 5.5) */
    utcOffset: number;
    /** UTC offset as a string (e.g., "-05:00", "+05:30") */
    utcOffsetString: string;
    /** Whether daylight saving time is in effect at that instant */
    isDst: boolean;
}

/** One instant shown at two airports, returned by {@link convertAirportTime}. */
export interface AirportTimeConversion {
    /** Local time at the first airport. */
    from: AirportLocalTime;
    /** Local time at the second airport. */
    to: AirportLocalTime;
    /** Hours the second airport is ahead of the first at that instant (negative when behind). */
    differenceHours: number;
}

/** Options for {@link formatAirportTime}: any Intl.DateTimeFormat option plus `date` and `locale`. */
export interface FormatAirportTimeOptions extends Intl.DateTimeFormatOptions {
    /** The instant to format (default: now). */
    date?: DateInput;
    /** BCP 47 locale (default: "en-US"). */
    locale?: string | string[];
    dateStyle?: 'full' | 'long' | 'medium' | 'short';
    timeStyle?: 'full' | 'long' | 'medium' | 'short';
}

// ============================================================================
// Internal State
// ============================================================================

let airportsData: Airport[] | null = null;
let iataIndex: Map<string, Airport[]> | null = null;
let icaoIndex: Map<string, Airport[]> | null = null;
let faaIndex: Map<string, Airport[]> | null = null;
let countryIndex: Map<string, Airport[]> | null = null;
let continentIndex: Map<string, Airport[]> | null = null;
let timezoneIndex: Map<string, Airport[]> | null = null;
let typeIndex: Map<string, Airport[]> | null = null;
let cityIndex: Map<string, Airport[]> | null = null;
let cityCodeIndex: Map<string, Airport[]> | null = null;
let airportIndex: Map<Airport, number> | null = null;
let importanceScores: number[] | null = null;
let searchKeys: SearchKey[] | null = null;
let searchIndex: SearchIndex | null = null;
const continentSortCache = new Map<string, Airport[]>();

interface SearchKey {
    name: string;
    nameTokens: string[];
    city: string;
    /** City without qualifiers: "Paris (Orly, Val-de-Marne)" -> "paris", "London, Essex" -> "london" */
    cityBase: string;
}

interface GeoEntry {
    lat: number;
    lon: number;
    index: number;
}

let geoData: GeoEntry[] | null = null;
let geoByLatitude: GeoEntry[] | null = null;

const DEG_TO_RAD: number = Math.PI / 180;
const EARTH_RADIUS_KM: number = 6371;

// ============================================================================
// Internal Helpers
// ============================================================================

/**
 * Converts degrees to radians.
 * @private
 */
function toRad(deg: number): number {
    return deg * DEG_TO_RAD;
}

/**
 * Computes the Haversine great-circle distance between two points.
 * @private
 */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return EARTH_RADIUS_KM * c;
}

/**
 * Decodes a base64 string into raw bytes.
 * Uses the `atob` global, available in both Node.js (16+) and browsers.
 * @private
 */
function base64ToBytes(base64: string): Uint8Array {
    // Node, Bun and Deno decode base64 natively and much faster than atob.
    const BufferCtor = (globalThis as { Buffer?: { from(input: string, encoding: string): Uint8Array } }).Buffer;
    if (BufferCtor) return BufferCtor.from(base64, 'base64');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

/**
 * Decompresses a gzip payload to text. Node's built-in zlib is used when available
 * (much faster than pako); the browser bundle falls back to pako.
 * @private
 */
function gunzipToText(bytes: Uint8Array): string {
    const getBuiltinModule = (globalThis as {
        process?: { getBuiltinModule?: (id: string) => { gunzipSync(input: Uint8Array): Uint8Array } };
    }).process?.getBuiltinModule;
    if (typeof getBuiltinModule === 'function') {
        try {
            return new TextDecoder().decode(getBuiltinModule('zlib').gunzipSync(bytes));
        } catch {
            // Edge runtimes can expose `process` without zlib; fall through to pako.
        }
    }
    return ungzip(bytes, { toText: true } as const);
}

/**
 * Rebuilds row objects from the columnar payload ({ field: values[] }).
 * Also accepts a plain array of records.
 * @private
 */
function fromColumns(parsed: Airport[] | Record<string, unknown[]>): Airport[] {
    if (Array.isArray(parsed)) return parsed;
    const fields = Object.keys(parsed);
    const columns = fields.map(f => parsed[f]);
    const length = columns.length > 0 ? columns[0].length : 0;
    const rows: Airport[] = new Array(length);
    for (let i = 0; i < length; i++) {
        const row: Record<string, unknown> = {};
        for (let f = 0; f < fields.length; f++) row[fields[f]] = columns[f][i];
        rows[i] = row as unknown as Airport;
    }
    return rows;
}

const SHARED_ROWS_KEY = Symbol.for('airport-data-js.rows');

/**
 * Rows shared by every copy of this module in the process, keyed by payload object.
 * In Node the CJS and ESM bundles load the same `payload.*.js` module, so an app that
 * ends up with both decompresses the data once. The full and lite payloads are
 * different objects, as are those of two installed versions, so they never mix.
 * Rows are never mutated: every public function returns copies.
 * @private
 */
function sharedRows(): WeakMap<CompressedPayload, Airport[]> {
    const holder = globalThis as { [SHARED_ROWS_KEY]?: WeakMap<CompressedPayload, Airport[]> };
    const existing = holder[SHARED_ROWS_KEY];
    if (existing instanceof WeakMap) return existing;
    const created = new WeakMap<CompressedPayload, Airport[]>();
    try {
        // Non-enumerable, so it stays out of the way of code that lists globals.
        Object.defineProperty(globalThis, SHARED_ROWS_KEY, { value: created, configurable: true, writable: true });
    } catch {
        // A frozen global (e.g. SES): each copy keeps its own rows.
    }
    return created;
}

/**
 * Decompresses the gzipped airport data into a usable array, or reuses the rows
 * another copy of this module already built from the same payload.
 * Lazy loads the data on first access.
 * @private
 */
function getData(): Airport[] {
    if (!airportsData) {
        const payload = getPayload();
        const shared = sharedRows();
        let rows = shared.get(payload);
        if (!rows) {
            rows = fromColumns(JSON.parse(gunzipToText(base64ToBytes(payload.gzip))));
            shared.set(payload, rows);
        }
        airportsData = rows;
        // The 1.2 MB base64 string is no longer needed once the rows exist.
        clearPayload();
    }
    return airportsData;
}

/**
 * Pre-computes geographic data (parsed lat/lon) for all airports.
 * @private
 */
function getGeoData(): GeoEntry[] {
    if (!geoData) {
        const data = getData();
        geoData = [];
        for (let i = 0; i < data.length; i++) {
            const airport = data[i];
            const { latitude: lat, longitude: lon } = airport;
            if (typeof lat === 'number' && typeof lon === 'number' && isFinite(lat) && isFinite(lon)) {
                geoData.push({ lat, lon, index: i });
            }
        }
    }
    return geoData;
}

/**
 * Geographic entries sorted by latitude, so nearby searches can binary-search the
 * latitude band instead of scanning all airports.
 * @private
 */
function getGeoByLatitude(): GeoEntry[] {
    if (!geoByLatitude) {
        geoByLatitude = [...getGeoData()].sort((a, b) => a.lat - b.lat);
    }
    return geoByLatitude;
}

/**
 * Builds an index of airports keyed by a field value.
 * @private
 */
function buildIndex(keyFn: (airport: Airport) => string | null | undefined): Map<string, Airport[]> {
    const index = new Map<string, Airport[]>();
    for (const airport of getData()) {
        const key = keyFn(airport);
        if (!key) continue;
        const list = index.get(key);
        if (list) list.push(airport);
        else index.set(key, [airport]);
    }
    return index;
}

/**
 * Builds and returns an index of airports by IATA code.
 * @private
 */
function getIataIndex(): Map<string, Airport[]> {
    if (!iataIndex) iataIndex = buildIndex(airport => airport.iata);
    return iataIndex;
}

/**
 * Builds and returns an index of airports by ICAO code.
 * @private
 */
function getIcaoIndex(): Map<string, Airport[]> {
    if (!icaoIndex) icaoIndex = buildIndex(airport => airport.icao);
    return icaoIndex;
}

/**
 * Builds and returns an index of airports by FAA location identifier.
 * @private
 */
function getFaaIndex(): Map<string, Airport[]> {
    if (!faaIndex) faaIndex = buildIndex(airport => airport.faa_code);
    return faaIndex;
}

/**
 * Builds and returns an index of airports by country code.
 * @private
 */
function getCountryIndex(): Map<string, Airport[]> {
    if (!countryIndex) countryIndex = buildIndex(airport => airport.country_code);
    return countryIndex;
}

/**
 * Builds and returns an index of airports by continent code.
 * @private
 */
function getContinentIndex(): Map<string, Airport[]> {
    if (!continentIndex) continentIndex = buildIndex(airport => airport.continent);
    return continentIndex;
}

/**
 * Builds and returns an index of airports by timezone.
 * @private
 */
function getTimezoneIndex(): Map<string, Airport[]> {
    // Keyed by the current name, so 'Europe/Kiev' and 'Europe/Kyiv' find the same airports.
    if (!timezoneIndex) timezoneIndex = buildIndex(airport => currentTimeZoneName(airport.time));
    return timezoneIndex;
}

/**
 * Builds and returns an index of airports by type.
 * @private
 */
function getTypeIndex(): Map<string, Airport[]> {
    if (!typeIndex) typeIndex = buildIndex(airport => airport.type ? airport.type.toLowerCase() : '');
    return typeIndex;
}

/**
 * Latin letters that NFD does not decompose, folded to ASCII before normalization.
 * @private
 */
const TRANSLITERATIONS: Record<string, string> = {
    'ø': 'o', 'ł': 'l', 'ß': 'ss', 'đ': 'd', 'æ': 'ae',
    'œ': 'oe', 'ð': 'd', 'þ': 'th', 'ı': 'i',
};

/**
 * Lowercases, strips diacritics (Zürich -> zurich), folds letters NFD cannot
 * decompose (Tromsø -> tromso), and collapses punctuation/whitespace.
 * @private
 */
function normalizeText(value: string): string {
    return value
        .toLowerCase()
        .replace(/[øłßđæœðþı]/g, character => TRANSLITERATIONS[character])
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

/**
 * Throws unless a query has at least 2 letters or digits, in any script.
 * @private
 */
function assertSearchable(query: string): void {
    const length = hasLocalScript(query) ? localLength(normalizeLocal(query)) : normalizeText(query).length;
    if (length < 2) {
        throw new ValidationError("Search query must contain at least 2 letters or digits.");
    }
}

/**
 * Strips qualifiers from a municipality name: "Paris (Orly, Val-de-Marne)" -> "Paris".
 * @private
 */
function cityBase(city: string): string {
    return city.split(/[(,]/)[0].trim();
}

/**
 * Builds and returns an index of airports by normalized city name.
 * @private
 */
function getCityIndex(): Map<string, Airport[]> {
    if (!cityIndex) {
        cityIndex = new Map();
        for (const airport of getData()) {
            if (!airport.city) continue;
            const keys = new Set([normalizeText(airport.city), normalizeText(cityBase(airport.city))]);
            for (const key of keys) {
                if (!key) continue;
                if (!cityIndex.has(key)) cityIndex.set(key, []);
                cityIndex.get(key)!.push(airport);
            }
        }
    }
    return cityIndex;
}

/**
 * Builds and returns an index of airports by IATA city/metro code.
 * @private
 */
function getCityCodeIndex(): Map<string, Airport[]> {
    if (!cityCodeIndex) {
        cityCodeIndex = new Map();
        for (const airport of getData()) {
            if (!airport.city_code) continue;
            if (!cityCodeIndex.has(airport.city_code)) cityCodeIndex.set(airport.city_code, []);
            cityCodeIndex.get(airport.city_code)!.push(airport);
        }
    }
    return cityCodeIndex;
}

/**
 * Pre-computes normalized name/city strings for search, aligned with getData() indices.
 * @private
 */
function getSearchKeys(): SearchKey[] {
    if (!searchKeys) {
        searchKeys = getData().map(airport => {
            const name = normalizeText(airport.airport || '');
            const city = airport.city || '';
            return {
                name,
                nameTokens: name.split(' ').filter(Boolean),
                city: normalizeText(city),
                cityBase: normalizeText(cityBase(city)),
            };
        });
    }
    return searchKeys;
}

/**
 * Builds and returns the index that finds candidate rows for {@link _search}.
 * @private
 */
function getSearchIndex(): SearchIndex {
    if (!searchIndex) {
        searchIndex = new SearchIndex(getSearchKeys(), getData().map(({ iata, icao }) => ({ iata: iata || '', icao: icao || '' })));
    }
    return searchIndex;
}

/**
 * Importance bonus used to break ties in ranking: bigger, scheduled airports first,
 * then airports with an IATA code, then longer runways (0-16 points).
 * Stays well below the gap between search tiers.
 * @private
 */
function importanceScore(airport: Airport): number {
    let score = airport.iata ? 15 : 0;
    if (typeof airport.runway_length === 'number' && airport.runway_length > 0) {
        score += Math.min(airport.runway_length, 16000) / 1000;
    }
    switch (airport.type) {
        case 'large_airport': score += 60; break;
        case 'medium_airport': score += 30; break;
        case 'small_airport': score += 10; break;
        case 'closed': score -= 100; break;
        default: score -= 10;
    }
    if (hasScheduledService(airport)) score += 40;
    return score;
}

/**
 * Returns the dataset index for each airport object (built once).
 * @private
 */
function getAirportIndex(): Map<Airport, number> {
    if (!airportIndex) {
        airportIndex = new Map();
        getData().forEach((airport, i) => airportIndex!.set(airport, i));
    }
    return airportIndex;
}

/**
 * Returns importance scores aligned with getData() (built once).
 * @private
 */
function getImportanceScores(): number[] {
    if (!importanceScores) importanceScores = getData().map(importanceScore);
    return importanceScores;
}

/**
 * Sorts airports by importance (descending), keeping dataset order for ties.
 * @private
 */
function sortByImportance(airports: Airport[]): Airport[] {
    const scores = getImportanceScores();
    const index = getAirportIndex();
    return airports
        .map((airport, i) => ({ airport, i, score: scores[index.get(airport)!] }))
        .sort((a, b) => b.score - a.score || a.i - b.i)
        .map(entry => entry.airport);
}

/**
 * Whether each query word starts a different name word ("john john" needs two "john"s).
 * A small bipartite match: a word takes a free name word, or moves its owner elsewhere.
 * @private
 */
function prefixesDistinctWords(qTokens: string[], nameTokens: string[]): boolean {
    if (qTokens.length > nameTokens.length) return false;
    const owner = new Map<number, number>(); // name word index -> query word index
    const place = (qi: number, seen: Set<number>): boolean => {
        for (let ni = 0; ni < nameTokens.length; ni++) {
            if (seen.has(ni) || !nameTokens[ni].startsWith(qTokens[qi])) continue;
            seen.add(ni);
            const current = owner.get(ni);
            if (current === undefined || place(current, seen)) {
                owner.set(ni, qi);
                return true;
            }
        }
        return false;
    };
    return qTokens.every((_, qi) => place(qi, new Set()));
}

/**
 * Levenshtein distance with an early exit once it exceeds `max`.
 * @private
 */
function boundedEditDistance(a: string, b: string, max: number): number {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = new Array<number>(b.length + 1);
    let curr = new Array<number>(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
        curr[0] = i;
        let rowMin = curr[0];
        for (let j = 1; j <= b.length; j++) {
            const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
            if (curr[j] < rowMin) rowMin = curr[j];
        }
        if (rowMin > max) return max + 1;
        [prev, curr] = [curr, prev];
    }
    return prev[b.length];
}

/**
 * Returns a shallow copy of an airport object to prevent mutation of cached data.
 * @private
 */
function copyAirport(airport: Airport): Airport {
    return { ...airport };
}

/**
 * Returns shallow copies of an array of airport objects.
 * @private
 */
function copyAirports(airports: Airport[]): Airport[] {
    return airports.map(a => ({ ...a }));
}

/**
 * Normalizes the `scheduled_service` field (boolean, or "TRUE"/"FALSE"/"yes"/"true" strings) to a boolean.
 * @private
 */
function hasScheduledService(airport: Airport): boolean {
    const value = airport.scheduled_service;
    if (typeof value === 'string') {
        const normalized = value.toLowerCase();
        return normalized === 'true' || normalized === 'yes';
    }
    return value === true;
}

/**
 * Validates a string against a regular expression and throws an error if it doesn't match.
 * @private
 */
function validateRegex(data: string, regex: RegExp, errorMessage: string): void {
    if (!regex.test(data)) {
        throw new ValidationError(errorMessage);
    }
}

/**
 * Trims and uppercases an airport/country/continent code, since the dataset stores
 * codes in uppercase. Accepts lowercase and padded input from callers and LLMs.
 * @private
 */
function normalizeCode(code: string): string {
    return typeof code === 'string' ? code.trim().toUpperCase() : code;
}

/**
 * A helper function to get an airport by either IATA or ICAO code.
 * @private
 */
async function _getAirportByCode(code: string): Promise<Airport | null> {
    if (typeof code !== 'string') return null;
    code = normalizeCode(code);

    if (/^[A-Z]{3}$/.test(code)) {
        const index = getIataIndex();
        const results = index.get(code);
        return results && results.length > 0 ? copyAirport(results[0]) : null;
    }

    if (/^[A-Z0-9]{4}$/.test(code)) {
        const index = getIcaoIndex();
        const results = index.get(code);
        return results && results.length > 0 ? copyAirport(results[0]) : null;
    }

    return null;
}

/**
 * A helper function to get an airport by either IATA or ICAO code
 * without defensive copying. For internal use where copies are not needed.
 * @private
 */
function _getAirportByCodeDirect(code: string): Airport | null {
    if (typeof code !== 'string') return null;
    code = normalizeCode(code);

    if (/^[A-Z]{3}$/.test(code)) {
        const index = getIataIndex();
        const results = index.get(code);
        return results && results.length > 0 ? results[0] : null;
    }

    if (/^[A-Z0-9]{4}$/.test(code)) {
        const index = getIcaoIndex();
        const results = index.get(code);
        return results && results.length > 0 ? results[0] : null;
    }

    return null;
}

/**
 * Set of allowed filter keys to prevent prototype pollution.
 * @private
 */
const ALLOWED_FILTER_KEYS = new Set<string>([
    'iata', 'icao', 'faa_code', 'time', 'utc', 'country_code', 'continent',
    'airport', 'city', 'city_code', 'latitude', 'longitude', 'elevation_ft',
    'type', 'scheduled_service', 'wikipedia', 'website',
    'runway_length', 'flightradar24_url', 'radarbox_url', 'flightaware_url',
    'has_scheduled_service', 'min_runway_ft'
]);

const NUMBER_FILTER_KEYS = new Set(['utc', 'latitude', 'longitude', 'min_runway_ft']);
const NULLABLE_NUMBER_FILTER_KEYS = new Set(['elevation_ft', 'runway_length']);
/** Filters stored uppercase in the dataset. */
const UPPERCASE_FILTER_KEYS = new Set(['country_code', 'continent', 'iata', 'icao', 'city_code', 'faa_code']);

/**
 * Validates a filter value and normalizes its case, throwing a clear error for bad types.
 * @private
 */
function normalizeFilterValue(key: string, value: unknown): unknown {
    if (key === 'scheduled_service') {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
            const normalized = value.toLowerCase();
            if (normalized === 'true' || normalized === 'yes') return true;
            if (normalized === 'false' || normalized === 'no') return false;
        }
        throw new ValidationError("Invalid value for filter 'scheduled_service'. Expected a boolean or \"TRUE\"/\"FALSE\".");
    }
    if (key === 'has_scheduled_service') {
        if (typeof value !== 'boolean') {
            throw new ValidationError("Invalid value for filter 'has_scheduled_service'. Expected a boolean.");
        }
        return value;
    }
    if (NUMBER_FILTER_KEYS.has(key)) {
        if (typeof value !== 'number' || !isFinite(value)) {
            throw new ValidationError(`Invalid value for filter '${key}'. Expected a finite number.`);
        }
        return value;
    }
    if (NULLABLE_NUMBER_FILTER_KEYS.has(key)) {
        if (value === null) return null;
        if (typeof value !== 'number' || !isFinite(value)) {
            throw new ValidationError(`Invalid value for filter '${key}'. Expected a finite number or null.`);
        }
        return value;
    }
    if (typeof value !== 'string') {
        throw new ValidationError(`Invalid value for filter '${key}'. Expected a string.`);
    }
    if (UPPERCASE_FILTER_KEYS.has(key)) return value.trim().toUpperCase();
    if (key === 'type') return value.trim().toLowerCase();
    return value;
}

/** @private */
function assertFilterObject(filters: unknown): asserts filters is AirportFilters {
    if (filters === null || typeof filters !== 'object' || Array.isArray(filters)) {
        throw new ValidationError("Invalid filters. Provide an object of filter criteria.");
    }
}

/** True if any filter has a value (undefined values are ignored, as in findAirports). */
function hasActiveFilters(filters: AirportFilters): boolean {
    return Object.values(filters).some(v => v !== undefined);
}

/**
 * Resolves filters to a candidate list, narrowed by index where possible, and a check for the rest.
 * @private
 */
function prepareFilters(filters: AirportFilters): { candidates: Airport[]; matches: (airport: Airport) => boolean } {
    assertFilterObject(filters);

    const activeFilters: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(filters)) {
        if (value === undefined) continue;
        if (!ALLOWED_FILTER_KEYS.has(key)) {
            throw new ValidationError(`Unrecognized filter key: '${key}'. Allowed keys: ${[...ALLOWED_FILTER_KEYS].join(', ')}`);
        }
        activeFilters[key] = normalizeFilterValue(key, value);
    }
    const filterKeys = Object.keys(activeFilters);

    let candidateSet: Airport[] | null = null;

    for (const key of filterKeys) {
        const filterValue = activeFilters[key];
        let indexed: Airport[] | null = null;

        switch (key) {
            case 'country_code':
                indexed = getCountryIndex().get(filterValue as string) || [];
                break;
            case 'continent':
                indexed = getContinentIndex().get(filterValue as string) || [];
                break;
            case 'type':
                indexed = getTypeIndex().get(filterValue as string) || [];
                break;
            case 'time':
                // Same key as the index: 'Europe/Kiev' finds the 'Europe/Kyiv' airports.
                indexed = getTimezoneIndex().get(currentTimeZoneName(String(filterValue).trim())) || [];
                break;
            case 'iata':
                indexed = getIataIndex().get(filterValue as string) || [];
                break;
            case 'icao':
                indexed = getIcaoIndex().get(filterValue as string) || [];
                break;
        }

        if (indexed !== null) {
            if (candidateSet === null) {
                candidateSet = indexed;
            } else {
                const refSet = new Set(indexed);
                candidateSet = candidateSet.filter(a => refSet.has(a));
            }
        }
    }

    const matches = (airport: Airport): boolean => {
        for (const key of filterKeys) {
            const filterValue = activeFilters[key];
            switch (key) {
                case 'country_code':
                case 'continent':
                case 'time':
                case 'iata':
                case 'icao':
                    if (candidateSet !== null) break;
                    if (!Object.prototype.hasOwnProperty.call(airport, key) || (airport as unknown as Record<string, unknown>)[key] !== filterValue) return false;
                    break;

                case 'type':
                    if (candidateSet !== null) break;
                    if (!Object.prototype.hasOwnProperty.call(airport, key) || (airport as unknown as Record<string, unknown>)[key] !== filterValue) return false;
                    break;

                case 'scheduled_service':
                case 'has_scheduled_service': {
                    if (hasScheduledService(airport) !== (filterValue as boolean)) return false;
                    break;
                }

                case 'min_runway_ft': {
                    const runwayLength = airport.runway_length ?? 0;
                    if (runwayLength < (filterValue as number)) return false;
                    break;
                }

                default:
                    if (!Object.prototype.hasOwnProperty.call(airport, key) || (airport as unknown as Record<string, unknown>)[key] !== filterValue) return false;
            }
        }
        return true;
    };

    return { candidates: candidateSet ?? getData(), matches };
}

/**
 * Internal implementation of findAirports that returns references (no copies).
 * @private
 */
function _findAirportsInternal(filters: AirportFilters = {}): Airport[] {
    const { candidates, matches } = prepareFilters(filters);
    return candidates.filter(matches);
}

/**
 * Counts matching airports without building a result array.
 * @private
 */
function _countAirports(filters: AirportFilters): number {
    const { candidates, matches } = prepareFilters(filters);
    let count = 0;
    for (const airport of candidates) if (matches(airport)) count++;
    return count;
}

// ============================================================================
// Dataset Loading
// ============================================================================

/**
 * Loads the airport rows at startup or during idle time. The first call
 * decompresses the data synchronously. Lookup indexes remain lazy.
 * Repeated calls reuse the same rows.
 */
export async function preload(): Promise<void> {
    getData();
}

export { preload as warmUp };

/** Returns whether this entry point has loaded its rows, without loading them. */
export function isDataLoaded(): boolean {
    return airportsData !== null;
}

// ============================================================================
// Core Search Functions
// ============================================================================

/**
 * Finds airports by their 3-letter IATA code.
 *
 * @param iataCode - The IATA code of the airport (e.g., 'LHR').
 * @returns Array of matching airport objects.
 * @throws If the IATA code format is invalid or no data is found.
 *
 * @example
 * ```typescript
 * const [airport] = await getAirportByIata('LHR');
 * console.log(airport.airport); // "London Heathrow Airport"
 * console.log(airport.country_code); // "GB"
 * ```
 */
export async function getAirportByIata(iataCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(iataCode);
    validateRegex(code, /^[A-Z]{3}$/, "Invalid IATA format. Please provide a 3-letter code, e.g., 'AAA'.");
    const index = getIataIndex();
    const results = index.get(code) || [];
    if (results.length === 0) {
        throw new AirportNotFoundError(`No data found for IATA code: ${code}`, [code]);
    }
    return copyAirports(results);
}

/**
 * Finds airports by their 4-character ICAO code.
 *
 * @param icaoCode - The ICAO code of the airport (e.g., 'EGLL').
 * @returns Array of matching airport objects.
 * @throws If the ICAO code format is invalid or no data is found.
 *
 * @example
 * ```typescript
 * const [airport] = await getAirportByIcao('EGLL');
 * console.log(airport.airport); // "London Heathrow Airport"
 * ```
 */
export async function getAirportByIcao(icaoCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(icaoCode);
    validateRegex(code, /^[A-Z0-9]{4}$/, "Invalid ICAO format. Please provide a 4-character code, e.g., 'NTGA'.");
    const index = getIcaoIndex();
    const results = index.get(code) || [];
    if (results.length === 0) {
        throw new AirportNotFoundError(`No data found for ICAO code: ${code}`, [code]);
    }
    return copyAirports(results);
}

/**
 * Finds airports by their 3-character FAA location identifier.
 *
 * @param faaCode - The FAA location identifier (e.g., '80F').
 * @returns Array of matching airport objects.
 * @throws If the FAA code format is invalid or no data is found.
 *
 * @example
 * ```typescript
 * const [airport] = await getAirportByFaaCode('80F');
 * console.log(airport.airport); // "Antlers Airport"
 * ```
 */
export async function getAirportByFaaCode(faaCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(faaCode);
    validateRegex(code, /^[A-Z0-9]{3}$/, "Invalid FAA code format. Please provide a 3-character alphanumeric code, e.g., '80F'.");
    const results = getFaaIndex().get(code) || [];
    if (results.length === 0) {
        throw new AirportNotFoundError(`No data found for FAA code: ${code}`, [code]);
    }
    return copyAirports(results);
}

/**
 * Finds airports by IATA, ICAO, or FAA location code.
 *
 * Lookup precedence:
 * 1. 4-character alphanumeric codes are matched against ICAO codes.
 * 2. 3-character codes are matched against IATA codes first (letters only),
 *    then against FAA location identifiers.
 *
 * @param airportCode - A 3-character IATA/FAA code or 4-character ICAO code.
 * @returns Array of matching airport objects.
 * @throws If the code format is invalid or no data is found.
 *
 * @example
 * ```typescript
 * const [lhr] = await getAirportByAnyCode('LHR');  // IATA
 * const [egll] = await getAirportByAnyCode('EGLL'); // ICAO
 * const [antlers] = await getAirportByAnyCode('80F'); // FAA
 * ```
 */
export async function getAirportByAnyCode(airportCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(airportCode);
    validateRegex(code, /^[A-Z0-9]{3,4}$/, "Invalid airport code format. Please provide a 3-character IATA/FAA code or 4-character ICAO code.");
    let results: Airport[] = [];
    if (code.length === 4) {
        results = getIcaoIndex().get(code) || [];
    } else {
        if (/^[A-Z]{3}$/.test(code)) {
            results = getIataIndex().get(code) || [];
        }
        if (results.length === 0) {
            results = getFaaIndex().get(code) || [];
        }
    }
    if (results.length === 0) {
        throw new AirportNotFoundError(`No data found for airport code: ${code}`, [code]);
    }
    return copyAirports(results);
}

/**
 * Finds airports by their 2-letter ISO country code.
 * Uses a pre-built index for O(1) lookup.
 *
 * @param countryCode - The ISO 3166-1 alpha-2 country code (e.g., 'US').
 * @returns Array of matching airport objects.
 * @throws If the country code format is invalid or no data is found.
 *   In v5 this returns `[]` when nothing matches; see {@link setFutureFlags}.
 *
 * @example
 * ```typescript
 * const airports = await getAirportByCountryCode('US');
 * console.log(airports.length); // 19000+
 * ```
 */
export async function getAirportByCountryCode(countryCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(countryCode);
    validateRegex(code, /^[A-Z]{2}$/, "Invalid Country Code format. Please provide a 2-letter code, e.g., 'US'.");
    const index = getCountryIndex();
    const results = index.get(code) || [];
    if (results.length === 0) {
        return noMatches('getAirportByCountryCode', new AirportNotFoundError(`No data found for Country Code: ${code}`, [code]));
    }
    return copyAirports(results);
}

/**
 * Finds airports by their 2-letter continent code.
 * Uses a pre-built index for O(1) lookup.
 *
 * Valid continent codes: AF (Africa), AN (Antarctica), AS (Asia),
 * EU (Europe), NA (North America), OC (Oceania), SA (South America).
 *
 * @param continentCode - The continent code (e.g., 'AS' for Asia).
 * @returns Array of matching airport objects.
 * @throws If the continent code format is invalid or no data is found.
 *   In v5 this returns `[]` when nothing matches; see {@link setFutureFlags}.
 *
 * @example
 * ```typescript
 * const airports = await getAirportByContinent('EU');
 * console.log(airports.every(a => a.continent === 'EU')); // true
 * ```
 */
export async function getAirportByContinent(continentCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(continentCode);
    validateRegex(code, /^[A-Z]{2}$/, "Invalid Continent Code format. Please provide a 2-letter code, e.g., 'AS'.");
    const index = getContinentIndex();
    const results = index.get(code) || [];
    if (results.length === 0) {
        return noMatches('getAirportByContinent', new AirportNotFoundError(`No data found for Continent Code: ${continentCode}`, [code]));
    }
    return copyAirports(results);
}

/**
 * Searches for airports by name. Case- and accent-insensitive partial matching
 * ("Zurich" matches "Zürich"). For city-aware, ranked results use {@link search}.
 *
 * @param query - The name or partial name to search for (2-100 characters).
 * @returns Array of matching airport objects.
 * @throws If the query is too short or too long.
 *
 * @example
 * ```typescript
 * const airports = await searchByName('Heathrow');
 * console.log(airports[0].iata); // "LHR"
 * ```
 */
export async function searchByName(query: string = ''): Promise<Airport[]> {
    if (typeof query !== 'string') {
        throw new ValidationError("Search query must be a string.");
    }
    if (query.length > 100) {
        throw new ValidationError("Search query must not exceed 100 characters.");
    }
    assertSearchable(query);
    if (hasLocalScript(query)) {
        const localQuery = normalizeLocal(query);
        const results: Airport[] = [];
        for (const [code, names] of localAirportNames()) {
            const airport = names.some(name => name.includes(localQuery)) ? airportWithLocalNames(code) : undefined;
            if (airport) results.push(airport);
        }
        const index = getAirportIndex();
        if (results.length > 0) return copyAirports(results.sort((a, b) => index.get(a)! - index.get(b)!));
    }
    const normalizedQuery = normalizeText(query);
    if (normalizedQuery.length < 2) return [];
    const keys = getSearchKeys();
    const results = getData().filter((_, i) => keys[i].name.includes(normalizedQuery));
    return copyAirports(results);
}

/**
 * Finds airports within a specified radius of a geographic point.
 * Uses a bounding-box pre-filter to skip expensive Haversine calculations for distant airports.
 *
 * @param lat - Latitude of the center point (-90 to 90).
 * @param lon - Longitude of the center point (-180 to 180).
 * @param radiusKm - The search radius in kilometers (default: 100).
 * @param limit - Optional maximum number of results to return (nearest first).
 * @returns Airports within the radius, nearest first, each with its `distance` in kilometers.
 *
 * @example
 * ```typescript
 * // Find airports within 50km of central London
 * const airports = await findNearbyAirports(51.5074, -0.1278, 50);
 * console.log(airports[0].iata, airports[0].distance); // "LHR" 23.3
 * ```
 */
export async function findNearbyAirports(lat: number, lon: number, radiusKm: number = 100, limit?: number): Promise<AirportWithDistance[]> {
    if (typeof lat !== 'number' || !isFinite(lat) || lat < -90 || lat > 90) {
        throw new ValidationError("Invalid latitude. Must be a finite number between -90 and 90.");
    }
    if (typeof lon !== 'number' || !isFinite(lon) || lon < -180 || lon > 180) {
        throw new ValidationError("Invalid longitude. Must be a finite number between -180 and 180.");
    }
    if (typeof radiusKm !== 'number' || !isFinite(radiusKm) || radiusKm <= 0) {
        throw new ValidationError("Invalid radius. Must be a positive finite number in kilometers.");
    }
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
        throw new ValidationError("Invalid limit. Must be a positive integer.");
    }

    const data = getData();
    // Entries are sorted by latitude so we only visit the band inside the search box.
    const geo = getGeoByLatitude();

    const latDelta = radiusKm / 111;
    const cosLat = Math.cos(toRad(lat));
    const sinLatDelta = Math.sin(toRad(latDelta));
    // Exact longitude half-width of the search circle. A circle that contains a pole
    // (or is wider than a hemisphere) covers every longitude, so skip the pre-filter.
    const checkLon = latDelta < 90 && sinLatDelta < cosLat;
    const lonDelta = checkLon ? Math.asin(sinLatDelta / cosLat) * 180 / Math.PI : 360;

    const minLat = lat - latDelta;
    const maxLat = lat + latDelta;

    // Binary-search the first entry at or above minLat.
    let low = 0;
    let high = geo.length;
    while (low < high) {
        const mid = (low + high) >>> 1;
        if (geo[mid].lat < minLat) low = mid + 1;
        else high = mid;
    }

    const results: AirportWithDistance[] = [];

    for (let i = low; i < geo.length; i++) {
        const g = geo[i];
        if (g.lat > maxLat) break;
        // Compare the wrapped longitude difference so the box spans the ±180° antimeridian.
        if (checkLon && Math.abs(((g.lon - lon + 540) % 360) - 180) > lonDelta) continue;

        const distance = haversineDistance(lat, lon, g.lat, g.lon);
        if (distance <= radiusKm) {
            results.push({ ...data[g.index], distance });
        }
    }

    return results.sort((a, b) => a.distance - b.distance).slice(0, limit ?? Infinity);
}

/**
 * Finds airports by their type classification.
 * Uses a pre-built index for O(1) lookup on exact matches.
 *
 * Valid types: "large_airport", "medium_airport", "small_airport", "heliport",
 * "seaplane_base", "closed". Pass "airport" to match all airport types.
 *
 * @param type - The type of airport to filter by (case-insensitive).
 * @returns Array of matching airport objects.
 * @throws If the type is not a non-empty string.
 *
 * @example
 * ```typescript
 * const largeAirports = await getAirportsByType('large_airport');
 * console.log(largeAirports.length); // 300+
 * ```
 */
export async function getAirportsByType(type: string = '', limit?: number): Promise<Airport[]> {
    if (typeof type !== 'string' || type.length === 0) {
        throw new ValidationError("Invalid type provided.");
    }
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
        throw new ValidationError("Invalid limit. Must be a positive integer.");
    }
    const lowerCaseType = type.toLowerCase();
    const index = getTypeIndex();
    const cap = limit !== undefined ? limit : Infinity;

    const exactResults = index.get(lowerCaseType);
    if (exactResults) {
        return copyAirports(exactResults.slice(0, cap));
    }

    if (lowerCaseType === 'airport') {
        const results: Airport[] = [];
        for (const [key, airports] of index) {
            if (key.includes('airport')) {
                results.push(...airports);
                if (results.length >= cap) break;
            }
        }
        return copyAirports(results.slice(0, cap));
    }

    return [];
}

/**
 * Calculates the great-circle distance between two airports using the Haversine formula.
 *
 * @param code1 - The IATA or ICAO code of the first airport.
 * @param code2 - The IATA or ICAO code of the second airport.
 * @returns The distance in kilometers, or null if an airport is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 *
 * @example
 * ```typescript
 * const km = await calculateDistance('LHR', 'JFK');
 * console.log(Math.round(km!)); // 5541
 * ```
 */
export async function calculateDistance(code1: string, code2: string): Promise<number | null> {
    const airport1 = _getAirportByCodeDirect(code1);
    const airport2 = _getAirportByCodeDirect(code2);

    if (!airport1 || !airport2) {
        return unknownAirport('calculateDistance', missingCodes([code1, airport1], [code2, airport2]));
    }

    return haversineDistance(airport1.latitude, airport1.longitude, airport2.latitude, airport2.longitude);
}

/**
 * The codes whose lookup found no airport.
 * @private
 */
function missingCodes(...lookups: Array<[code: string, found: unknown]>): string[] {
    return lookups.filter(([, found]) => !found).map(([code]) => code);
}

/** @private */
function _distanceAndBearing(from: Airport, to: Airport): DistanceAndBearing {
    return {
        distanceKm: haversineDistance(from.latitude, from.longitude, to.latitude, to.longitude),
        initialBearing: initialBearing(from, to),
        // The direction of travel on arrival is the way back, reversed.
        finalBearing: from.latitude === to.latitude && from.longitude === to.longitude
            ? 0
            : (initialBearing(to, from) + 180) % 360,
    };
}

/**
 * Calculates the great-circle distance between two airports and the bearings along it.
 * On a great circle the bearing changes on the way, so departure and arrival differ.
 *
 * @param fromCode - The IATA or ICAO code of the departure airport.
 * @param toCode - The IATA or ICAO code of the arrival airport.
 * @returns Distance and bearings (all 0 for the same airport), or null if an airport is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 *
 * @example
 * ```typescript
 * const leg = await distanceAndBearing('LHR', 'JFK');
 * console.log(Math.round(leg!.distanceKm));     // 5541
 * console.log(Math.round(leg!.initialBearing)); // 288
 * console.log(Math.round(leg!.finalBearing));   // 231
 * ```
 */
export async function distanceAndBearing(fromCode: string, toCode: string): Promise<DistanceAndBearing | null> {
    const from = _getAirportByCodeDirect(fromCode);
    const to = _getAirportByCodeDirect(toCode);
    if (!from || !to) return unknownAirport('distanceAndBearing', missingCodes([fromCode, from], [toCode, to]));
    return _distanceAndBearing(from, to);
}

// ============================================================================
// GeoJSON
// ============================================================================

function toFeature<T extends Airport>(airport: T): AirportFeature<T> {
    const { latitude, longitude, ...properties } = airport;
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [longitude, latitude] }, properties };
}

/**
 * Converts airports, such as the results of any lookup, to a GeoJSON FeatureCollection of
 * points. Extra fields on the results (`distance`, `score`) are kept as properties.
 *
 * @param airports - Airport objects. Nulls, as returned by {@link getMultipleAirports}, are skipped.
 * @returns A FeatureCollection with one Point per airport.
 * @throws If `airports` is not an array.
 *
 * @example
 * ```typescript
 * const geojson = airportsToGeoJSON(await getAirportsByCity('London'));
 * L.geoJSON(geojson).addTo(map);
 * ```
 */
export function airportsToGeoJSON<T extends Airport>(airports: ReadonlyArray<T | null>): GeoJSONFeatureCollection<AirportFeature<T>> {
    if (!Array.isArray(airports)) {
        throw new ValidationError("Airports must be an array of airport objects.");
    }
    const present = (airports as ReadonlyArray<T | null>).filter((airport): airport is T => airport !== null);
    return { type: 'FeatureCollection', features: present.map(toFeature) };
}

/**
 * Builds a GeoJSON FeatureCollection for a route: one great-circle line per leg, then one
 * point per airport. A leg that crosses the antimeridian is a MultiLineString cut at ±180°.
 *
 * @param codes - IATA or ICAO codes in travel order (2-100).
 * @returns A FeatureCollection of leg lines followed by airport points.
 * @throws If there are fewer than 2 or more than 100 codes, or any airport is not found.
 *
 * @example
 * ```typescript
 * const route = await getRouteGeoJSON(['LHR', 'SIN', 'SYD']);
 * console.log(route.features.length);        // 5 (2 legs, 3 airports)
 * console.log(route.features[0].properties); // { from: "LHR", to: "SIN", distanceKm: ..., ... }
 * ```
 */
export async function getRouteGeoJSON(codes: string[] = []): Promise<GeoJSONFeatureCollection<RouteLegFeature | AirportFeature>> {
    if (!Array.isArray(codes) || codes.length < 2) {
        throw new ValidationError("Codes must be an array with at least 2 airport codes.");
    }
    if (codes.length > 100) {
        throw new ValidationError("Too many codes for a route. Maximum allowed is 100.");
    }
    const found = codes.map(code => _getAirportByCodeDirect(code));
    const invalidCodes = codes.filter((_, i) => found[i] === null);
    if (invalidCodes.length > 0) {
        throw new AirportNotFoundError(`Invalid or not found airport codes: ${invalidCodes.join(', ')}`, invalidCodes);
    }
    const airports = found as Airport[];
    const legs = airports.slice(1).map((to, i): RouteLegFeature => ({
        type: 'Feature',
        geometry: greatCircleGeometry(airports[i], to),
        properties: { from: normalizeCode(codes[i]), to: normalizeCode(codes[i + 1]), ..._distanceAndBearing(airports[i], to) },
    }));
    return { type: 'FeatureCollection', features: [...legs, ...[...new Set(airports)].map(toFeature)] };
}

/**
 * Provides autocomplete suggestions based on a partial query.
 * Matches IATA/ICAO codes, city names, city codes, and airport names, ranked like {@link search}
 * (major airports with scheduled service first). Returns up to 10 results.
 *
 * @param query - The partial query string (2-100 characters).
 * @returns Array of up to 10 matching airports.
 *
 * @example
 * ```typescript
 * const suggestions = await getAutocompleteSuggestions('Lon');
 * // Returns airports matching "Lon" (London Heathrow, London Gatwick, etc.)
 * ```
 */
export async function getAutocompleteSuggestions(query: string = ''): Promise<Airport[]> {
    if (typeof query !== 'string' || query.length < 2 || query.length > 100) {
        return [];
    }
    return _search(query, { limit: 10, fuzzy: false }).map(({ airport }) => copyAirport(airport));
}

// ============================================================================
// City & Ranked Search
// ============================================================================

/**
 * Former, English, and local city names that differ from the municipality stored in the data,
 * mapped to IATA city codes (keys are normalized: lowercase, no accents).
 * @private
 */
const CITY_ALIASES: Record<string, string[]> = {
    // Former names
    'bangalore': ['BLR'], 'bombay': ['BOM'], 'madras': ['MAA'], 'calcutta': ['CCU'],
    'poona': ['PNQ'], 'trivandrum': ['TRV'], 'cochin': ['COK'], 'peking': ['BJS'],
    'canton': ['CAN'], 'saigon': ['SGN'], 'rangoon': ['RGN'], 'kiev': ['IEV'],
    'leningrad': ['LED'],
    // English names where the data uses a local or district name
    'delhi': ['DEL'], 'goa': ['GOI', 'GOX'], 'athens': ['ATH'], 'brussels': ['BRU'],
    'taipei': ['TPE'], 'nagoya': ['NGO'], 'macau': ['MFM'], 'macao': ['MFM'],
    'florence': ['FLR'], 'venice': ['VCE'], 'naples': ['NAP'], 'cologne': ['CGN'],
    'saint petersburg': ['LED'], 'st petersburg': ['LED'], 'rio': ['RIO'], 'izmir': ['IZM'],
    // Local names where the data uses the English name
    'roma': ['ROM'], 'milano': ['MIL'], 'moskva': ['MOW'], 'wien': ['VIE'],
    'praha': ['PRG'], 'lisboa': ['LIS'], 'geneve': ['GVA'], 'bruxelles': ['BRU'],
    'munchen': ['MUC'], 'koln': ['CGN'],
};

/** City codes for an alias; ignores inherited keys such as "constructor". @private */
function cityAliases(key: string): string[] {
    return Object.prototype.hasOwnProperty.call(CITY_ALIASES, key) ? CITY_ALIASES[key] : [];
}

const MATCH_SCORES: Record<SearchMatchType, number> = {
    iata: 10000,
    icao: 9500,
    city_code: 9000,
    city: 8000,
    name: 0, // name scores are tiered below
    fuzzy: 1000,
};

/** Airports with a city code, or the airport with that IATA code if there are none. @private */
function airportsOfCity(code: string): Airport[] {
    return getCityCodeIndex().get(code) ?? getIataIndex().get(code) ?? [];
}

/** The airport for a code in {@link localAirportNames}, if this dataset has it (lite may not). @private */
function airportWithLocalNames(code: string): Airport | undefined {
    return (code.length === 3 ? getIataIndex() : getIcaoIndex()).get(code)?.[0];
}

/**
 * Ranked search for a query with non-Latin letters, against city and airport names in
 * their own scripts. Scores use the same tiers as {@link _search}. Every match is returned.
 * @private
 */
function _searchLocalNames(query: string, passes: (airport: Airport) => boolean): Array<{ airport: Airport; score: number; matchType: SearchMatchType }> {
    const q = normalizeLocal(query);
    if (localLength(q) < 2) return [];
    const words = q.split(' ');
    const data = getData();
    const index = getAirportIndex();
    const importance = getImportanceScores();
    const best = new Map<number, { airport: Airport; score: number; matchType: SearchMatchType }>();
    const add = (airport: Airport, tier: number, matchType: SearchMatchType): void => {
        if (!passes(airport)) return;
        const i = index.get(airport)!;
        const score = tier + importance[i];
        const known = best.get(i);
        if (!known || known.score < score) best.set(i, { airport, score, matchType });
    };

    for (const [name, codes] of localCityCodes()) {
        if (!name.startsWith(q)) continue;
        for (const code of codes) {
            for (const airport of airportsOfCity(code)) {
                add(airport, name === q ? MATCH_SCORES.city : 7000, 'city');
            }
        }
    }

    const keys = getSearchKeys();
    for (const [code, names] of localAirportNames()) {
        const airport = airportWithLocalNames(code);
        if (!airport) continue;
        if (names.some(name => name.startsWith(q))) {
            add(airport, 6500, 'name');
        } else {
            // Every word must appear, in the local or the Latin names ("東京 Haneda").
            const key = keys[index.get(airport)!];
            const text = [...names, key.name, key.city].join('\n');
            if (words.every(word => text.includes(word))) add(airport, 4000, 'name');
        }
    }

    return [...best].sort(([a, x], [b, y]) => y.score - x.score || a - b).map(([, entry]) => entry);
}

/**
 * With fewer rows than this left by the country and type filters, scoring them all is
 * cheaper than looking up candidates in the whole dataset.
 * @private
 */
const MAX_ROWS_TO_SCAN = 1000;

/**
 * The rows left by the country and type filters if there are few of them, else null.
 * @private
 */
function filteredRows(countryCode: string | undefined, types: Set<string> | null): number[] | null {
    const lists: Airport[][] = [];
    if (countryCode) lists.push(getCountryIndex().get(countryCode) ?? []);
    if (types) lists.push([...types].flatMap(type => getTypeIndex().get(type) ?? []));
    if (lists.length === 0) return null;
    const smallest = lists.reduce((a, b) => (b.length < a.length ? b : a));
    if (smallest.length > MAX_ROWS_TO_SCAN) return null;
    const index = getAirportIndex();
    return smallest.map(airport => index.get(airport)!);
}

/**
 * Internal ranked search returning references (no copies).
 * @private
 */
function _search(query: string, options: SearchOptions = {}): Array<{ airport: Airport; score: number; matchType: SearchMatchType }> {
    const limit = options.limit ?? 10;
    const allowFuzzy = options.fuzzy !== false;
    const typeFilter = options.types && options.types.length > 0 ? new Set(options.types.map(t => t.trim().toLowerCase())) : null;

    const passes = (airport: Airport): boolean =>
        !(options.scheduledOnly && !hasScheduledService(airport)) &&
        !(typeFilter && !typeFilter.has((airport.type || '').toLowerCase())) &&
        !(options.country_code && airport.country_code !== options.country_code);

    if (hasLocalScript(query)) {
        const local = _searchLocalNames(query, passes);
        if (local.length > 0) return local.slice(0, limit);
        // Otherwise use the Latin part of a mixed query ("ท่าอากาศยาน Phuket"), if any.
    }

    const q = normalizeText(query);
    if (q.length < 2) return [];
    const upper = query.trim().toUpperCase();
    const qTokens = q.split(' ');
    const maxEdits = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0;

    const data = getData();
    const keys = getSearchKeys();
    const scores = getImportanceScores();
    const scored: Array<{ airport: Airport; score: number; matchType: SearchMatchType; i: number }> = [];
    const matchedCityCodes = new Set<string>(cityAliases(q));

    // Multi-word typos ("john f kenedy"): every query word must match some name word,
    // either as a prefix (0 edits) or within the word's own typo budget, and the summed
    // edits must stay within the whole query's budget.
    const tokenDistances = new Map<string, number>();
    const tokenDistance = (token: string, target: string): number => {
        const cacheKey = `${token} ${target}`;
        let d = tokenDistances.get(cacheKey);
        if (d === undefined) {
            if (target.startsWith(token)) {
                d = 0;
            } else {
                const budget = token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0;
                d = boundedEditDistance(token, target, budget);
                if (d > budget) d = maxEdits + 1;
            }
            tokenDistances.set(cacheKey, d);
        }
        return d;
    };
    // Every query word must match a different name word; the edits add up and the total
    // must stay within the query's budget ("john f kenedy" -> John F. Kennedy, but not
    // "john john kenedy", which has one "john" too many). The cheapest assignment wins.
    const multiTokenDistance = (nameTokens: string[]): number => {
        if (qTokens.length > nameTokens.length) return maxEdits + 1;
        const candidates: Array<Array<[number, number]>> = [];
        for (const token of qTokens) {
            const options: Array<[number, number]> = [];
            nameTokens.forEach((n, j) => {
                const d = tokenDistance(token, n);
                if (d <= maxEdits) options.push([d, j]);
            });
            if (options.length === 0) return maxEdits + 1;
            options.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            candidates.push(options);
        }
        // Words with the fewest options first, so dead ends are found early.
        const order = candidates.map((_, k) => k).sort((a, b) => candidates[a].length - candidates[b].length);
        let best = maxEdits + 1;
        const used = new Set<number>();
        const assign = (pos: number, total: number): void => {
            if (total >= best) return;
            if (pos === order.length) { best = total; return; }
            for (const [d, j] of candidates[order[pos]]) {
                if (total + d >= best) break;
                if (used.has(j)) continue;
                used.add(j);
                assign(pos + 1, total + d);
                used.delete(j);
            }
        };
        assign(0, 0);
        return best;
    };

    const scoreRow = (i: number, allowFuzzy: boolean): void => {
        const airport = data[i];
        if (!passes(airport)) return;

        const key = keys[i];
        let score = -1;
        let matchType: SearchMatchType = 'name';

        if (airport.iata && airport.iata === upper) {
            score = MATCH_SCORES.iata; matchType = 'iata';
        } else if (airport.icao && airport.icao === upper) {
            score = MATCH_SCORES.icao; matchType = 'icao';
        } else if (airport.city_code && airport.city_code === upper && upper.length === 3) {
            score = MATCH_SCORES.city_code; matchType = 'city_code';
        } else if (key.city && (key.city === q || key.cityBase === q)) {
            score = MATCH_SCORES.city; matchType = 'city';
            if (airport.city_code && airport.type !== 'closed') matchedCityCodes.add(airport.city_code);
        } else if (key.city && key.city.startsWith(q)) {
            score = 7000; matchType = 'city';
        } else if (key.name.startsWith(q)) {
            score = 6500; matchType = 'name';
        } else if (qTokens.every(t => key.nameTokens.some(n => n.startsWith(t)))
            && (qTokens.length === 1 || prefixesDistinctWords(qTokens, key.nameTokens))) {
            score = 5000; matchType = 'name';
        } else if (key.name.includes(q) || (key.city && key.city.includes(q))) {
            score = 4000; matchType = key.name.includes(q) ? 'name' : 'city';
        } else if (airport.iata && q.length === 2 && airport.iata.startsWith(upper)) {
            score = 3000; matchType = 'iata';
        } else if (airport.icao && upper.length >= 3 && airport.icao.startsWith(upper)) {
            score = 3000; matchType = 'icao';
        } else if (allowFuzzy && maxEdits > 0) {
            let best = maxEdits + 1;
            if (key.city) best = boundedEditDistance(q, key.city, maxEdits);
            if (best > 0) {
                if (qTokens.length === 1) {
                    for (const token of key.nameTokens) {
                        const d = boundedEditDistance(q, token, maxEdits);
                        if (d < best) best = d;
                        if (best <= 1) break;
                    }
                } else {
                    best = Math.min(best, multiTokenDistance(key.nameTokens));
                }
            }
            if (best <= maxEdits) {
                score = MATCH_SCORES.fuzzy - best * 200; matchType = 'fuzzy';
            }
        }

        if (score < 0) return;
        scored.push({ airport, score: score + scores[i], matchType, i });
    };

    const fewRows = filteredRows(options.country_code, typeFilter);
    if (fewRows) {
        for (const i of fewRows) scoreRow(i, allowFuzzy);
    } else {
        const exact = getSearchIndex().exactCandidates(q, qTokens, upper);
        // Rows that share the query as their city code match on nothing else.
        for (const airport of getCityCodeIndex().get(upper) ?? []) exact.add(getAirportIndex().get(airport)!);
        for (const i of exact) scoreRow(i, false);
        // Every typo match ranks below every other match, so it only matters if there is room.
        if (allowFuzzy && maxEdits > 0 && scored.length < limit) {
            const matched = new Set(scored.map(entry => entry.i));
            for (const i of getSearchIndex().typoCandidates(q, qTokens, maxEdits)) {
                if (!matched.has(i)) scoreRow(i, true);
            }
        }
    }

    // Metro expansion: an exact city match ("new york") also pulls in the other airports of
    // that city's IATA metro code (EWR is listed under "Newark" but belongs to NYC).
    if (matchedCityCodes.size > 0) {
        const byAirport = new Map(scored.map(entry => [entry.airport, entry]));
        const dataIndex = getAirportIndex();
        for (const code of matchedCityCodes) {
            for (const airport of getCityCodeIndex().get(code) || []) {
                if (!passes(airport)) continue;
                const index = dataIndex.get(airport)!;
                const score = MATCH_SCORES.city + scores[index];
                const existing = byAirport.get(airport);
                if (existing) {
                    if (existing.score < score) {
                        existing.score = score;
                        existing.matchType = 'city_code';
                    }
                    continue;
                }
                const entry = { airport, score, matchType: 'city_code' as SearchMatchType, i: index };
                scored.push(entry);
                byAirport.set(airport, entry);
            }
        }
    }

    scored.sort((a, b) => b.score - a.score || a.i - b.i);
    return scored.slice(0, limit).map(({ airport, score, matchType }) => ({ airport, score, matchType }));
}

/**
 * Unified, ranked airport search across codes, cities, and names.
 *
 * Ranking: exact IATA > exact ICAO > IATA city/metro code ("NYC", "LON") > exact city >
 * city prefix > name prefix > name word prefix > substring > typo-tolerant match.
 * Within each tier, large airports with scheduled service rank first.
 * Matching is case- and accent-insensitive ("zurich" finds "Zürich").
 * Names in other scripts work for major cities ("東京", "Москва") and for several hundred
 * airports ("羽田空港"), without typo tolerance.
 *
 * @param query - Search text (2-100 characters): a code, a city, or part of a name.
 * @param options - Optional limit and filters.
 * @returns Ranked results, each with a `score` and `matchType`.
 * @throws If the query is too short/long or the limit is out of range.
 *
 * @example
 * ```typescript
 * const results = await search('New York');
 * console.log(results.map(a => a.iata)); // ["JFK", "LGA", ...]
 *
 * await search('LON');                           // LHR, LGW, STN, LTN, LCY...
 * await search('heathrow');                      // LHR
 * await search('frankfrut');                     // typo-tolerant: FRA
 * await search('paris', { scheduledOnly: true, limit: 3 });
 * ```
 */
export async function search(query: string = '', options: SearchOptions = {}): Promise<AirportSearchResult[]> {
    if (typeof query !== 'string') {
        throw new ValidationError("Search query must be a string.");
    }
    if (query.length > 100) {
        throw new ValidationError("Search query must not exceed 100 characters.");
    }
    assertSearchable(query);
    if (options === null || typeof options !== 'object' || Array.isArray(options)) {
        throw new ValidationError("Invalid options. Provide an object with optional limit, scheduledOnly, types, country_code, and fuzzy fields.");
    }
    const limit = options.limit ?? 10;
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new ValidationError("Invalid limit. Must be an integer between 1 and 100.");
    }
    if (options.scheduledOnly !== undefined && typeof options.scheduledOnly !== 'boolean') {
        throw new ValidationError("Invalid scheduledOnly. Expected a boolean.");
    }
    if (options.fuzzy !== undefined && typeof options.fuzzy !== 'boolean') {
        throw new ValidationError("Invalid fuzzy. Expected a boolean.");
    }
    if (options.types !== undefined) {
        if (!Array.isArray(options.types) || options.types.length === 0 || options.types.some(type => typeof type !== 'string' || type.trim() === '')) {
            throw new ValidationError("Invalid types. Expected a non-empty array of airport type strings.");
        }
    }
    let countryCode: string | undefined;
    if (options.country_code !== undefined) {
        const trimmed = typeof options.country_code === 'string' ? options.country_code.trim() : '';
        if (!/^[A-Za-z]{2}$/.test(trimmed)) {
            throw new ValidationError("Invalid country_code. Expected a 2-letter country code, e.g. 'GB'.");
        }
        countryCode = trimmed.toUpperCase();
    }
    return _search(query, { ...options, ...(countryCode ? { country_code: countryCode } : {}), limit }).map(({ airport, score, matchType }) => ({
        ...airport,
        score: Math.round(score * 100) / 100,
        matchType,
    }));
}

/**
 * Finds airports serving a city. Case- and accent-insensitive exact match on the city name,
 * ordered with major scheduled-service airports first. Common former and alternative names
 * are recognized ("Bombay", "Bangalore", "Peking", "Athens", "Roma"), as are the names of
 * major cities in other scripts ("東京", "Москва", "دبي").
 *
 * Note that some airports list the municipality they sit in rather than the metro area they
 * serve (e.g., EWR is "Newark"). Use {@link getAirportsByCityCode} for metro-area lookups.
 *
 * @param city - City name (e.g., "London", "São Paulo", "sao paulo").
 * @returns Array of matching airports (empty if none).
 * @throws If the city is not a non-empty string.
 *
 * @example
 * ```typescript
 * const airports = await getAirportsByCity('London');
 * console.log(airports[0].iata); // "LHR"
 * ```
 */
export async function getAirportsByCity(city: string = ''): Promise<Airport[]> {
    if (typeof city !== 'string' || city.length > 100 || (normalizeText(city).length === 0 && !hasLocalScript(city))) {
        throw new ValidationError("City must be a non-empty string of at most 100 characters.");
    }
    const key = normalizeText(city);
    const results = new Set(getCityIndex().get(key) || []);
    const localCodes = hasLocalScript(city) ? localCityCodes().get(normalizeLocal(city)) ?? [] : [];
    for (const code of [...cityAliases(key), ...localCodes]) {
        for (const airport of airportsOfCity(code)) results.add(airport);
    }
    return copyAirports(sortByImportance([...results]));
}

/**
 * Finds all airports sharing an IATA city/metropolitan area code
 * (e.g., "NYC" → JFK, LGA, EWR; "LON" → LHR, LGW, STN, LTN, LCY, SEN).
 * Ordered with major scheduled-service airports first.
 *
 * @param cityCode - 3-letter uppercase IATA city code.
 * @returns Array of matching airports (empty if none).
 * @throws If the code format is invalid.
 *
 * @example
 * ```typescript
 * const nyc = await getAirportsByCityCode('NYC');
 * console.log(nyc.map(a => a.iata)); // ["JFK", "EWR", "LGA", ...]
 * ```
 */
export async function getAirportsByCityCode(cityCode: string = ''): Promise<Airport[]> {
    const code = normalizeCode(cityCode);
    validateRegex(code, /^[A-Z]{3}$/, "Invalid city code format. Please provide a 3-letter code, e.g., 'NYC'.");
    const results = getCityCodeIndex().get(code) || [];
    return copyAirports(sortByImportance(results));
}

// ============================================================================
// Time Zone & Local Time
// ============================================================================

/** The dataset has about 400 zones, so a world clock over all of them still fits. */
const MAX_CACHED_ZONES = 512;
/** Zone and year pairs; each entry is only a few numbers. */
const MAX_CACHED_YEARS = 1024;
/** Combinations of zone, locale and options. Kept small, since each formatter is large. */
const MAX_CACHED_FORMATS = 128;

const partsFormatterCache = new BoundedCache<Intl.DateTimeFormat>(MAX_CACHED_ZONES);

/**
 * Converts a DateInput to a valid Date.
 * @private
 */
function toDate(input: DateInput | null | undefined): Date {
    if (input === null) {
        throw new ValidationError("Invalid date. Provide a Date, epoch milliseconds, or an ISO 8601 string (null is not a date).");
    }
    const date = input === undefined ? new Date() : input instanceof Date ? new Date(input.getTime()) : new Date(input);
    if (isNaN(date.getTime())) {
        throw new ValidationError("Invalid date. Provide a Date, epoch milliseconds, or an ISO 8601 string.");
    }
    if (date.getUTCFullYear() < 1) {
        throw new ValidationError("Invalid date. Dates before year 1 are not supported.");
    }
    return date;
}

/**
 * Returns local wall-clock parts and the UTC offset (minutes) of `date` in `timeZone`.
 * Works on every runtime with Intl time zone support (no `longOffset` needed).
 * @private
 */
function zonedParts(timeZone: string, date: Date) {
    const fmt = partsFormatterCache.getOrCreate(timeZone, () => new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
    const p: Record<string, number> = {};
    let era = '';
    for (const part of fmt.formatToParts(date)) {
        if (part.type === 'era') era = part.value;
        else if (part.type !== 'literal') p[part.type] = Number(part.value);
    }
    const hour = p.hour === 24 ? 0 : p.hour;
    // Astronomical year numbering (1 BC = 0), in case a caller reaches this with an ancient date.
    const year = era === 'BC' ? 1 - p.year : p.year;
    // Date.UTC maps years 0-99 to 1900-1999, so build the timestamp with setUTCFullYear.
    const asUtcDate = new Date(0);
    asUtcDate.setUTCFullYear(year, p.month - 1, p.day);
    asUtcDate.setUTCHours(hour, p.minute, p.second, 0);
    const offsetMinutes = Math.round((asUtcDate.getTime() - Math.floor(date.getTime() / 1000) * 1000) / 60000);
    return { year, month: p.month, day: p.day, hour, minute: p.minute, second: p.second, offsetMinutes };
}

const yearOffsetsCache = new BoundedCache<[number, number]>(MAX_CACHED_YEARS);
const constantYearOffsetCache = new BoundedCache<number | null>(MAX_CACHED_YEARS);

/**
 * UTC offsets (minutes) on 15 January and 15 July of a year.
 * Mid-month avoids New Year's Day midnight transitions (e.g. Africa/Sao_Tome on 2018-01-01T01:00Z).
 * @private
 */
function yearOffsets(timeZone: string, year: number): [number, number] {
    const at = (month: number) => {
        const d = new Date(0);
        d.setUTCFullYear(year, month, 15);
        return zonedParts(timeZone, d).offsetMinutes;
    };
    return yearOffsetsCache.getOrCreate(`${timeZone} ${year}`, () => [at(0), at(6)]);
}

const longNameFormatterCache = new BoundedCache<Intl.DateTimeFormat>(MAX_CACHED_ZONES);

/**
 * Whether the zone's long name at an instant marks summer time ("Eastern European
 * Summer Time", "Pacific Daylight Time"). Intl has no DST flag; this stands in for it.
 * @private
 */
function hasDaylightName(timeZone: string, instant: Date): boolean {
    const fmt = longNameFormatterCache.getOrCreate(timeZone, () => new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'long' }));
    const name = fmt.formatToParts(instant).find(part => part.type === 'timeZoneName')?.value ?? '';
    return /Daylight|Summer/i.test(name);
}

/**
 * If a zone keeps a single offset throughout `year` (sampled on 1 Jan 12:00Z, the 1st and
 * 15th of each month, and 31 Dec 12:00Z), returns that offset in minutes; otherwise null.
 * @private
 */
function constantYearOffset(timeZone: string, year: number): number | null {
    return constantYearOffsetCache.getOrCreate(`${timeZone} ${year}`, () => sampleConstantYearOffset(timeZone, year));
}

/** @private */
function sampleConstantYearOffset(timeZone: string, year: number): number | null {
    const jan1 = new Date(0);
    jan1.setUTCFullYear(year, 0, 1);
    jan1.setUTCHours(12);
    const first = zonedParts(timeZone, jan1).offsetMinutes;
    for (let month = 0; month < 12; month++) {
        for (const day of [1, 15]) {
            if (month === 0 && day === 1) continue;
            const d = new Date(0);
            d.setUTCFullYear(year, month, day);
            if (zonedParts(timeZone, d).offsetMinutes !== first) return null;
        }
    }
    const dec31 = new Date(0);
    dec31.setUTCFullYear(year, 11, 31);
    dec31.setUTCHours(12);
    return zonedParts(timeZone, dec31).offsetMinutes === first ? first : null;
}

/**
 * Whether a zone keeps `offset` from 1 January (12:00Z) of `year` up to `instant`.
 * @private
 */
function holdsSinceStartOfYear(timeZone: string, instant: Date, year: number, offset: number): boolean {
    const jan1 = new Date(0);
    jan1.setUTCFullYear(year, 0, 1);
    jan1.setUTCHours(12);
    if (jan1.getTime() < instant.getTime() && zonedParts(timeZone, jan1).offsetMinutes !== offset) return false;
    for (let month = 0; month < 12; month++) {
        for (const day of [1, 15]) {
            if (month === 0 && day === 1) continue;
            const d = new Date(0);
            d.setUTCFullYear(year, month, day);
            if (d.getTime() >= instant.getTime()) return true;
            if (zonedParts(timeZone, d).offsetMinutes !== offset) return false;
        }
    }
    return true;
}

/**
 * Whether a zone keeps `offset` from `instant` to 1 January of the next year, checked on
 * the 1st and 15th of each remaining month. A temporary shift such as Morocco's Ramadan
 * change (about a month) ends before then; a permanent change of the standard does not.
 * @private
 */
function holdsUntilNextYear(timeZone: string, instant: Date, year: number, offset: number): boolean {
    for (let month = 0; month < 12; month++) {
        for (const day of [1, 15]) {
            const d = new Date(0);
            d.setUTCFullYear(year, month, day);
            if (d.getTime() > instant.getTime() && zonedParts(timeZone, d).offsetMinutes !== offset) return false;
        }
    }
    return true;
}

/**
 * Whether an instant is shifted from its zone's standard offset at that moment.
 *
 * The Intl API does not expose a zone's base/standard offset, so this combines:
 * 1. Explicit daylight/summer zone names (e.g. Grand Turk after switching to EDT in 2018),
 *    unless the offset never changes that year: Intl names some permanent offsets that way
 *    (Punta Arenas has been "Chile Summer Time" all year since 2017).
 * 2. The lower of the mid-January and mid-July offsets as the year's baseline standard,
 *    which handles both hemispheres and negative DST such as Morocco's Ramadan shift.
 * 3. Standard-offset continuity across year boundaries: an offset carried continuously
 *    from a constant previous year is the old standard (Almaty Jan–Feb 2024, Juba Jan 2021,
 *    Grand Turk Jan–Mar 2018, Moscow Oct 2014); a new offset held through the rest of the
 *    year is the new standard when backward and matching next year's baseline (Grand Turk
 *    Nov 2018, Moscow Oct 2014, Morocco Oct 2026) or forward and matching next year's January and July
 *    (Moscow 2011, Turkey after Sep 2016).
 * @private
 */
function isDaylightSaving(timeZone: string, instant: Date, year: number, offset: number): boolean {
    if (hasDaylightName(timeZone, instant) && constantYearOffset(timeZone, year) === null) return true;
    const [jan, jul] = yearOffsets(timeZone, year);
    const standard = Math.min(jan, jul);
    if (offset === standard) return false;
    if (year > 1 && constantYearOffset(timeZone, year - 1) === offset && holdsSinceStartOfYear(timeZone, instant, year, offset)) {
        return false;
    }
    if (year < 9999 && holdsUntilNextYear(timeZone, instant, year, offset)) {
        const [nextJan, nextJul] = yearOffsets(timeZone, year + 1);
        const nextStandard = Math.min(nextJan, nextJul);
        if (offset < standard && nextStandard === offset) return false;
        if (offset > standard && nextJan === offset && nextJul === offset) return false;
    }
    return true;
}

/**
 * Formats an offset in minutes as "+HH:MM".
 * @private
 */
function formatOffset(minutes: number): string {
    const sign = minutes < 0 ? '-' : '+';
    const abs = Math.abs(minutes);
    return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

const localeFormatterCache = new BoundedCache<Intl.DateTimeFormat>(MAX_CACHED_FORMATS);

/**
 * A formatter for these options, cached when the locale and every option are plain values.
 * Objects such as `Intl.Locale`, and NaN or Infinity, which JSON turns into null, have no
 * reliable cache key, so they get a new formatter.
 * @private
 */
function localeFormatter(locale: string | string[], options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
    const create = () => new Intl.DateTimeFormat(locale, options);
    const locales = Array.isArray(locale) ? locale : [locale];
    const cacheable = locales.every(l => typeof l === 'string')
        && Object.values(options).every(v => v === undefined || ['string', 'boolean'].includes(typeof v) || Number.isFinite(v));
    return cacheable ? localeFormatterCache.getOrCreate(JSON.stringify([locale, options]), create) : create();
}

/**
 * Resolves an airport's IANA time zone as stored (merged zones such as America/Yellowknife
 * keep their own name), or null if the airport is unknown.
 * @private
 */
function _getTimeZone(code: string): string | null {
    const airport = _getAirportByCodeDirect(code);
    if (!airport || !airport.time) return null;
    return airport.time;
}

/**
 * Gets an airport's real UTC offset at a given moment, accounting for daylight saving time.
 * Prefer this over the static `utc` field, which is a July snapshot.
 *
 * @param code - IATA or ICAO code.
 * @param date - The instant to evaluate (default: now).
 * @returns Offset in hours (e.g., -5, 5.5), or null if the airport is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 * @throws If the date is invalid.
 *
 * @example
 * ```typescript
 * await getUtcOffset('JFK', '2026-07-01T12:00:00Z'); // -4 (EDT)
 * await getUtcOffset('JFK', '2026-12-01T12:00:00Z'); // -5 (EST)
 * await getUtcOffset('DEL');                          // 5.5
 * ```
 */
export async function getUtcOffset(code: string, date?: DateInput): Promise<number | null> {
    const timeZone = _getTimeZone(code);
    if (!timeZone) return unknownAirport('getUtcOffset', [code]);
    return zonedParts(timeZone, toDate(date)).offsetMinutes / 60;
}

/**
 * Gets the local date and time at an airport, accounting for daylight saving time.
 *
 * @param code - IATA or ICAO code.
 * @param date - The instant to convert (default: now).
 * @returns Local time details, or null if the airport is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 * @throws If the date is invalid.
 *
 * @example
 * ```typescript
 * const t = await getLocalTime('LHR', '2026-07-01T12:00:00Z');
 * console.log(t?.iso);   // "2026-07-01T13:00:00+01:00"
 * console.log(t?.isDst); // true
 * ```
 */
export async function getLocalTime(code: string, date?: DateInput): Promise<AirportLocalTime | null> {
    const timeZone = _getTimeZone(code);
    if (!timeZone) return unknownAirport('getLocalTime', [code]);
    return _localTime(timeZone, toDate(date));
}

/** @private */
function _localTime(timeZone: string, instant: Date): AirportLocalTime {
    const p = zonedParts(timeZone, instant);

    const isDst = isDaylightSaving(timeZone, instant, p.year, p.offsetMinutes);

    const pad = (n: number, w = 2) => String(n).padStart(w, '0');
    const dateStr = `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
    const timeStr = `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
    const offsetStr = formatOffset(p.offsetMinutes);

    return {
        timeZone,
        iso: `${dateStr}T${timeStr}${offsetStr}`,
        date: dateStr,
        time: timeStr,
        utcOffset: p.offsetMinutes / 60,
        utcOffsetString: offsetStr,
        isDst,
    };
}

/**
 * Shows one instant in the local time of two airports, with the difference between them.
 *
 * `date` is an instant, as in {@link getLocalTime}, not a wall-clock time at the first
 * airport. In strings, include `Z` or an offset: `"2026-07-01T09:00:00-04:00"` is 9:00 at
 * JFK in summer. Without one, JavaScript reads the string in the machine's own time zone.
 *
 * @param fromCode - IATA or ICAO code of the first airport.
 * @param toCode - IATA or ICAO code of the second airport.
 * @param date - The instant to convert (default: now).
 * @returns Local time at both airports, or null if either is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 * @throws If the date is invalid.
 *
 * @example
 * ```typescript
 * const t = await convertAirportTime('JFK', 'LHR', '2026-07-01T09:00:00-04:00');
 * console.log(t?.from.time);        // "09:00:00"
 * console.log(t?.to.time);          // "14:00:00"
 * console.log(t?.differenceHours);  // 5
 * ```
 */
export async function convertAirportTime(fromCode: string, toCode: string, date?: DateInput): Promise<AirportTimeConversion | null> {
    // Resolved once, so both sides describe the same instant when `date` is omitted.
    const instant = toDate(date);
    const fromZone = _getTimeZone(fromCode);
    const toZone = _getTimeZone(toCode);
    if (!fromZone || !toZone) {
        return unknownAirport('convertAirportTime', missingCodes([fromCode, fromZone], [toCode, toZone]));
    }
    const from = _localTime(fromZone, instant);
    const to = _localTime(toZone, instant);
    return { from, to, differenceHours: to.utcOffset - from.utcOffset };
}

/**
 * Formats an instant in an airport's local time using `Intl.DateTimeFormat`.
 *
 * @param code - IATA or ICAO code.
 * @param options - `date` (default: now), `locale` (default: "en-US"), and any
 *   Intl.DateTimeFormat options. Defaults to `{ dateStyle: 'medium', timeStyle: 'short' }`
 *   when no date/time fields are given.
 * @returns The formatted string, or null if the airport is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 * @throws If the date is invalid.
 *
 * @example
 * ```typescript
 * await formatAirportTime('NRT', { date: '2026-11-10T00:00:00Z' });
 * // "Nov 10, 2026, 9:00 AM"
 * await formatAirportTime('CDG', { locale: 'fr-FR', timeStyle: 'short' });
 * // "14:05"
 * ```
 */
export async function formatAirportTime(code: string, options: FormatAirportTimeOptions = {}): Promise<string | null> {
    const timeZone = _getTimeZone(code);
    if (!timeZone) return unknownAirport('formatAirportTime', [code]);
    if (options === null || typeof options !== 'object' || Array.isArray(options)) {
        throw new ValidationError("Invalid options. Provide an object with optional date, locale, and Intl.DateTimeFormat fields.");
    }
    const { date, locale = 'en-US', ...intlOptions } = options;
    const hasFields = ['dateStyle', 'timeStyle', 'year', 'month', 'day', 'weekday', 'hour', 'minute', 'second', 'era', 'timeZoneName', 'dayPeriod', 'fractionalSecondDigits']
        .some(k => (intlOptions as Record<string, unknown>)[k] !== undefined);
    const formatOptions: Intl.DateTimeFormatOptions = hasFields
        ? { ...intlOptions, timeZone }
        : { dateStyle: 'medium', timeStyle: 'short', ...intlOptions, timeZone };
    const instant = toDate(date);
    try {
        return localeFormatter(locale, formatOptions).format(instant);
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new ValidationError(`Invalid date/time format options for locale "${locale}": ${message}`);
    }
}

/**
 * Finds airports that match multiple filter criteria (combined with AND logic).
 * Uses indexed lookups where possible for performance.
 *
 * @param filters - An object of filter criteria to apply.
 * @returns Array of matching airports.
 * @throws If an unrecognized filter key is provided.
 *
 * @example
 * ```typescript
 * const airports = await findAirports({
 *     country_code: 'GB',
 *     type: 'large_airport',
 *     has_scheduled_service: true
 * });
 * ```
 */
export async function findAirports(filters: AirportFilters = {}): Promise<Airport[]> {
    return copyAirports(_findAirportsInternal(filters));
}

/**
 * Finds all airports within a specific IANA timezone.
 * Uses a pre-built index for O(1) lookup.
 *
 * @param timezone - The IANA timezone identifier (e.g., 'Europe/London', 'Asia/Singapore').
 *   A retired spelling finds the airports under its current name: 'Europe/Kiev' finds
 *   those in 'Europe/Kyiv'.
 * @returns Array of matching airports.
 * @throws If the timezone string is empty.
 *
 * @example
 * ```typescript
 * const airports = await getAirportsByTimezone('Europe/London');
 * console.log(airports.every(a => a.time === 'Europe/London')); // true
 * ```
 */
export async function getAirportsByTimezone(timezone: string = ''): Promise<Airport[]> {
    if (typeof timezone !== 'string' || timezone.trim() === '') throw new ValidationError("Timezone cannot be empty.");
    const index = getTimezoneIndex();
    const results = index.get(currentTimeZoneName(timezone.trim())) || [];
    return copyAirports(results);
}

/**
 * Gets a map of external links (Wikipedia, FlightRadar24, etc.) for an airport.
 *
 * @param code - The IATA or ICAO code of the airport.
 * @returns An object of links, or null if the airport is not found.
 *   In v5 an unknown airport throws; see {@link setFutureFlags}.
 *
 * @example
 * ```typescript
 * const links = await getAirportLinks('LHR');
 * console.log(links?.wikipedia); // "https://en.wikipedia.org/wiki/Heathrow_Airport"
 * ```
 */
export async function getAirportLinks(code: string): Promise<AirportLinks | null> {
    const airport = _getAirportByCodeDirect(code);
    if (!airport) {
        return unknownAirport('getAirportLinks', [code]);
    }
    return {
        website: airport.website,
        wikipedia: airport.wikipedia,
        flightradar24: airport.flightradar24_url,
        radarbox: airport.radarbox_url,
        flightaware: airport.flightaware_url,
    };
}

// ============================================================================
// Statistical & Analytical Functions
// ============================================================================

/**
 * Gets comprehensive statistics about airports in a specific country.
 * Includes counts by type, average runway length, average elevation, and timezones.
 *
 * @param countryCode - The 2-letter ISO country code (e.g., 'US').
 * @returns Aggregated statistics object.
 * @throws If the country code format is invalid or no airports are found.
 *
 * @example
 * ```typescript
 * const stats = await getAirportStatsByCountry('US');
 * console.log(stats.total);                  // 19000+
 * console.log(stats.byType.large_airport);   // 180+
 * console.log(stats.withScheduledService);   // number
 * ```
 */
export async function getAirportStatsByCountry(countryCode: string = ''): Promise<AirportCountryStats> {
    const code = normalizeCode(countryCode);
    validateRegex(code, /^[A-Z]{2}$/, "Invalid Country Code format. Please provide a 2-letter code, e.g., 'US'.");
    const index = getCountryIndex();
    const airports = index.get(code) || [];

    if (airports.length === 0) {
        throw new AirportNotFoundError(`No airports found for Country Code: ${code}`, [code]);
    }

    const timezonesSet = new Set<string>();
    const stats: AirportCountryStats = {
        total: airports.length,
        byType: {},
        withScheduledService: 0,
        averageRunwayLength: 0,
        averageElevation: 0,
        timezones: []
    };

    let totalRunwayLength = 0;
    let runwayCount = 0;
    let totalElevation = 0;
    let elevationCount = 0;

    airports.forEach(airport => {
        const type = airport.type || 'unknown';
        stats.byType[type] = (stats.byType[type] || 0) + 1;

        if (hasScheduledService(airport)) {
            stats.withScheduledService++;
        }

        if (typeof airport.runway_length === 'number' && airport.runway_length > 0) {
            totalRunwayLength += airport.runway_length;
            runwayCount++;
        }

        if (typeof airport.elevation_ft === 'number') {
            totalElevation += airport.elevation_ft;
            elevationCount++;
        }

        if (airport.time) {
            timezonesSet.add(airport.time);
        }
    });

    stats.averageRunwayLength = runwayCount > 0 ? Math.round(totalRunwayLength / runwayCount) : 0;
    stats.averageElevation = elevationCount > 0 ? Math.round(totalElevation / elevationCount) : 0;
    stats.timezones = Array.from(timezonesSet);

    return stats;
}

/**
 * Gets comprehensive statistics about airports on a specific continent.
 * Includes counts by type, by country, average runway length, average elevation, and timezones.
 *
 * @param continentCode - The 2-letter continent code (e.g., 'AS' for Asia).
 * @returns Aggregated statistics object with country breakdown.
 * @throws If the continent code format is invalid or no airports are found.
 *
 * @example
 * ```typescript
 * const stats = await getAirportStatsByContinent('EU');
 * console.log(stats.byCountry['GB']); // number of UK airports
 * console.log(stats.byCountry['FR']); // number of French airports
 * ```
 */
export async function getAirportStatsByContinent(continentCode: string = ''): Promise<AirportContinentStats> {
    const code = normalizeCode(continentCode);
    validateRegex(code, /^[A-Z]{2}$/, "Invalid Continent Code format. Please provide a 2-letter code, e.g., 'AS'.");
    const index = getContinentIndex();
    const airports = index.get(code) || [];

    if (airports.length === 0) {
        throw new AirportNotFoundError(`No airports found for Continent Code: ${code}`, [code]);
    }

    const timezonesSet = new Set<string>();
    const stats: AirportContinentStats = {
        total: airports.length,
        byType: {},
        byCountry: {},
        withScheduledService: 0,
        averageRunwayLength: 0,
        averageElevation: 0,
        timezones: []
    };

    let totalRunwayLength = 0;
    let runwayCount = 0;
    let totalElevation = 0;
    let elevationCount = 0;

    airports.forEach(airport => {
        const type = airport.type || 'unknown';
        stats.byType[type] = (stats.byType[type] || 0) + 1;

        const country = airport.country_code || 'unknown';
        stats.byCountry[country] = (stats.byCountry[country] || 0) + 1;

        if (hasScheduledService(airport)) {
            stats.withScheduledService++;
        }

        if (typeof airport.runway_length === 'number' && airport.runway_length > 0) {
            totalRunwayLength += airport.runway_length;
            runwayCount++;
        }

        if (typeof airport.elevation_ft === 'number') {
            totalElevation += airport.elevation_ft;
            elevationCount++;
        }

        if (airport.time) {
            timezonesSet.add(airport.time);
        }
    });

    stats.averageRunwayLength = runwayCount > 0 ? Math.round(totalRunwayLength / runwayCount) : 0;
    stats.averageElevation = elevationCount > 0 ? Math.round(totalElevation / elevationCount) : 0;
    stats.timezones = Array.from(timezonesSet);

    return stats;
}

/**
 * Gets the largest airports on a continent, ranked by runway length or elevation.
 *
 * @param continentCode - The 2-letter continent code (e.g., 'AS').
 * @param limit - Maximum number of airports to return (1-1000, default: 10).
 * @param sortBy - Sort criteria: 'runway' or 'elevation' (default: 'runway').
 * @returns Array of airports sorted by the specified criteria (descending).
 * @throws If the continent code format is invalid.
 *   In v5 this returns `[]` when nothing matches; see {@link setFutureFlags}.
 *
 * @example
 * ```typescript
 * const top5 = await getLargestAirportsByContinent('AS', 5, 'runway');
 * console.log(top5[0].runway_length); // longest runway in Asia
 * ```
 */
export async function getLargestAirportsByContinent(continentCode: string = '', limit: number = 10, sortBy: SortBy = 'runway'): Promise<Airport[]> {
    const code = normalizeCode(continentCode);
    validateRegex(code, /^[A-Z]{2}$/, "Invalid Continent Code format. Please provide a 2-letter code, e.g., 'AS'.");
    if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 1000) {
        throw new ValidationError("Invalid limit. Must be an integer between 1 and 1000.");
    }
    if (sortBy !== 'runway' && sortBy !== 'elevation') {
        throw new ValidationError("Invalid sortBy value. Must be 'runway' or 'elevation'.");
    }
    const index = getContinentIndex();
    const airports = index.get(code) || [];

    if (airports.length === 0) {
        return noMatches('getLargestAirportsByContinent', new AirportNotFoundError(`No airports found for Continent Code: ${code}`, [code]));
    }

    const cacheKey = `${code}:${sortBy}`;
    let sorted = continentSortCache.get(cacheKey);
    if (!sorted) {
        sorted = [...airports].sort((a, b) => {
            if (sortBy === 'elevation') {
                return (b.elevation_ft ?? 0) - (a.elevation_ft ?? 0);
            } else {
                return (b.runway_length ?? 0) - (a.runway_length ?? 0);
            }
        });
        continentSortCache.set(cacheKey, sorted);
    }

    return copyAirports(sorted.slice(0, limit));
}

// ============================================================================
// Bulk Operations
// ============================================================================

/**
 * Fetches multiple airports by their IATA or ICAO codes in a single call.
 * Returns null for codes that don't match any airport.
 *
 * @param codes - Array of IATA or ICAO codes (max 500).
 * @returns Array of airport objects (null for unresolved codes), in the same order as input.
 * @throws If codes is not an array or exceeds 500 entries.
 *
 * @example
 * ```typescript
 * const airports = await getMultipleAirports(['SIN', 'LHR', 'JFK']);
 * console.log(airports[0]?.iata); // "SIN"
 * console.log(airports[1]?.iata); // "LHR"
 * ```
 */
export async function getMultipleAirports(codes: string[] = []): Promise<(Airport | null)[]> {
    if (!Array.isArray(codes)) {
        throw new ValidationError("Codes must be an array of IATA or ICAO codes.");
    }
    if (codes.length > 500) {
        throw new ValidationError("Too many codes requested. Maximum allowed is 500.");
    }

    return codes.map(code => {
        const airport = _getAirportByCodeDirect(code);
        return airport ? copyAirport(airport) : null;
    });
}

/**
 * Calculates the great-circle distance between all pairs of airports.
 * Exploits distance symmetry (d(A,B) === d(B,A)) to halve calculations.
 *
 * @param codes - Array of IATA or ICAO codes (2-100).
 * @returns Distance matrix with airport summaries and symmetric distance table.
 * @throws If fewer than 2 codes or any code is invalid.
 *
 * @example
 * ```typescript
 * const matrix = await calculateDistanceMatrix(['SIN', 'LHR', 'JFK']);
 * console.log(matrix.distances['SIN']['LHR']); // distance in km
 * console.log(matrix.distances['LHR']['SIN']); // same value (symmetric)
 * ```
 */
export async function calculateDistanceMatrix(codes: string[] = []): Promise<DistanceMatrix> {
    if (!Array.isArray(codes) || codes.length < 2) {
        throw new ValidationError("Codes must be an array with at least 2 airport codes.");
    }
    if (codes.length > 100) {
        throw new ValidationError("Too many codes for distance matrix. Maximum allowed is 100 (produces 10,000 calculations).");
    }

    const airports = codes.map(code => _getAirportByCodeDirect(code));

    const invalidCodes = codes.filter((code, index) => airports[index] === null);
    if (invalidCodes.length > 0) {
        throw new AirportNotFoundError(`Invalid or not found airport codes: ${invalidCodes.join(', ')}`, invalidCodes);
    }

    const coords = airports.map(airport => ({
        lat: airport!.latitude,
        lon: airport!.longitude
    }));

    const n = codes.length;
    const distancesObj: Record<string, Record<string, number>> = {};
    for (let i = 0; i < n; i++) {
        distancesObj[codes[i]] = {};
        distancesObj[codes[i]][codes[i]] = 0;
    }

    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const distance = Math.round(haversineDistance(
                coords[i].lat, coords[i].lon,
                coords[j].lat, coords[j].lon
            ));
            distancesObj[codes[i]][codes[j]] = distance;
            distancesObj[codes[j]][codes[i]] = distance;
        }
    }

    return {
        airports: airports.map((airport, index) => ({
            code: codes[index],
            name: airport!.airport,
            iata: airport!.iata,
            icao: airport!.icao
        })),
        distances: distancesObj
    };
}

/**
 * Finds the single nearest airport to given coordinates, optionally filtered.
 *
 * @param lat - Latitude of the search point (-90 to 90).
 * @param lon - Longitude of the search point (-180 to 180).
 * @param filters - Optional filter criteria (e.g., `{ type: 'large_airport' }`).
 * @returns The nearest airport with a `distance` field (km), or null if none found.
 *
 * @example
 * ```typescript
 * // Nearest large airport to central NYC
 * const nearest = await findNearestAirport(40.7128, -74.006, { type: 'large_airport' });
 * console.log(nearest?.iata);     // e.g., "EWR"
 * console.log(nearest?.distance); // distance in km
 * ```
 */
export async function findNearestAirport(lat: number, lon: number, filters: AirportFilters = {}): Promise<AirportWithDistance | null> {
    if (typeof lat !== 'number' || !isFinite(lat) || lat < -90 || lat > 90) {
        throw new ValidationError("Invalid latitude. Must be a finite number between -90 and 90.");
    }
    if (typeof lon !== 'number' || !isFinite(lon) || lon < -180 || lon > 180) {
        throw new ValidationError("Invalid longitude. Must be a finite number between -180 and 180.");
    }

    assertFilterObject(filters);

    let nearest: AirportWithDistance | null = null;
    let minDistance = Infinity;

    if (hasActiveFilters(filters)) {
        const airports = _findAirportsInternal(filters);

        airports.forEach(airport => {
            if (typeof airport.latitude !== 'number' || typeof airport.longitude !== 'number') return;

            const distance = haversineDistance(lat, lon, airport.latitude, airport.longitude);

            if (distance < minDistance) {
                minDistance = distance;
                nearest = { ...airport, distance: Math.round(distance * 100) / 100 };
            }
        });
    } else {
        const data = getData();
        const geo = getGeoByLatitude();

        let low = 0;
        let high = geo.length;
        while (low < high) {
            const mid = (low + high) >>> 1;
            if (geo[mid].lat < lat) low = mid + 1;
            else high = mid;
        }

        let below = low - 1;
        let above = low;
        let nearestIndex = Infinity;

        while (below >= 0 || above < geo.length) {
            const belowDelta = below >= 0 ? lat - geo[below].lat : Infinity;
            const aboveDelta = above < geo.length ? geo[above].lat - lat : Infinity;
            const delta = Math.min(belowDelta, aboveDelta);
            // No point beyond this latitude band can be closer than the current best.
            if (delta * EARTH_RADIUS_KM * DEG_TO_RAD > minDistance + 1e-9) break;

            const g = belowDelta <= aboveDelta ? geo[below--] : geo[above++];
            const distance = haversineDistance(lat, lon, g.lat, g.lon);

            if (distance < minDistance || (distance === minDistance && g.index < nearestIndex)) {
                minDistance = distance;
                nearestIndex = g.index;
                nearest = { ...data[g.index], distance: Math.round(distance * 100) / 100 };
            }
        }
    }

    return nearest;
}

interface AirportMatch {
    airport: Airport;
    rawDistance: number;
    order: number;
}

/**
 * All airports within `radiusKm` of a point, unsorted, using the latitude-sorted index.
 * @private
 */
function _airportsWithin(lat: number, lon: number, radiusKm: number): AirportMatch[] {
    const data = getData();
    const geo = getGeoByLatitude();
    const matches: AirportMatch[] = [];
    const latDelta = radiusKm / 111;
    const cosLat = Math.cos(toRad(lat));
    const sinLatDelta = Math.sin(toRad(latDelta));
    const checkLon = latDelta < 90 && sinLatDelta < cosLat;
    const lonDelta = checkLon ? Math.asin(sinLatDelta / cosLat) * 180 / Math.PI : 360;
    const minLat = lat - latDelta;
    const maxLat = lat + latDelta;

    let low = 0;
    let high = geo.length;
    while (low < high) {
        const mid = (low + high) >>> 1;
        if (geo[mid].lat < minLat) low = mid + 1;
        else high = mid;
    }
    for (let i = low; i < geo.length; i++) {
        const g = geo[i];
        if (g.lat > maxLat) break;
        if (checkLon && Math.abs(((g.lon - lon + 540) % 360) - 180) > lonDelta) continue;
        const rawDistance = haversineDistance(lat, lon, g.lat, g.lon);
        if (rawDistance <= radiusKm) matches.push({ airport: data[g.index], rawDistance, order: g.index });
    }
    return matches;
}

/**
 * Options for {@link findNearestAirports}, combining optional radius, limit, and airport filters.
 */
export interface FindNearestAirportsOptions extends AirportFilters {
    /** Optional maximum distance from `(lat, lon)` in kilometers. */
    radiusKm?: number;
    /** Maximum number of results to return, nearest first. Defaults to `10` when `radiusKm` is omitted, or all matches within `radiusKm` when specified. */
    limit?: number;
}

/**
 * Finds the nearest airports to a geographic point, combining optional search radius,
 * result limit, and airport filters (AND logic).
 *
 * @param lat - Latitude in decimal degrees (-90 to 90).
 * @param lon - Longitude in decimal degrees (-180 to 180).
 * @param options - Optional `radiusKm`, `limit`, and any {@link AirportFilters} criteria.
 * @returns Matching airports sorted nearest-first, each with `distance` in kilometers.
 * @throws If coordinates, options, radius, limit, or filter keys are invalid.
 *
 * @example
 * ```typescript
 * // 5 closest large airports within 150 km of central London
 * const airports = await findNearestAirports(51.5074, -0.1278, {
 *     radiusKm: 150,
 *     limit: 5,
 *     type: 'large_airport',
 * });
 * ```
 */
export async function findNearestAirports(
    lat: number,
    lon: number,
    options: FindNearestAirportsOptions = {},
): Promise<AirportWithDistance[]> {
    if (typeof lat !== 'number' || !isFinite(lat) || lat < -90 || lat > 90) {
        throw new ValidationError("Invalid latitude. Must be a finite number between -90 and 90.");
    }
    if (typeof lon !== 'number' || !isFinite(lon) || lon < -180 || lon > 180) {
        throw new ValidationError("Invalid longitude. Must be a finite number between -180 and 180.");
    }
    if (options === null || typeof options !== 'object' || Array.isArray(options)) {
        throw new ValidationError("Invalid options. Provide an object with optional radiusKm, limit, and airport filters.");
    }
    const { radiusKm, limit, ...filters } = options;
    if (radiusKm !== undefined && (typeof radiusKm !== 'number' || !isFinite(radiusKm) || radiusKm <= 0)) {
        throw new ValidationError("Invalid radiusKm. Must be a positive finite number in kilometers.");
    }
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) {
        throw new ValidationError("Invalid limit. Must be a positive integer.");
    }
    assertFilterObject(filters);

    const maxResults = limit ?? (radiusKm !== undefined ? Infinity : 10);
    let matches: AirportMatch[] = [];

    if (hasActiveFilters(filters)) {
        const filtered = _findAirportsInternal(filters);
        for (let i = 0; i < filtered.length; i++) {
            const airport = filtered[i];
            if (typeof airport.latitude !== 'number' || typeof airport.longitude !== 'number') continue;
            const rawDistance = haversineDistance(lat, lon, airport.latitude, airport.longitude);
            if (radiusKm !== undefined && rawDistance > radiusKm) continue;
            matches.push({ airport, rawDistance, order: i });
        }
    } else if (radiusKm !== undefined) {
        matches = _airportsWithin(lat, lon, radiusKm);
    } else {
        // Widen the search until it holds enough results; everything outside is farther away.
        for (let radius = 250; ; radius *= 4) {
            matches = _airportsWithin(lat, lon, radius);
            if (matches.length >= maxResults || radius > Math.PI * EARTH_RADIUS_KM) break;
        }
    }

    matches.sort((a, b) => a.rawDistance - b.rawDistance || a.order - b.order);
    return matches.slice(0, maxResults).map(({ airport, rawDistance }) => ({
        ...airport,
        distance: Math.round(rawDistance * 100) / 100,
    }));
}

// ============================================================================
// Validation & Utilities
// ============================================================================

/**
 * Validates whether an IATA code exists in the airport database.
 *
 * @param code - The 3-letter IATA code to validate.
 * @returns True if the code exists, false otherwise.
 *
 * @example
 * ```typescript
 * await validateIataCode('SIN'); // true
 * await validateIataCode('ZZZ'); // false
 * ```
 */
export async function validateIataCode(code: string = ''): Promise<boolean> {
    if (typeof code !== 'string') return false;
    const normalized = normalizeCode(code);
    if (!/^[A-Z]{3}$/.test(normalized)) {
        return false;
    }
    const index = getIataIndex();
    return index.has(normalized);
}

/**
 * Validates whether an ICAO code exists in the airport database.
 *
 * @param code - The 4-character ICAO code to validate.
 * @returns True if the code exists, false otherwise.
 *
 * @example
 * ```typescript
 * await validateIcaoCode('WSSS'); // true
 * await validateIcaoCode('XXXX'); // false
 * ```
 */
export async function validateIcaoCode(code: string = ''): Promise<boolean> {
    if (typeof code !== 'string') return false;
    const normalized = normalizeCode(code);
    if (!/^[A-Z0-9]{4}$/.test(normalized)) {
        return false;
    }
    const index = getIcaoIndex();
    return index.has(normalized);
}

/**
 * Gets the count of airports matching the given filters without returning full airport data.
 *
 * @param filters - Optional filter criteria. Omit for total count.
 * @returns Count of matching airports.
 *
 * @example
 * ```typescript
 * const total = await getAirportCount();                          // all airports
 * const usLarge = await getAirportCount({ country_code: 'US', type: 'large_airport' });
 * ```
 */
export async function getAirportCount(filters: AirportFilters = {}): Promise<number> {
    assertFilterObject(filters);
    if (!hasActiveFilters(filters)) {
        return getData().length;
    }
    return _countAirports(filters);
}

/**
 * Checks if an airport has scheduled commercial service.
 *
 * @param code - The IATA or ICAO code of the airport.
 * @returns True if the airport has scheduled service.
 * @throws If the airport is not found.
 *
 * @example
 * ```typescript
 * await isAirportOperational('SIN');  // true (Changi has scheduled flights)
 * await isAirportOperational('WSSS'); // true (same airport, ICAO code)
 * ```
 */
export async function isAirportOperational(code: string): Promise<boolean> {
    const airport = _getAirportByCodeDirect(code);
    if (!airport) {
        throw new AirportNotFoundError(`Airport not found for code: ${code}`, [code]);
    }
    return hasScheduledService(airport);
}

/** Record counts included in {@link DatasetInfo}. */
export interface DatasetCounts {
    total: number;
    withIata: number;
    withIcao: number;
    withFaaCode: number;
    withCity: number;
    withCityCode: number;
    withElevation: number;
    withRunwayLength: number;
    withScheduledService: number;
}

/** Metadata describing the currently loaded airport dataset. */
export interface DatasetInfo {
    generatedAt: string;
    sources: string[];
    sha256: string;
    schemaVersion: number;
    tzDataVersion: string;
    variant: 'full' | 'lite';
    counts: DatasetCounts;
}

/**
 * Returns metadata about the loaded dataset (generation timestamp, sources,
 * SHA-256 content hash, schema/timezone versions, variant, and record counts)
 * for debugging, caching, and reproducible bug reports.
 *
 * @example
 * ```typescript
 * const info = await getDatasetInfo();
 * console.log(info.variant, info.counts.total, info.sha256);
 * ```
 */
export async function getDatasetInfo(): Promise<DatasetInfo> {
    const data = getData();
    const meta = getPayloadMeta();

    let withIata = 0;
    let withIcao = 0;
    let withFaaCode = 0;
    let withCity = 0;
    let withCityCode = 0;
    let withElevation = 0;
    let withRunwayLength = 0;
    let withScheduledService = 0;

    for (const airport of data) {
        if (airport.iata) withIata++;
        if (airport.icao) withIcao++;
        if (airport.faa_code) withFaaCode++;
        if (airport.city) withCity++;
        if (airport.city_code) withCityCode++;
        if (airport.elevation_ft !== null && airport.elevation_ft !== undefined) withElevation++;
        if (airport.runway_length !== null && airport.runway_length !== undefined) withRunwayLength++;
        if (hasScheduledService(airport)) withScheduledService++;
    }

    return {
        generatedAt: meta?.generatedAt ?? '',
        sources: meta?.sources ? [...meta.sources] : [],
        sha256: meta?.sha256 ?? '',
        schemaVersion: meta?.schemaVersion ?? 1,
        tzDataVersion: meta?.tzDataVersion ?? 'unknown',
        variant: meta?.variant === 'lite' ? 'lite' : 'full',
        counts: {
            total: data.length,
            withIata,
            withIcao,
            withFaaCode,
            withCity,
            withCityCode,
            withElevation,
            withRunwayLength,
            withScheduledService,
        },
    };
}
