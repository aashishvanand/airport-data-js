/**
 * Errors thrown by the library, and the opt-in for not-found behaviour that changes in v5.
 */

/** Values of `error.code`. They stay the same when messages are reworded. */
export type AirportDataErrorCode = 'AIRPORT_NOT_FOUND' | 'INVALID_ARGUMENT';

/**
 * No airport matches the code, country or continent that was asked for.
 *
 * The CommonJS, ES module and lite builds each have their own copy of this class, so
 * check `error.code` rather than `instanceof` when an app loads more than one of them.
 *
 * @example
 * ```typescript
 * try {
 *     await getAirportByIata('XYZ');
 * } catch (error) {
 *     if ((error as AirportNotFoundError).code === 'AIRPORT_NOT_FOUND') showEmptyState();
 *     else throw error;
 * }
 * ```
 */
export class AirportNotFoundError extends Error {
    override readonly name = 'AirportNotFoundError';
    readonly code = 'AIRPORT_NOT_FOUND' satisfies AirportDataErrorCode;
    /** The codes that did not match, as they were looked up. */
    readonly codes: string[];

    constructor(message: string, codes: string[] = []) {
        super(message);
        this.codes = codes;
    }
}

/** An argument has the wrong type or format, or is out of range. */
export class ValidationError extends Error {
    override readonly name = 'ValidationError';
    readonly code = 'INVALID_ARGUMENT' satisfies AirportDataErrorCode;
}

/** Behaviour of the next major version that can be switched on early. */
export interface FutureFlags {
    /**
     * One not-found rule for every function: asking for a specific airport that does not
     * exist throws {@link AirportNotFoundError}, and a list with no matches is `[]`.
     *
     * - `true`: use the v5 behaviour now.
     * - `false`: keep the v4 behaviour without deprecation warnings.
     * - not set: keep the v4 behaviour and warn once per affected function.
     */
    v5_notFound?: boolean;
}

let flags: FutureFlags = {};
const warned = new Set<string>();

/**
 * Switches on behaviour of the next major version, so code can be migrated before upgrading.
 * Applies to the entry point it is imported from. Flags that are left out keep their value.
 *
 * @throws If `next` is not an object of known flags with boolean values.
 *
 * @example
 * ```typescript
 * setFutureFlags({ v5_notFound: true });
 * await calculateDistance('LHR', 'XYZ'); // throws AirportNotFoundError instead of returning null
 * ```
 */
export function setFutureFlags(next: FutureFlags): void {
    if (next === null || typeof next !== 'object' || Array.isArray(next)) {
        throw new ValidationError('Invalid future flags. Provide an object, e.g. { v5_notFound: true }.');
    }
    for (const [flag, value] of Object.entries(next)) {
        if (flag !== 'v5_notFound') throw new ValidationError(`Unknown future flag: '${flag}'. Available flags: v5_notFound`);
        if (value !== undefined && typeof value !== 'boolean') {
            throw new ValidationError(`Invalid value for future flag '${flag}'. Expected a boolean.`);
        }
    }
    flags = { ...flags, ...next };
}

/** Warns once per function, through Node's deprecation warnings where they exist. */
function warnDeprecated(functionName: string, change: string): void {
    if (flags.v5_notFound !== undefined || warned.has(functionName)) return;
    warned.add(functionName);
    const message = `airport-data-js: ${functionName}() ${change} in v5. `
        + 'Call setFutureFlags({ v5_notFound: true }) to switch now, or false to hide this warning.';
    // Not `process` directly: bundlers may replace it with a polyfill.
    const { process: node } = globalThis as { process?: { emitWarning?: (message: string, options: object) => void } };
    if (typeof node?.emitWarning === 'function') {
        node.emitWarning(message, { type: 'DeprecationWarning', code: 'AIRPORT_DATA_V5_NOT_FOUND' });
    } else if (typeof console !== 'undefined') {
        console.warn(message);
    }
}

/**
 * Result for an unknown airport in functions that return null in v4 and throw in v5.
 * @internal
 */
export function unknownAirport(functionName: string, codes: string[]): null {
    if (flags.v5_notFound) throw new AirportNotFoundError(`Airport not found for code: ${codes.join(', ')}`, codes);
    warnDeprecated(functionName, 'returns null for an unknown airport, but will throw AirportNotFoundError');
    return null;
}

/**
 * Result for a list without matches in functions that throw in v4 and return `[]` in v5.
 * @internal
 */
export function noMatches(functionName: string, error: AirportNotFoundError): never[] {
    if (flags.v5_notFound) return [];
    warnDeprecated(functionName, 'throws when nothing matches, but will return []');
    throw error;
}
