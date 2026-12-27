/**
 * Longest open runway from OurAirports, the reference for `runway_length`.
 *
 * An airport takes the length of its longest open runway in OurAirports. Where OurAirports
 * has none, the current value stays unless no real runway could have it, in which case it is
 * cleared. RUNWAY_LENGTH_OVERRIDES then corrects values that are wrong in OurAirports.
 *
 * Used by refresh_ourairports.ts on every refresh, and by build_runways.ts, so that
 * `runway_length` and getRunways() agree.
 */

/** A code can be reused for another airport, so the position has to agree too. */
const MAX_OFFSET_DEGREES = 0.5;
/** Shorter values are helipads or mistyped, except at heliports. */
export const MIN_PLAUSIBLE_RUNWAY_FT = 300;
/** The longest paved runways in use (Shigatse, Ulyanovsk) are 16,404 ft. */
export const MAX_PLAUSIBLE_RUNWAY_FT = 16_500;

/**
 * Wrong in OurAirports, keyed by ICAO. For most of them the runway ends given by
 * OurAirports itself are as far apart as the length here.
 */
export const RUNWAY_LENGTH_OVERRIDES: Record<string, { lengthFt: number; source: string }> = {
    BIAR: { lengthFt: 7874, source: 'https://en.wikipedia.org/wiki/Akureyri_Airport (2,400 m)' },
    DTTG: { lengthFt: 9836, source: 'https://en.wikipedia.org/wiki/Gabès_–_Matmata_International_Airport (2,998 m)' },
    EDHI: { lengthFt: 10443, source: 'https://en.wikipedia.org/wiki/Hamburg_Finkenwerder_Airport (3,183 m)' },
    EISG: { lengthFt: 3933, source: 'https://en.wikipedia.org/wiki/Sligo_Airport (1,199 m)' },
    FBMN: { lengthFt: 12139, source: 'https://en.wikipedia.org/wiki/Maun_Airport (3,700 m)' },
    FNSO: { lengthFt: 6857, source: 'https://en.wikipedia.org/wiki/Soyo_Airport (2,090 m)' },
    GMTA: { lengthFt: 8202, source: 'https://en.wikipedia.org/wiki/Cherif_Al_Idrissi_Airport (2,500 m)' },
    HEMA: { lengthFt: 9843, source: 'https://en.wikipedia.org/wiki/Marsa_Alam_International_Airport (3,000 m)' },
    LEVC: { lengthFt: 10548, source: 'https://en.wikipedia.org/wiki/Valencia_Airport (3,215 m)' },
    LMML: { lengthFt: 11627, source: 'https://en.wikipedia.org/wiki/Malta_International_Airport (3,544 m)' },
    SAMR: { lengthFt: 7726, source: 'https://en.wikipedia.org/wiki/San_Rafael_Airport_(Argentina) (2,355 m)' },
    SWEK: { lengthFt: 4593, source: 'https://en.wikipedia.org/wiki/Canarana_Airport (1,400 m)' },
    VAPO: { lengthFt: 8329, source: 'https://en.wikipedia.org/wiki/Pune_Airport (2,539 m)' },
    YMHU: { lengthFt: 8202, source: 'https://en.wikipedia.org/wiki/McArthur_River_Mine_Airport (2,500 m)' },
};

/** The OurAirports airports.csv columns this module reads. */
export interface RunwayAirportRow {
    ident: string;
    iata_code: string;
    icao_code: string;
    gps_code: string;
    latitude_deg: string;
    longitude_deg: string;
}

/** The OurAirports runways.csv columns this module reads. */
export interface RunwayLengthRow {
    airport_ident: string;
    length_ft: string;
    closed: string;
}

export interface RunwayLengthTarget {
    iata: string;
    icao: string | number;
    latitude: number;
    longitude: number;
    type: string;
    runway_length?: number | null;
}

export interface RunwayLengthStats {
    updated: number;
    filled: number;
    unchanged: number;
    cleared: number;
}

/** A length in feet; blank, zero and negative cells are unknown. */
export function feet(value: string): number | null {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/** Whether a length is one a runway of an airport of this type can have. */
export function isPlausibleRunwayLength(lengthFt: number, type: string): boolean {
    return lengthFt > 0 && lengthFt <= MAX_PLAUSIBLE_RUNWAY_FT && (type === 'heliport' || lengthFt >= MIN_PLAUSIBLE_RUNWAY_FT);
}

/**
 * Returns a lookup of an airport's runways: open ones first, then the longest first. An
 * override replaces the length of the longest open one.
 */
export function createRunwayLookup<T extends RunwayLengthRow>(
    airportRows: RunwayAirportRow[],
    runwayRows: T[],
): (airport: Pick<RunwayLengthTarget, 'iata' | 'icao' | 'latitude' | 'longitude'>) => T[] {
    const rowsByCode = new Map<string, RunwayAirportRow[]>();
    for (const row of airportRows) {
        for (const code of new Set([row.ident, row.icao_code, row.gps_code, row.iata_code])) {
            if (!code) continue;
            const rows = rowsByCode.get(code);
            if (rows) rows.push(row);
            else rowsByCode.set(code, [row]);
        }
    }
    const runwaysByIdent = new Map<string, T[]>();
    for (const row of runwayRows) {
        const rows = runwaysByIdent.get(row.airport_ident);
        if (rows) rows.push(row);
        else runwaysByIdent.set(row.airport_ident, [row]);
    }

    return ({ iata, icao, latitude, longitude }) => {
        // Entries for one place can repeat (such as a closed duplicate); take the first with runways.
        const source = [...(rowsByCode.get(String(icao)) ?? []), ...(rowsByCode.get(iata) ?? [])].find(row =>
            runwaysByIdent.has(row.ident)
            && Math.abs(Number(row.latitude_deg) - latitude) < MAX_OFFSET_DEGREES
            // Wrapped, so 179.9 and -179.9 are 0.2 degrees apart.
            && Math.abs((Number(row.longitude_deg) - longitude + 540) % 360 - 180) < MAX_OFFSET_DEGREES);
        const longestFirst = (a: T, b: T) =>
            Number(a.closed) - Number(b.closed) || (feet(b.length_ft) ?? 0) - (feet(a.length_ft) ?? 0);
        const runways = [...(source ? runwaysByIdent.get(source.ident)! : [])].sort(longestFirst);
        const override = RUNWAY_LENGTH_OVERRIDES[String(icao)];
        if (override && runways[0]?.closed === '0') {
            runways[0] = { ...runways[0], length_ft: String(override.lengthFt) };
            // Another runway can be longer than the corrected one.
            runways.sort(longestFirst);
        }
        return runways;
    };
}

/** Sets `runway_length` on every airport and returns what changed. */
export function applyRunwayLengths(
    airports: RunwayLengthTarget[],
    runwaysOf: (airport: RunwayLengthTarget) => RunwayLengthRow[],
): RunwayLengthStats {
    const stats: RunwayLengthStats = { updated: 0, filled: 0, unchanged: 0, cleared: 0 };
    for (const airport of airports) {
        const plausible = (value: number | null) => (value !== null && isPlausibleRunwayLength(value, airport.type) ? value : null);
        const current = airport.runway_length ?? null;
        const longest = runwaysOf(airport)[0];
        // The lookup has applied the override; it is only needed here when there is no usable runway.
        const reference = (longest && longest.closed !== '1' ? plausible(feet(longest.length_ft)) : null)
            ?? RUNWAY_LENGTH_OVERRIDES[String(airport.icao)]?.lengthFt
            ?? null;
        const next = reference ?? plausible(current);
        if (next === current) stats.unchanged++;
        else if (next === null) stats.cleared++;
        else if (current === null) stats.filled++;
        else stats.updated++;
        airport.runway_length = next;
    }
    return stats;
}
