/**
 * Dispatches the JSON Schema tool definitions from `airport-data-js/tools` to the
 * library functions, flattening the arguments the way the schemas describe them.
 *
 * Lives in the main entry point (which has the dataset registered) rather than in
 * `airport-data-js/tools`, so the tools bundle stays small.
 */

import * as api from './core';
import { airportTools, type ToolDefinition } from './tools';
import { canonicalToolArgs, validateToolArgs } from './validate-args';

type Args = Record<string, unknown>;

const FILTER_KEYS = [
    'iata', 'icao', 'faa_code', 'time', 'utc', 'country_code', 'continent', 'airport',
    'city', 'city_code', 'latitude', 'longitude', 'elevation_ft', 'type', 'scheduled_service',
    'wikipedia', 'website', 'runway_length', 'flightradar24_url', 'radarbox_url',
    'flightaware_url', 'has_scheduled_service', 'min_runway_ft',
] as const;

function pickFilters(args: Args): Record<string, unknown> {
    const filters: Record<string, unknown> = {};
    for (const key of FILTER_KEYS) {
        if (args[key] !== undefined) filters[key] = args[key];
    }
    return filters;
}

const TOOL_DISPATCH: Record<string, (args: Args) => unknown> = {
    getAirportByIata: args => api.getAirportByIata(args.iataCode as string),
    getAirportByIcao: args => api.getAirportByIcao(args.icaoCode as string),
    getAirportByCountryCode: args => api.getAirportByCountryCode(args.countryCode as string),
    getAirportByContinent: args => api.getAirportByContinent(args.continentCode as string),
    searchByName: args => api.searchByName(args.query as string),
    findNearbyAirports: args => api.findNearbyAirports(
        args.lat as number,
        args.lon as number,
        (args.radiusKm as number | undefined) ?? 100,
        args.limit as number | undefined,
    ),
    getAirportsByType: args => api.getAirportsByType(args.type as string, args.limit as number | undefined),
    getAutocompleteSuggestions: args => api.getAutocompleteSuggestions(args.query as string),
    calculateDistance: args => api.calculateDistance(args.code1 as string, args.code2 as string),
    getAirportLinks: args => api.getAirportLinks(args.code as string),
    getAirportsByTimezone: args => api.getAirportsByTimezone(args.timezone as string),
    findAirports: args => api.findAirports(pickFilters(args) as Parameters<typeof api.findAirports>[0]),
    getAirportStatsByCountry: args => api.getAirportStatsByCountry(args.countryCode as string),
    getAirportStatsByContinent: args => api.getAirportStatsByContinent(args.continentCode as string),
    getLargestAirportsByContinent: args => api.getLargestAirportsByContinent(
        args.continentCode as string,
        args.limit as number | undefined,
        args.sortBy as 'runway' | 'elevation' | undefined,
    ),
    getMultipleAirports: args => api.getMultipleAirports(args.codes as string[]),
    calculateDistanceMatrix: args => api.calculateDistanceMatrix(args.codes as string[]),
    findNearestAirport: args => api.findNearestAirport(
        args.lat as number,
        args.lon as number,
        pickFilters(args) as Parameters<typeof api.findNearestAirport>[2],
    ),
    validateIataCode: args => api.validateIataCode(args.code as string),
    validateIcaoCode: args => api.validateIcaoCode(args.code as string),
    getAirportCount: args => api.getAirportCount(pickFilters(args) as Parameters<typeof api.getAirportCount>[0]),
    isAirportOperational: args => api.isAirportOperational(args.code as string),
    search: args => api.search(args.query as string, {
        limit: args.limit as number | undefined,
        scheduledOnly: args.scheduledOnly as boolean | undefined,
        types: args.types as string[] | undefined,
        country_code: args.country_code as string | undefined,
        fuzzy: args.fuzzy as boolean | undefined,
    }),
    getAirportsByCity: args => api.getAirportsByCity(args.city as string),
    getAirportsByCityCode: args => api.getAirportsByCityCode(args.cityCode as string),
    getUtcOffset: args => api.getUtcOffset(args.code as string, args.date as string | undefined),
    getLocalTime: args => api.getLocalTime(args.code as string, args.date as string | undefined),
    formatAirportTime: args => {
        const { code, ...options } = args;
        return api.formatAirportTime(code as string, options as Parameters<typeof api.formatAirportTime>[1]);
    },
};

/**
 * Strongly-typed argument shapes for every tool in `airportTools`.
 */
export interface ToolArgsMap {
    getAirportByIata: { iataCode: string };
    getAirportByIcao: { icaoCode: string };
    getAirportByCountryCode: { countryCode: string };
    getAirportByContinent: { continentCode: string };
    searchByName: { query: string };
    findNearbyAirports: { lat: number; lon: number; radiusKm?: number; limit?: number };
    getAirportsByType: { type: string; limit?: number };
    getAutocompleteSuggestions: { query: string };
    calculateDistance: { code1: string; code2: string };
    getAirportLinks: { code: string };
    getAirportsByTimezone: { timezone: string };
    findAirports: api.AirportFilters;
    getAirportStatsByCountry: { countryCode: string };
    getAirportStatsByContinent: { continentCode: string };
    getLargestAirportsByContinent: { continentCode: string; limit?: number; sortBy?: api.SortBy };
    getMultipleAirports: { codes: string[] };
    calculateDistanceMatrix: { codes: string[] };
    findNearestAirport: { lat: number; lon: number } & api.AirportFilters;
    validateIataCode: { code: string };
    validateIcaoCode: { code: string };
    getAirportCount: api.AirportFilters;
    isAirportOperational: { code: string };
    search: { query: string } & api.SearchOptions;
    getAirportsByCity: { city: string };
    getAirportsByCityCode: { cityCode: string };
    getUtcOffset: { code: string; date?: string };
    getLocalTime: { code: string; date?: string };
    formatAirportTime: { code: string } & api.FormatAirportTimeOptions;
}

/** Union of all known tool names. */
export type ToolName = keyof ToolArgsMap;

/** Resolved return type for every tool in `airportTools`, derived from `core`. */
export interface ToolResultMap {
    getAirportByIata: Awaited<ReturnType<typeof api.getAirportByIata>>;
    getAirportByIcao: Awaited<ReturnType<typeof api.getAirportByIcao>>;
    getAirportByCountryCode: Awaited<ReturnType<typeof api.getAirportByCountryCode>>;
    getAirportByContinent: Awaited<ReturnType<typeof api.getAirportByContinent>>;
    searchByName: Awaited<ReturnType<typeof api.searchByName>>;
    findNearbyAirports: Awaited<ReturnType<typeof api.findNearbyAirports>>;
    getAirportsByType: Awaited<ReturnType<typeof api.getAirportsByType>>;
    getAutocompleteSuggestions: Awaited<ReturnType<typeof api.getAutocompleteSuggestions>>;
    calculateDistance: Awaited<ReturnType<typeof api.calculateDistance>>;
    getAirportLinks: Awaited<ReturnType<typeof api.getAirportLinks>>;
    getAirportsByTimezone: Awaited<ReturnType<typeof api.getAirportsByTimezone>>;
    findAirports: Awaited<ReturnType<typeof api.findAirports>>;
    getAirportStatsByCountry: Awaited<ReturnType<typeof api.getAirportStatsByCountry>>;
    getAirportStatsByContinent: Awaited<ReturnType<typeof api.getAirportStatsByContinent>>;
    getLargestAirportsByContinent: Awaited<ReturnType<typeof api.getLargestAirportsByContinent>>;
    getMultipleAirports: Awaited<ReturnType<typeof api.getMultipleAirports>>;
    calculateDistanceMatrix: Awaited<ReturnType<typeof api.calculateDistanceMatrix>>;
    findNearestAirport: Awaited<ReturnType<typeof api.findNearestAirport>>;
    validateIataCode: Awaited<ReturnType<typeof api.validateIataCode>>;
    validateIcaoCode: Awaited<ReturnType<typeof api.validateIcaoCode>>;
    getAirportCount: Awaited<ReturnType<typeof api.getAirportCount>>;
    isAirportOperational: Awaited<ReturnType<typeof api.isAirportOperational>>;
    search: Awaited<ReturnType<typeof api.search>>;
    getAirportsByCity: Awaited<ReturnType<typeof api.getAirportsByCity>>;
    getAirportsByCityCode: Awaited<ReturnType<typeof api.getAirportsByCityCode>>;
    getUtcOffset: Awaited<ReturnType<typeof api.getUtcOffset>>;
    getLocalTime: Awaited<ReturnType<typeof api.getLocalTime>>;
    formatAirportTime: Awaited<ReturnType<typeof api.formatAirportTime>>;
}

/**
 * Executes a tool by name with arguments shaped like its JSON Schema
 * (see `airport-data-js/tools`). Flattened tool arguments are mapped back to the
 * function signatures, so no hand-mapping is needed.
 *
 * When `name` is a known {@link ToolName} literal, `args` and the return type are
 * inferred from {@link ToolArgsMap} and {@link ToolResultMap}. Dynamic string names
 * fall back to `Promise<unknown>`.
 *
 * @param name - One of the names in `airportTools`.
 * @param args - Arguments for the tool.
 * @returns Whatever the underlying function returns.
 * @throws If the tool name is unknown, or the arguments do not match the tool's JSON
 *   Schema (types, required fields, enums, ranges, patterns; undeclared arguments are ignored by the check).
 *
 * @example
 * ```typescript
 * import { executeTool } from 'airport-data-js';
 *
 * const airports = await executeTool('search', { query: 'New York', limit: 3 }); // AirportSearchResult[]
 * const count = await executeTool('getAirportCount'); // number
 * ```
 */
const TOOL_SCHEMAS = new Map<string, ToolDefinition>(airportTools.map(tool => [tool.name, tool]));

export async function executeTool<K extends ToolName>(
    name: K,
    ...args: {} extends ToolArgsMap[K] ? [args?: ToolArgsMap[K]] : [args: ToolArgsMap[K]]
): Promise<ToolResultMap[K]>;
export async function executeTool(name: string, args?: Args): Promise<unknown>;
export async function executeTool(name: string, args: Args = {}): Promise<unknown> {
    // Own properties only: "constructor", "toString" or "__proto__" must not resolve to
    // something inherited from Object.prototype.
    const dispatch = typeof name === 'string' && Object.prototype.hasOwnProperty.call(TOOL_DISPATCH, name)
        ? TOOL_DISPATCH[name]
        : undefined;
    const schema = typeof name === 'string' ? TOOL_SCHEMAS.get(name) : undefined;
    if (!dispatch || !schema) {
        const shown = typeof name === 'string' ? name.slice(0, 64) : String(typeof name);
        throw new Error(`Unknown tool: ${shown}. Available tools: ${Object.keys(TOOL_DISPATCH).join(', ')}`);
    }
    const given = args ?? {};
    const problems = validateToolArgs(schema, given);
    if (problems.length > 0) {
        throw new Error(`Invalid arguments for ${name}: ${problems.join('; ')}`);
    }
    // Hand core the values exactly as they were checked (trimmed, case-normalized),
    // so a value that passes the check cannot fail or match nothing downstream.
    return dispatch(canonicalToolArgs(schema, given));
}
