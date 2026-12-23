/**
 * Dispatches the JSON Schema tool definitions from `airport-data-js/tools` to the
 * library functions using the single-source dispatch metadata exported alongside
 * `airportTools`, so schemas and argument mapping cannot drift.
 *
 * Lives in the main entry point (which has the dataset registered) rather than in
 * `airport-data-js/tools`, so the tools bundle stays small.
 */

import * as api from './core';
import {
    airportTools,
    TOOL_FILTER_KEYS,
    toolDispatchSpecs,
    type ToolArgMapping,
    type ToolDefinition,
} from './tools';
import { canonicalToolArgs, validateToolArgs } from './validate-args';

type Args = Record<string, unknown>;
type CoreFn = (...params: unknown[]) => unknown;

function pickFilters(args: Args): Record<string, unknown> {
    const filters: Record<string, unknown> = {};
    for (const key of TOOL_FILTER_KEYS) {
        if (args[key] !== undefined) filters[key] = args[key];
    }
    return filters;
}

function buildCallArgs(mapping: readonly ToolArgMapping[], args: Args): unknown[] {
    return mapping.map(spec => {
        switch (spec.kind) {
            case 'arg':
                return args[spec.key] !== undefined ? args[spec.key] : spec.default;
            case 'filters':
                return pickFilters(args);
            case 'object': {
                const obj: Record<string, unknown> = {};
                for (const key of spec.keys) {
                    if (args[key] !== undefined) obj[key] = args[key];
                }
                return obj;
            }
            case 'restObject': {
                const excluded = new Set(spec.exclude);
                const obj: Record<string, unknown> = {};
                // for...in: inherited values count, as they do in validateToolArgs.
                for (const key in args) {
                    if (!excluded.has(key) && args[key] !== undefined) obj[key] = args[key];
                }
                return obj;
            }
        }
    });
}

const TOOL_SCHEMAS = new Map<string, ToolDefinition>(airportTools.map(tool => [tool.name, tool]));
const TOOL_DISPATCH = new Map<string, readonly ToolArgMapping[]>(toolDispatchSpecs.map(spec => [spec.name, spec.args]));
const CORE_API = api as unknown as Record<string, CoreFn>;
const AVAILABLE_TOOLS = toolDispatchSpecs.map(spec => spec.name);

/**
 * Executes a tool by name with arguments shaped like its JSON Schema
 * (see `airport-data-js/tools`). Arguments are mapped back to the library
 * function signatures from the single-source metadata in `tools.ts`.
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
 * const airports = await executeTool('search', { query: 'New York', limit: 3 });
 * const airport = await executeTool('getAirportByIata', { iataCode: 'LHR' });
 * ```
 */
export async function executeTool(name: string, args: Args = {}): Promise<unknown> {
    // Own properties only: "constructor", "toString" or "__proto__" must not resolve to
    // something inherited from Object.prototype.
    const schema = typeof name === 'string' ? TOOL_SCHEMAS.get(name) : undefined;
    const mapping = typeof name === 'string' ? TOOL_DISPATCH.get(name) : undefined;
    const fn = typeof name === 'string' && Object.prototype.hasOwnProperty.call(CORE_API, name)
        ? CORE_API[name]
        : undefined;
    if (!schema || !mapping || typeof fn !== 'function') {
        const shown = typeof name === 'string' ? name.slice(0, 64) : String(typeof name);
        throw new Error(`Unknown tool: ${shown}. Available tools: ${AVAILABLE_TOOLS.join(', ')}`);
    }
    const given = args ?? {};
    const problems = validateToolArgs(schema, given);
    if (problems.length > 0) {
        throw new Error(`Invalid arguments for ${name}: ${problems.join('; ')}`);
    }
    // Hand core the values exactly as they were checked (trimmed, case-normalized),
    // so a value that passes the check cannot fail or match nothing downstream.
    return fn(...buildCallArgs(mapping, canonicalToolArgs(schema, given)));
}
