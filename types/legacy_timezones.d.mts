/**
 * Retired IANA zone names and their current names. Runtimes built with small ICU data
 * or without the tz "backward" file may reject the old names, so resolve them first.
 */
export declare const LEGACY_TIMEZONES: Record<string, string>;
