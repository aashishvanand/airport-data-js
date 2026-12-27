/**
 * Field elevation from OurAirports, the reference for `elevation_ft`.
 *
 * An airport takes the OurAirports value when a record with its ICAO code (as
 * icao_code, ident or gps_code) or its IATA code lies within ELEVATION_MATCH_KM of
 * its coordinates. Without a match, a value outside the range any real airport can
 * have is cleared. ELEVATION_OVERRIDES then corrects values that are wrong in
 * OurAirports too.
 *
 * Used by refresh_ourairports.ts on every refresh, and by fix_elevations.ts to
 * correct the dataset on its own. Same rules as scripts/fix_airport_data.py in
 * airport-data-python.
 */

/** Stricter than the refresh's general match distance: elevation is copied as is. */
export const ELEVATION_MATCH_KM = 10;
/** Daocheng Yading (DCY), the highest airport in the world, is 14,472 ft. */
export const MAX_PLAUSIBLE_ELEVATION_FT = 14_600;
/** The Dead Sea area is about -1,400 ft; nothing with a runway sits lower. */
export const MIN_PLAUSIBLE_ELEVATION_FT = -1_500;

/**
 * Wrong in OurAirports as well, keyed by ICAO. The first three hold the runway length
 * (2,600 m, 2,400 m and 3,000 m in feet); CQW, HTT and Camooweal CML hold the elevation
 * in metres; PZI is simply off.
 */
export const ELEVATION_OVERRIDES: Record<string, { elevationFt: number; source: string }> = {
    ZGDY: { elevationFt: 712, source: 'https://en.wikipedia.org/wiki/Zhangjiajie_Hehua_International_Airport (217 m)' },
    ZUMY: { elevationFt: 1703, source: 'https://zh.wikipedia.org/wiki/绵阳南郊机场 (aerodrome elevation 519.2 m)' },
    ZLDL: { elevationFt: 9380, source: 'https://en.wikipedia.org/wiki/Delingha_Airport (2,860 m)' },
    ZUWL: { elevationFt: 5730, source: 'https://en.wikipedia.org/wiki/Chongqing_Xiannüshan_Airport (1,746.5 m)' },
    ZLHX: { elevationFt: 9662, source: 'https://en.wikipedia.org/wiki/Huatugou_Airport (2,945 m)' },
    ZUZH: { elevationFt: 6483, source: "https://en.wikipedia.org/wiki/Panzhihua_Bao'anying_Airport (1,976 m)" },
    YCMW: { elevationFt: 780, source: 'https://en.wikipedia.org/wiki/Camooweal_Airport (780 ft)' },
};

/** The OurAirports airports.csv columns this module reads. */
export interface ElevationRow {
    ident: string;
    icao_code: string;
    gps_code: string;
    iata_code: string;
    latitude_deg: string;
    longitude_deg: string;
    elevation_ft: string;
}

export interface ElevationTarget {
    iata: string;
    icao: string | number;
    latitude: number;
    longitude: number;
    elevation_ft: number | null;
}

/** Every row per code: codes repeat in OurAirports (IATA codes especially), and only one
 * of the rows may lie near the airport. */
export interface ElevationIndex {
    icao_code: Map<string, ElevationRow[]>;
    ident: Map<string, ElevationRow[]>;
    gps_code: Map<string, ElevationRow[]>;
    iata_code: Map<string, ElevationRow[]>;
}

export interface ElevationStats {
    updated: number;
    filled: number;
    unchanged: number;
    nulled: number;
    unmatched: number;
    overridden: number;
}

export function buildElevationIndex(rows: ElevationRow[]): ElevationIndex {
    const index: ElevationIndex = { icao_code: new Map(), ident: new Map(), gps_code: new Map(), iata_code: new Map() };
    for (const row of rows) {
        for (const field of ['icao_code', 'ident', 'gps_code', 'iata_code'] as const) {
            const key = row[field];
            if (!key) continue;
            const rows = index[field].get(key);
            if (rows) rows.push(row);
            else index[field].set(key, [row]);
        }
    }
    return index;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const p = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * p / 2) ** 2
        + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin((lon2 - lon1) * p / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(a));
}

function toNumber(value: string | undefined): number | null {
    if (value === undefined || value.trim() === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

/** The OurAirports record for an airport, or undefined when none is close enough. */
export function findElevationMatch(airport: ElevationTarget, index: ElevationIndex): ElevationRow | undefined {
    if (!Number.isFinite(airport.latitude) || !Number.isFinite(airport.longitude)) return undefined;
    const icao = airport.icao ? String(airport.icao) : '';
    const candidates = [
        ...(icao ? index.icao_code.get(icao) ?? [] : []),
        ...(icao ? index.ident.get(icao) ?? [] : []),
        ...(icao ? index.gps_code.get(icao) ?? [] : []),
        ...(airport.iata ? index.iata_code.get(airport.iata) ?? [] : []),
    ];
    for (const row of candidates) {
        const lat = toNumber(row.latitude_deg);
        const lon = toNumber(row.longitude_deg);
        if (lat === null || lon === null) continue;
        if (haversineKm(airport.latitude, airport.longitude, lat, lon) <= ELEVATION_MATCH_KM) return row;
    }
    return undefined;
}

/** Whether an elevation is one a real airport can have. */
export function isPlausibleElevation(feet: number): boolean {
    return feet >= MIN_PLAUSIBLE_ELEVATION_FT && feet <= MAX_PLAUSIBLE_ELEVATION_FT;
}

/** Sets `elevation_ft` on every airport from OurAirports and returns what changed. */
export function applyElevations(airports: ElevationTarget[], index: ElevationIndex): ElevationStats {
    const stats: ElevationStats = { updated: 0, filled: 0, unchanged: 0, nulled: 0, unmatched: 0, overridden: 0 };
    for (const airport of airports) {
        const current = airport.elevation_ft ?? null;
        const override = ELEVATION_OVERRIDES[String(airport.icao)];
        if (override) {
            if (current !== override.elevationFt) stats.overridden++;
            airport.elevation_ft = override.elevationFt;
            continue;
        }
        const row = findElevationMatch(airport, index);
        const value = row ? toNumber(row.elevation_ft) : null;
        // An impossible OurAirports value is no reference: keep or clear the current one below.
        const reference = value !== null && isPlausibleElevation(value) ? value : null;
        if (reference !== null) {
            if (current === null) stats.filled++;
            else if (current !== reference) stats.updated++;
            else stats.unchanged++;
            airport.elevation_ft = reference;
            continue;
        }
        if (!row) stats.unmatched++;
        if (current !== null && !isPlausibleElevation(current)) {
            airport.elevation_ft = null;
            stats.nulled++;
        }
    }
    return stats;
}
