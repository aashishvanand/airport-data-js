/**
 * @module airport-data
 * @description A comprehensive TypeScript library for airport data lookup by IATA, ICAO,
 * city, country, continent, timezone, coordinates, and more. Includes LLM-friendly typed interfaces.
 *
 * This entry point ships the full dataset. Use `airport-data-js/lite` for a smaller
 * bundle without the website, Wikipedia, and flight-tracker URL fields.
 */
export * from './core.mjs';
export { AirportNotFoundError, setFutureFlags, ValidationError, type AirportDataErrorCode, type FutureFlags, } from './errors.mjs';
export type { GeoJSONFeature, GeoJSONFeatureCollection, GeoJSONLineString, GeoJSONMultiLineString, GeoJSONPoint, GeoJSONPosition, } from './geojson.mjs';
export { executeTool, type ToolArgsMap, type ToolName, type ToolResultMap } from './execute.mjs';
