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
export { AirportNotFoundError, ValidationError, type AirportDataErrorCode } from './errors.mjs';
/** Surface groups of {@link Runway.surface_type}, derived from the free-text `surface`. */
export type RunwaySurfaceType = 'asphalt' | 'concrete'
/** Hard surface that is a mix of asphalt and concrete, or not specified further. */
 | 'paved' | 'gravel' | 'grass'
/** Earth, clay, sand and similar. */
 | 'dirt' | 'water'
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
export declare function getRunways(code: string): Promise<Runway[]>;
