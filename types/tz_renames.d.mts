/**
 * Retired spellings of a time zone's name and the location's current name, from the
 * "Alternate names for the same location" section of the IANA tz database's
 * 'backward' file (tzdb 2026f), e.g. Europe/Kiev -> Europe/Kyiv.
 *
 * Only true renames belong here. Zones IANA merged into another (America/Yellowknife
 * into America/Edmonton) keep their own name: the airport is still in that place, and
 * Intl resolves the name itself. Same table as TZ_RENAMES in airport-data-python.
 * @private
 */
export declare const TZ_RENAMES: Readonly<Record<string, string>>;
/**
 * One key per location: the current name for a retired spelling, else the name itself.
 * @private
 */
export declare function currentTimeZoneName(name: string): string;
