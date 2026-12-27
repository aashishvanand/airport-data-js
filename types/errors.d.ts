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
export declare class AirportNotFoundError extends Error {
    readonly name = "AirportNotFoundError";
    readonly code = "AIRPORT_NOT_FOUND";
    /** The codes that did not match, as they were looked up. */
    readonly codes: string[];
    constructor(message: string, codes?: string[]);
}
/** An argument has the wrong type or format, or is out of range. */
export declare class ValidationError extends Error {
    readonly name = "ValidationError";
    readonly code = "INVALID_ARGUMENT";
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
export declare function setFutureFlags(next: FutureFlags): void;
/**
 * Result for an unknown airport in functions that return null in v4 and throw in v5.
 * @internal
 */
export declare function unknownAirport(functionName: string, codes: string[]): null;
/**
 * Result for a list without matches in functions that throw in v4 and return `[]` in v5.
 * @internal
 */
export declare function noMatches(functionName: string, error: AirportNotFoundError): never[];
