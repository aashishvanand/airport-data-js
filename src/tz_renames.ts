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
export const TZ_RENAMES: Readonly<Record<string, string>> = {
    'Africa/Asmera': 'Africa/Asmara',
    'America/Godthab': 'America/Nuuk',
    'Asia/Ashkhabad': 'Asia/Ashgabat',
    'Asia/Calcutta': 'Asia/Kolkata',
    'Asia/Chungking': 'Asia/Chongqing',
    'Asia/Dacca': 'Asia/Dhaka',
    'Asia/Istanbul': 'Europe/Istanbul',
    'Asia/Katmandu': 'Asia/Kathmandu',
    'Asia/Macao': 'Asia/Macau',
    'Asia/Rangoon': 'Asia/Yangon',
    'Asia/Saigon': 'Asia/Ho_Chi_Minh',
    'Asia/Thimbu': 'Asia/Thimphu',
    'Asia/Ujung_Pandang': 'Asia/Makassar',
    'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
    'Atlantic/Faeroe': 'Atlantic/Faroe',
    'Europe/Kiev': 'Europe/Kyiv',
    'Europe/Nicosia': 'Asia/Nicosia',
    'Pacific/Ponape': 'Pacific/Pohnpei',
    'Pacific/Truk': 'Pacific/Chuuk',
};

/**
 * One key per location: the current name for a retired spelling, else the name itself.
 * @private
 */
export function currentTimeZoneName(name: string): string {
    return Object.prototype.hasOwnProperty.call(TZ_RENAMES, name) ? TZ_RENAMES[name] : name;
}
