/**
 * Runtime check of tool arguments against the JSON Schemas in `./tools`, so
 * `executeTool` can be handed LLM-generated calls directly. Covers the keywords the
 * schemas use: type, required, additionalProperties: false, enum, minimum, maximum,
 * minLength, maxLength, pattern, items, minItems, maxItems.
 */
import type { ToolDefinition } from './tools.mjs';
/** Returns the problems with `args` for `tool` (empty when valid). */
export declare function validateToolArgs(tool: ToolDefinition, args: unknown): string[];
