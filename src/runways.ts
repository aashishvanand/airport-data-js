/**
 * @module airport-data/runways
 * @description Runways of each airport: dimensions, surface, lighting, designators and closed
 * status. A separate entry point with its own data, so the other bundles do not grow.
 *
 * @example
 * ```typescript
 * import { getRunways } from 'airport-data-js/runways';
 *
 * const runways = await getRunways('LHR');
 * console.log(runways[0].ident);     // "09L/27R"
 * console.log(runways[0].length_ft); // 12799
 * ```
 */

import { AirportNotFoundError, ValidationError } from './errors';
import { base64ToBytes, gunzipToText } from './gzip';
import payload from './runways.data.json';

export { AirportNotFoundError, ValidationError, type AirportDataErrorCode } from './errors';

/** Surface groups of {@link Runway.surface_type}, derived from the free-text `surface`. */
export type RunwaySurfaceType =
    | 'asphalt'
    | 'concrete'
    /** Hard surface that is a mix of asphalt and concrete, or not specified further. */
    | 'paved'
    | 'gravel'
    | 'grass'
    /** Earth, clay, sand and similar. */
    | 'dirt'
    | 'water'
    /** Snow or ice. */
    | 'ice'
    /** Known, but none of the above, such as metal, wood or a rooftop. */
    | 'other'
    /** Missing, or not recognized. */
    | 'unknown';

/** One runway, water runway or helipad. */
export interface Runway {
    /** Both designators ("09L/27R"), or one when only one is known ("H1"). `""` when unknown. */
    ident: string;
    /** Designator of the low-numbered end, e.g. "09L". `""` when unknown. */
    le_ident: string;
    /** Designator of the high-numbered end, e.g. "27R". `""` when unknown, as for helipads. */
    he_ident: string;
    /** Length in feet, or null when unknown. */
    length_ft: number | null;
    /** Width in feet, or null when unknown. */
    width_ft: number | null;
    /** Surface as written in the source, e.g. "ASPH-G" or "concrete". `""` when unknown. */
    surface: string;
    /** Surface group, for filtering. */
    surface_type: RunwaySurfaceType;
    /** Whether the runway has lights. */
    lighted: boolean;
    /** Whether the runway is closed. */
    closed: boolean;
}

/** Columns of the payload. `runways` counts the rows of each airport, which are in airport order. */
interface RunwayColumns {
    iata: string[];
    icao: string[];
    runways: number[];
    le_ident: string[];
    he_ident: string[];
    length_ft: Array<number | null>;
    width_ft: Array<number | null>;
    surface: string[];
    surface_type: RunwaySurfaceType[];
    lighted: number[];
    closed: number[];
}

let columns: RunwayColumns | null = null;
/** First and last (exclusive) row of each airport, by IATA and ICAO code. */
let ranges: Map<string, [start: number, end: number]> | null = null;

function load(): { columns: RunwayColumns; ranges: Map<string, [number, number]> } {
    if (!columns || !ranges) {
        const loaded = JSON.parse(gunzipToText(base64ToBytes(payload.gzip))) as RunwayColumns;
        const index = new Map<string, [number, number]>();
        let start = 0;
        loaded.runways.forEach((count, i) => {
            const range: [number, number] = [start, start + count];
            // IATA codes have 3 characters and ICAO codes 4, so they cannot clash.
            for (const code of [loaded.iata[i], loaded.icao[i]]) if (code) index.set(code, range);
            start += count;
        });
        columns = loaded;
        ranges = index;
    }
    return { columns, ranges };
}

/**
 * Gets the runways of an airport, open ones first and the longest first within each group.
 *
 * @param code - IATA or ICAO code, in any case.
 * @returns The runways, including closed ones; `[]` when the airport has no runway data.
 * @throws {@link ValidationError} if the code is not a 3-letter IATA or 4-character ICAO code,
 *   and {@link AirportNotFoundError} if no airport has it.
 *
 * @example
 * ```typescript
 * const open = (await getRunways('JFK')).filter(runway => !runway.closed);
 * const paved = open.filter(runway => ['asphalt', 'concrete', 'paved'].includes(runway.surface_type));
 * ```
 */
export async function getRunways(code: string): Promise<Runway[]> {
    const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!/^(?:[A-Z]{3}|[A-Z0-9]{4})$/.test(key)) {
        throw new ValidationError("Invalid airport code. Provide a 3-letter IATA or 4-character ICAO code, e.g. 'LHR' or 'EGLL'.");
    }
    const data = load();
    const range = data.ranges.get(key);
    if (!range) throw new AirportNotFoundError(`Airport not found for code: ${key}`, [key]);

    const c = data.columns;
    const result: Runway[] = [];
    for (let i = range[0]; i < range[1]; i++) {
        result.push({
            ident: [c.le_ident[i], c.he_ident[i]].filter(Boolean).join('/'),
            le_ident: c.le_ident[i],
            he_ident: c.he_ident[i],
            length_ft: c.length_ft[i],
            width_ft: c.width_ft[i],
            surface: c.surface[i],
            surface_type: c.surface_type[i],
            lighted: c.lighted[i] === 1,
            closed: c.closed[i] === 1,
        });
    }
    return result;
}
