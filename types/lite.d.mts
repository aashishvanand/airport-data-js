/**
 * @module airport-data/lite
 * @description Same API as `airport-data-js`, backed by a smaller dataset that omits
 * the `wikipedia`, `website`, `flightradar24_url`, `radarbox_url` and `flightaware_url`
 * fields. `getAirportLinks` therefore returns an object with every link undefined.
 */
export * from './core.mjs';
export { AirportNotFoundError, setFutureFlags, ValidationError, type AirportDataErrorCode, type FutureFlags, } from './errors.mjs';
export type { GeoJSONFeature, GeoJSONFeatureCollection, GeoJSONLineString, GeoJSONMultiLineString, GeoJSONPoint, GeoJSONPosition, } from './geojson.mjs';
export { executeTool, type ToolArgsMap, type ToolName, type ToolResultMap } from './execute.mjs';
