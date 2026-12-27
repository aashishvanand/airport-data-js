/**
 * Validates the compressed airport dataset.
 * Checks IATA/ICAO code uniqueness plus structural sanity of each record
 * (coordinate ranges, enum fields, scheduled_service format, numeric types).
 * Also reports (non-blocking) how many records are missing optional numeric fields.
 * Usage: npx tsx scripts/check_duplicates.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { Airport } from '../src/index';
import { TZ_RENAMES } from '../src/tz_renames';
import { isPlausibleElevation, MAX_PLAUSIBLE_ELEVATION_FT, MIN_PLAUSIBLE_ELEVATION_FT } from './elevation';
import { isPlausibleRunwayLength, MAX_PLAUSIBLE_RUNWAY_FT, MIN_PLAUSIBLE_RUNWAY_FT } from './runway_length';

console.log('🔍 Validating airport dataset...\n');

const dataFilePath = path.join(__dirname, '../src', 'airports.data.json');
const { gzip } = JSON.parse(fs.readFileSync(dataFilePath, 'utf8')) as { gzip: string };
const parsed = JSON.parse(gunzipSync(Buffer.from(gzip, 'base64')).toString('utf8')) as Airport[] | Record<string, unknown[]>;
// The payload is columnar ({ field: values[] }); rebuild rows.
const airportsData: Airport[] = Array.isArray(parsed)
    ? parsed
    : parsed[Object.keys(parsed)[0]].map((_, i) =>
        Object.fromEntries(Object.keys(parsed).map(f => [f, parsed[f][i]])) as unknown as Airport);

const VALID_CONTINENTS = new Set(['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA']);
const VALID_TYPES = new Set(['large_airport', 'medium_airport', 'small_airport', 'heliport', 'seaplane_base', 'closed']);
const COUNTRY_CODE_RE = /^[A-Z]{2}$/;
const HTTP_URL_RE = /^https?:\/\/\S+$/i;

let hasErrors = false;
const errors: string[] = [];
const addError = (message: string) => {
    errors.push(message);
    hasErrors = true;
};

// --- Uniqueness checks ---

const iataCounts: Record<string, number> = {};
const icaoCounts: Record<string, number> = {};

airportsData.forEach(airport => {
    if (airport.iata) {
        iataCounts[airport.iata] = (iataCounts[airport.iata] || 0) + 1;
    }
    if (airport.icao) {
        icaoCounts[airport.icao] = (icaoCounts[airport.icao] || 0) + 1;
    }
});

const duplicateIata = Object.entries(iataCounts).filter(([, count]) => count > 1);
const duplicateIcao = Object.entries(icaoCounts).filter(([, count]) => count > 1);

console.log(`📊 IATA Codes: ${Object.keys(iataCounts).length} unique codes checked`);
if (duplicateIata.length > 0) {
    addError(`Found ${duplicateIata.length} duplicate IATA codes`);
    duplicateIata.slice(0, 10).forEach(([code, count]) => {
        console.error(`   - ${code}: appears ${count} times`);
    });
    if (duplicateIata.length > 10) console.error(`   ... and ${duplicateIata.length - 10} more`);
} else {
    console.log('✅ No duplicate IATA codes found');
}

console.log(`\n📊 ICAO Codes: ${Object.keys(icaoCounts).length} unique codes checked`);
if (duplicateIcao.length > 0) {
    addError(`Found ${duplicateIcao.length} duplicate ICAO codes`);
    duplicateIcao.slice(0, 10).forEach(([code, count]) => {
        console.error(`   - ${code}: appears ${count} times`);
    });
    if (duplicateIcao.length > 10) console.error(`   ... and ${duplicateIcao.length - 10} more`);
} else {
    console.log('✅ No duplicate ICAO codes found');
}

// --- Structural / field-level checks (hard failures) ---

interface FieldIssue {
    code: string;
    reason: string;
}

const badLatitude: FieldIssue[] = [];
const badLongitude: FieldIssue[] = [];
const badContinent: FieldIssue[] = [];
const badType: FieldIssue[] = [];
const badCountryCode: FieldIssue[] = [];
const badScheduledService: FieldIssue[] = [];
const badUtc: FieldIssue[] = [];
const badElevation: FieldIssue[] = [];
const badRunwayLength: FieldIssue[] = [];
const badTimezone: FieldIssue[] = [];
const badCity: FieldIssue[] = [];
const badCodeType: FieldIssue[] = [];
const badWebsite: FieldIssue[] = [];
const badWikipedia: FieldIssue[] = [];
const badIcaoFormat: FieldIssue[] = [];
const badIcaoPrefix: FieldIssue[] = [];
const badFaaCode: FieldIssue[] = [];

/**
 * Expected ICAO code prefixes per ISO country code. Add more countries as
 * legacy cross-country ICAO mismatches are cleaned up (see #270).
 */
const COUNTRY_ICAO_PREFIXES: Record<string, string[]> = {
    NL: ['EH'],
};

/** Allow-list of IATA/ICAO codes intentionally exempt from COUNTRY_ICAO_PREFIXES. */
const ICAO_PREFIX_ALLOWLIST = new Set<string>();

const validTimezoneCache = new Map<string, boolean>();
function isValidTimeZone(tz: unknown): boolean {
    if (typeof tz !== 'string' || tz.trim() !== tz || tz === '') return false;
    if (!validTimezoneCache.has(tz)) {
        let ok = true;
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: tz });
        } catch {
            ok = false;
        }
        validTimezoneCache.set(tz, ok);
    }
    return validTimezoneCache.get(tz)!;
}

let missingRunwayLength = 0;
let missingElevationFt = 0;
let missingIata = 0;
let missingIcao = 0;

airportsData.forEach(airport => {
    const label = airport.iata || airport.icao || airport.airport || '(unknown)';

    if (typeof airport.latitude !== 'number' || !isFinite(airport.latitude) || airport.latitude < -90 || airport.latitude > 90) {
        badLatitude.push({ code: label, reason: `latitude=${airport.latitude}` });
    }
    if (typeof airport.longitude !== 'number' || !isFinite(airport.longitude) || airport.longitude < -180 || airport.longitude > 180) {
        badLongitude.push({ code: label, reason: `longitude=${airport.longitude}` });
    }
    if (!VALID_CONTINENTS.has(airport.continent)) {
        badContinent.push({ code: label, reason: `continent="${airport.continent}"` });
    }
    if (!VALID_TYPES.has(airport.type)) {
        badType.push({ code: label, reason: `type="${airport.type}"` });
    }
    if (!COUNTRY_CODE_RE.test(airport.country_code)) {
        badCountryCode.push({ code: label, reason: `country_code="${airport.country_code}"` });
    }
    if (airport.scheduled_service !== 'TRUE' && airport.scheduled_service !== 'FALSE') {
        badScheduledService.push({ code: label, reason: `scheduled_service=${JSON.stringify(airport.scheduled_service)}` });
    }
    if (typeof airport.utc !== 'number' || !isFinite(airport.utc)) {
        badUtc.push({ code: label, reason: `utc=${JSON.stringify(airport.utc)}` });
    }
    if (airport.elevation_ft !== null && airport.elevation_ft !== undefined
        && (typeof airport.elevation_ft !== 'number' || !isPlausibleElevation(airport.elevation_ft))) {
        badElevation.push({ code: label, reason: `elevation_ft=${JSON.stringify(airport.elevation_ft)}` });
    }
    if (airport.runway_length !== null && airport.runway_length !== undefined
        && (typeof airport.runway_length !== 'number' || !isPlausibleRunwayLength(airport.runway_length, airport.type))) {
        badRunwayLength.push({ code: label, reason: `runway_length=${JSON.stringify(airport.runway_length)}` });
    }

    if (!isValidTimeZone(airport.time)) {
        badTimezone.push({ code: label, reason: `time=${JSON.stringify(airport.time)}` });
    } else if (Object.prototype.hasOwnProperty.call(TZ_RENAMES, airport.time)) {
        badTimezone.push({ code: label, reason: `time="${airport.time}" is a retired spelling, use "${TZ_RENAMES[airport.time]}"` });
    }
    if (typeof airport.city !== 'string' || typeof airport.city_code !== 'string' || (airport.city_code !== '' && !/^[A-Z]{3}$/.test(airport.city_code))) {
        badCity.push({ code: label, reason: `city=${JSON.stringify(airport.city)} city_code=${JSON.stringify(airport.city_code)}` });
    }
    if (typeof airport.icao !== 'string' || typeof airport.iata !== 'string') {
        badCodeType.push({ code: label, reason: `iata=${JSON.stringify(airport.iata)} icao=${JSON.stringify(airport.icao)}` });
    }
    if (typeof airport.icao === 'string' && airport.icao !== '' && !/^[A-Z0-9]{4}$/.test(airport.icao)) {
        badIcaoFormat.push({ code: label, reason: `icao=${JSON.stringify(airport.icao)}` });
    }
    const expectedPrefixes = COUNTRY_ICAO_PREFIXES[airport.country_code];
    if (expectedPrefixes && typeof airport.icao === 'string' && airport.icao && !ICAO_PREFIX_ALLOWLIST.has(airport.icao) && !ICAO_PREFIX_ALLOWLIST.has(airport.iata)
        && !expectedPrefixes.some(prefix => airport.icao.startsWith(prefix))) {
        badIcaoPrefix.push({ code: label, reason: `country_code="${airport.country_code}" expects ICAO prefix ${expectedPrefixes.join('/')} but got "${airport.icao}"` });
    }
    if (airport.faa_code !== undefined && airport.faa_code !== null && (typeof airport.faa_code !== 'string' || !/^[A-Z0-9]{3}$/.test(airport.faa_code))) {
        badFaaCode.push({ code: label, reason: `faa_code=${JSON.stringify(airport.faa_code)}` });
    }
    for (const [field, issues] of [['website', badWebsite], ['wikipedia', badWikipedia]] as const) {
        const value = (airport as unknown as Record<string, unknown>)[field];
        if (value !== undefined && (typeof value !== 'string' || (value !== '' && !HTTP_URL_RE.test(value)))) {
            issues.push({ code: label, reason: `${field}=${JSON.stringify(value)}` });
        }
    }

    if (airport.runway_length === null || airport.runway_length === undefined) missingRunwayLength++;
    if (airport.elevation_ft === null || airport.elevation_ft === undefined) missingElevationFt++;
    if (!airport.iata) missingIata++;
    if (!airport.icao) missingIcao++;
});

function reportIssues(title: string, issues: FieldIssue[]): void {
    console.log(`\n📊 ${title}`);
    if (issues.length > 0) {
        addError(`Found ${issues.length} records with invalid ${title.toLowerCase()}`);
        issues.slice(0, 10).forEach(({ code, reason }) => console.error(`   - ${code}: ${reason}`));
        if (issues.length > 10) console.error(`   ... and ${issues.length - 10} more`);
    } else {
        console.log(`✅ All records have valid ${title.toLowerCase()}`);
    }
}

reportIssues('Latitude range (-90..90)', badLatitude);
reportIssues('Longitude range (-180..180)', badLongitude);
reportIssues('Continent code', badContinent);
reportIssues('Airport type', badType);
reportIssues('Country code format', badCountryCode);
reportIssues('scheduled_service value (must be "TRUE" or "FALSE")', badScheduledService);
reportIssues('utc field (must be numeric)', badUtc);
reportIssues(`elevation_ft (must be ${MIN_PLAUSIBLE_ELEVATION_FT} to ${MAX_PLAUSIBLE_ELEVATION_FT} ft or null)`, badElevation);
reportIssues(`runway_length (must be ${MIN_PLAUSIBLE_RUNWAY_FT} to ${MAX_PLAUSIBLE_RUNWAY_FT} ft or null; heliports can be shorter)`, badRunwayLength);
reportIssues('IANA timezone (time field)', badTimezone);
reportIssues('city / city_code fields', badCity);
reportIssues('iata/icao field type (must be strings)', badCodeType);
reportIssues('website URL (must be empty or http(s)://)', badWebsite);
reportIssues('wikipedia URL (must be empty or http(s)://)', badWikipedia);
reportIssues('ICAO format (must be empty or 4 alphanumeric characters)', badIcaoFormat);
reportIssues('ICAO prefix matches country code', badIcaoPrefix);
reportIssues('FAA code format (must be 3 alphanumeric characters)', badFaaCode);

// Two records at exactly the same position are almost always one airport stored twice
// (a stale code next to the current one). Separate facilities, such as an airport and
// its seaplane base, should carry their own coordinates.
const recordsByPosition = new Map<string, string[]>();
const sharedPosition: FieldIssue[] = [];
airportsData.forEach(airport => {
    const key = `${airport.latitude},${airport.longitude}`;
    const label = airport.iata || airport.icao || airport.faa_code || airport.airport || '(unknown)';
    const existing = recordsByPosition.get(key);
    if (existing) {
        sharedPosition.push({ code: label, reason: `same coordinates (${key}) as ${existing.join(', ')}` });
        existing.push(label);
    } else {
        recordsByPosition.set(key, [label]);
    }
});
reportIssues('unique coordinates (no two records at the same position)', sharedPosition);

// --- Report-only: known, non-blocking data gaps ---

console.log('\n📋 Data completeness (informational, does not fail validation):');
console.log(`   - Missing IATA code: ${missingIata}`);
console.log(`   - Missing ICAO code: ${missingIcao}`);
console.log(`   - Missing runway_length: ${missingRunwayLength}`);
console.log(`   - Missing elevation_ft: ${missingElevationFt}`);

console.log('\n' + '='.repeat(50));
if (hasErrors) {
    console.error('❌ VALIDATION FAILED:');
    errors.forEach(e => console.error(`   - ${e}`));
    console.error('\nPlease fix the issues above before proceeding.\n');
    process.exit(1);
} else {
    console.log('✅ VALIDATION PASSED: dataset is structurally sound!\n');
    process.exit(0);
}
