/**
 * Runtime check of tool arguments against the JSON Schemas in `./tools`, so
 * `executeTool` can be handed LLM-generated calls directly. Covers the keywords the
 * schemas use: type, required, enum, minimum, maximum, minLength, maxLength, pattern,
 * items, minItems, maxItems. Undeclared arguments are accepted for compatibility, although
 * the schemas set additionalProperties: false.
 */
import type { ToolDefinition } from './tools.mjs';
/** Returns the problems with `args` for `tool` (empty when valid). Undeclared arguments are not a problem. */
export declare function validateToolArgs(tool: ToolDefinition, args: unknown): string[];
/** Sets an own property, also for a key like `__proto__` that assignment would treat as the prototype. */
export declare function setOwn(target: Record<string, unknown>, key: string, value: unknown): void;
/**
 * A copy of `args` (already validated) in which every declared value that was checked
 * in normalized form (enum and pattern strings, and arrays of them) is replaced by
 * that normalized form, so `core` gets the value the check accepted (e.g. `' runway '`
 * becomes `'runway'`). Other values, undeclared arguments included, are kept as given.
 */
export declare function canonicalToolArgs(tool: ToolDefinition, args: Record<string, unknown>): Record<string, unknown>;
