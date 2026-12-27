/**
 * @module airport-data/tools
 *
 * Pre-built JSON Schema tool definitions for all airport-data functions.
 * Use these with LLM tool-calling frameworks like OpenAI function calling,
 * Anthropic tool use, Vercel AI SDK, or LangChain.
 *
 * @example
 * ```typescript
 * import { airportTools } from 'airport-data-js/tools';
 *
 * // OpenAI function calling
 * const response = await openai.chat.completions.create({
 *     model: 'gpt-5',
 *     messages: [...],
 *     tools: airportTools.map(t => ({ type: 'function', function: t })),
 * });
 *
 * // Anthropic tool use
 * const response = await anthropic.messages.create({
 *     model: 'claude-sonnet-4-5',
 *     messages: [...],
 *     tools: airportTools.map(t => ({
 *         name: t.name,
 *         description: t.description,
 *         input_schema: t.parameters,
 *     })),
 * });
 * ```
 */
export interface ToolProperty {
    type: string;
    description: string;
    enum?: string[];
    items?: {
        type: string;
        pattern?: string;
        enum?: string[];
    };
    default?: unknown;
    minimum?: number;
    maximum?: number;
    pattern?: string;
    minLength?: number;
    maxLength?: number;
    minItems?: number;
    maxItems?: number;
}
export interface ToolDefinition {
    name: string;
    description: string;
    parameters: {
        type: 'object';
        properties: Record<string, ToolProperty>;
        required: string[];
        additionalProperties?: false;
    };
}
export type ToolArgMapping = {
    kind: 'arg';
    key: string;
    default?: unknown;
} | {
    kind: 'filters';
} | {
    kind: 'object';
    keys: string[];
} | {
    kind: 'restObject';
    exclude: string[];
};
export interface ToolDispatchSpec {
    name: string;
    args: readonly ToolArgMapping[];
}
/**
 * Full set of filter keys accepted by findAirports, findNearestAirport and getAirportCount.
 * Shared with `src/execute.ts` so runtime dispatch and schema metadata stay aligned.
 */
export declare const TOOL_FILTER_KEYS: readonly ['iata', 'icao', 'faa_code', 'time', 'utc', 'country_code', 'continent', 'airport', 'city', 'city_code', 'latitude', 'longitude', 'elevation_ft', 'type', 'scheduled_service', 'wikipedia', 'website', 'runway_length', 'flightradar24_url', 'radarbox_url', 'flightaware_url', 'has_scheduled_service', 'min_runway_ft'];
/**
 * Tool definitions with `additionalProperties: false`, so frameworks can reject
 * arguments that are not part of the schema.
 */
export declare const airportTools: ToolDefinition[];
/** Dispatch metadata derived from the same source as `airportTools`. */
export declare const toolDispatchSpecs: ReadonlyArray<ToolDispatchSpec>;
