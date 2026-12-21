/**
 * Dispatches the JSON Schema tool definitions from `airport-data-js/tools` to the
 * library functions, flattening the arguments the way the schemas describe them.
 *
 * Lives in the main entry point (which has the dataset registered) rather than in
 * `airport-data-js/tools`, so the tools bundle stays small.
 */
import * as api from './core.mjs';
type Args = Record<string, unknown>;
/**
 * Strongly-typed argument shapes for every tool in `airportTools`.
 */
export interface ToolArgsMap {
    getAirportByIata: {
        iataCode: string;
    };
    getAirportByIcao: {
        icaoCode: string;
    };
    getAirportByCountryCode: {
        countryCode: string;
    };
    getAirportByContinent: {
        continentCode: string;
    };
    searchByName: {
        query: string;
    };
    findNearbyAirports: {
        lat: number;
        lon: number;
        radiusKm?: number;
        limit?: number;
    };
    getAirportsByType: {
        type: string;
        limit?: number;
    };
    getAutocompleteSuggestions: {
        query: string;
    };
    calculateDistance: {
        code1: string;
        code2: string;
    };
    getAirportLinks: {
        code: string;
    };
    getAirportsByTimezone: {
        timezone: string;
    };
    findAirports: api.AirportFilters;
    getAirportStatsByCountry: {
        countryCode: string;
    };
    getAirportStatsByContinent: {
        continentCode: string;
    };
    getLargestAirportsByContinent: {
        continentCode: string;
        limit?: number;
        sortBy?: api.SortBy;
    };
    getMultipleAirports: {
        codes: string[];
    };
    calculateDistanceMatrix: {
        codes: string[];
    };
    findNearestAirport: {
        lat: number;
        lon: number;
    } & api.AirportFilters;
    validateIataCode: {
        code: string;
    };
    validateIcaoCode: {
        code: string;
    };
    getAirportCount: api.AirportFilters;
    isAirportOperational: {
        code: string;
    };
    search: {
        query: string;
    } & api.SearchOptions;
    getAirportsByCity: {
        city: string;
    };
    getAirportsByCityCode: {
        cityCode: string;
    };
    getUtcOffset: {
        code: string;
        date?: string;
    };
    getLocalTime: {
        code: string;
        date?: string;
    };
    formatAirportTime: {
        code: string;
    } & api.FormatAirportTimeOptions;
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
export declare function executeTool<K extends ToolName>(name: K, ...args: {} extends ToolArgsMap[K] ? [args?: ToolArgsMap[K]] : [args: ToolArgsMap[K]]): Promise<ToolResultMap[K]>;
export declare function executeTool(name: string, args?: Args): Promise<unknown>;
export {};
