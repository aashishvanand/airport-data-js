/**
 * Runtime check of tool arguments against the JSON Schemas in `./tools`, so
 * `executeTool` can be handed LLM-generated calls directly. Covers the keywords the
 * schemas use: type, required, additionalProperties: false, enum, minimum, maximum,
 * minLength, maxLength, pattern, items, minItems, maxItems.
 */
import type { ToolDefinition } from './tools.mjs';
/** Returns the problems with `args` for `tool` (empty when valid). */
export declare function validateToolArgs(tool: ToolDefinition, args: unknown): string[];
/**
 * A copy of `args` (already validated) in which every declared value that was checked
 * in normalized form (enum and pattern strings, and arrays of them) is replaced by
 * that normalized form, so `core` gets the value the check accepted (e.g. `' runway '`
 * becomes `'runway'`). Other values, undeclared arguments included, are kept as given.
 */
export declare function canonicalToolArgs(tool: ToolDefinition, args: Record<string, unknown>): Record<string, unknown>;
