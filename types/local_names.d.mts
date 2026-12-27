/**
 * City and airport names in non-Latin scripts, for search.
 * Airport names come from OurAirports (scripts/build_local_names.ts); the city names of
 * major destinations are listed here by IATA city code, or airport code where the dataset
 * has no city code.
 * @internal
 */
/** Whether the text has letters of a non-Latin script. */
export declare function hasLocalScript(text: string): boolean;
/**
 * Lowercases, and drops accents, Arabic and Hebrew vowel points, and punctuation. Marks
 * that spell a sound of their own, as in Hindi, Thai and Japanese, are kept.
 */
export declare function normalizeLocal(text: string): string;
/**
 * Number of characters in normalized text, counting a letter with its accents and vowel marks
 * as one. Tibetan subjoined consonants (U+0F8D to U+0FBC) are marks too, but count as letters.
 */
export declare function localLength(normalized: string): number;
/** Normalized local city names with the codes from CITY_NAMES. */
export declare function localCityCodes(): Map<string, string[]>;
/** Normalized local airport names by IATA code, or ICAO code for airports without one. */
export declare function localAirportNames(): Map<string, string[]>;
