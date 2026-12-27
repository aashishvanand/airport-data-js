/**
 * Runtime check of tool arguments against the JSON Schemas in `./tools`, so
 * `executeTool` can be handed LLM-generated calls directly. Covers the keywords the
 * schemas use: type, required, enum, minimum, maximum, minLength, maxLength, pattern,
 * items, minItems, maxItems. Undeclared arguments are accepted for compatibility, although
 * the schemas set additionalProperties: false.
 */
import type { ToolDefinition, ToolProperty } from './tools';

/** Longest string accepted for any argument, whatever its schema says. */
const MAX_STRING_LENGTH = 1000;

const patternCache = new Map<string, RegExp>();
function compiled(pattern: string): RegExp {
    let re = patternCache.get(pattern);
    if (!re) {
        re = new RegExp(pattern);
        patternCache.set(pattern, re);
    }
    return re;
}

/**
 * The value as the API will use it: codes are trimmed (their patterns already allow
 * either case), continents trimmed and upper-cased, airport types trimmed and
 * lower-cased. Used for the pattern and enum checks, and by `canonicalToolArgs` so
 * dispatch receives exactly the value that was checked.
 */
function normalized(name: string, value: string): string {
    if (name === 'continent' || name === 'continentCode') return value.trim().toUpperCase();
    if (name === 'type' || name === 'types') return value.trim().toLowerCase();
    return value.trim();
}

function describe(value: unknown): string {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    return typeof value;
}

function checkScalar(name: string, path: string, value: unknown, schema: Pick<ToolProperty, 'type' | 'enum' | 'pattern' | 'minimum' | 'maximum' | 'minLength' | 'maxLength'>): string | null {
    switch (schema.type) {
        case 'string':
            if (typeof value !== 'string') return `${path} must be a string, got ${describe(value)}`;
            if (value.length > MAX_STRING_LENGTH) return `${path} is longer than ${MAX_STRING_LENGTH} characters`;
            if (schema.minLength !== undefined && value.length < schema.minLength) return `${path} must have at least ${schema.minLength} characters`;
            if (schema.maxLength !== undefined && value.length > schema.maxLength) return `${path} must have at most ${schema.maxLength} characters`;
            if (schema.pattern !== undefined && !compiled(schema.pattern).test(normalized(name, value))) return `${path} does not match ${schema.pattern}`;
            if (schema.enum && !schema.enum.includes(normalized(name, value))) return `${path} must be one of ${schema.enum.join(', ')}`;
            break;
        case 'number':
        case 'integer':
            if (typeof value !== 'number' || !Number.isFinite(value)) return `${path} must be a finite number, got ${describe(value)}`;
            if (schema.type === 'integer' && !Number.isInteger(value)) return `${path} must be an integer`;
            if (schema.minimum !== undefined && value < schema.minimum) return `${path} must be >= ${schema.minimum}`;
            if (schema.maximum !== undefined && value > schema.maximum) return `${path} must be <= ${schema.maximum}`;
            break;
        case 'boolean':
            if (typeof value !== 'boolean') return `${path} must be a boolean, got ${describe(value)}`;
            break;
        default:
            return `${path} has unsupported schema type ${schema.type}`;
    }
    if (schema.type !== 'string' && schema.enum && !schema.enum.includes(value as string)) return `${path} must be one of ${schema.enum.join(', ')}`;
    return null;
}

function checkProperty(name: string, value: unknown, schema: ToolProperty): string | null {
    if (schema.type !== 'array') return checkScalar(name, name, value, schema);
    if (!Array.isArray(value)) return `${name} must be an array, got ${describe(value)}`;
    if (schema.minItems !== undefined && value.length < schema.minItems) return `${name} must have at least ${schema.minItems} item(s)`;
    if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${name} must have at most ${schema.maxItems} item(s)`;
    if (schema.items) {
        for (let i = 0; i < value.length; i++) {
            const problem = checkScalar(name, `${name}[${i}]`, value[i], schema.items);
            if (problem) return problem;
        }
    }
    return null;
}

/** Returns the problems with `args` for `tool` (empty when valid). Undeclared arguments are not a problem. */
export function validateToolArgs(tool: ToolDefinition, args: unknown): string[] {
    if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return [`arguments must be an object, got ${describe(args)}`];
    }
    const { properties, required } = tool.parameters;
    const problems: string[] = [];
    const record = args as Record<string, unknown>;
    for (const key of required) {
        if (record[key] === undefined) problems.push(`${key} is required`);
    }
    // Every declared argument, read the way dispatch reads it (inherited values
    // included). Undeclared arguments are passed through unchecked, as in 4.x:
    // rejecting them would break callers that relied on extra filters (e.g. `city`).
    for (const key of Object.keys(properties)) {
        const value = record[key];
        if (value === undefined) continue;
        const problem = checkProperty(key, value, properties[key]);
        if (problem) problems.push(problem);
    }
    return problems;
}

/** Whether the check compares this schema's values in normalized form. */
function isNormalized(schema: Pick<ToolProperty, 'type' | 'enum' | 'pattern'>): boolean {
    return schema.type === 'string' && (schema.enum !== undefined || schema.pattern !== undefined);
}

/** Sets an own property, also for a key like `__proto__` that assignment would treat as the prototype. */
export function setOwn(target: Record<string, unknown>, key: string, value: unknown): void {
    Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

/**
 * A copy of `args` (already validated) in which every declared value that was checked
 * in normalized form (enum and pattern strings, and arrays of them) is replaced by
 * that normalized form, so `core` gets the value the check accepted (e.g. `' runway '`
 * becomes `'runway'`). Other values, undeclared arguments included, are kept as given.
 */
export function canonicalToolArgs(tool: ToolDefinition, args: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = Object.create(Object.getPrototypeOf(args));
    // Non-enumerable arguments too: the check has accepted them.
    for (const key of Object.getOwnPropertyNames(args)) setOwn(out, key, args[key]);
    const { properties } = tool.parameters;
    for (const key of Object.keys(properties)) {
        const value = args[key];
        const schema = properties[key];
        if (typeof value === 'string' && isNormalized(schema)) {
            setOwn(out, key, normalized(key, value));
        } else if (Array.isArray(value) && schema.items && isNormalized(schema.items)) {
            setOwn(out, key, value.map(item => (typeof item === 'string' ? normalized(key, item) : item)));
        }
    }
    return out;
}
