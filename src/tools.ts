/**
 * @module airport-data/tools
 *
 * Pre-built JSON Schema tool definitions for all airport-data functions.
 * Use these with LLM tool-calling frameworks like OpenAI function calling,
 * Anthropic tool use, Vercel AI SDK, or LangChain.
 *
 * @example
 * ```typescript
 * import { airportTools } from 'airport-data-js/tools';
 *
 * // OpenAI function calling
 * const response = await openai.chat.completions.create({
 *     model: 'gpt-5',
 *     messages: [...],
 *     tools: airportTools.map(t => ({ type: 'function', function: t })),
 * });
 *
 * // Anthropic tool use
 * const response = await anthropic.messages.create({
 *     model: 'claude-sonnet-4-5',
 *     messages: [...],
 *     tools: airportTools.map(t => ({
 *         name: t.name,
 *         description: t.description,
 *         input_schema: t.parameters,
 *     })),
 * });
 * ```
 */

export interface ToolProperty {
    type: string;
    description: string;
    enum?: string[];
    items?: { type: string; pattern?: string; enum?: string[] };
    default?: unknown;
    minimum?: number;
    maximum?: number;
    pattern?: string;
    minLength?: number;
    maxLength?: number;
    minItems?: number;
    maxItems?: number;
}

export interface ToolDefinition {
    name: string;
    description: string;
    parameters: {
        type: 'object';
        properties: Record<string, ToolProperty>;
        required: string[];
        additionalProperties?: false;
    };
}

export type ToolArgMapping =
    | { kind: 'arg'; key: string; default?: unknown }
    | { kind: 'filters' }
    | { kind: 'object'; keys: string[] }
    | { kind: 'restObject'; exclude: string[] };

export interface ToolDispatchSpec {
    name: string;
    args: readonly ToolArgMapping[];
}

interface ToolSpec extends ToolDefinition {
    dispatch: readonly ToolArgMapping[];
}

const AIRPORT_TYPES = ['large_airport', 'medium_airport', 'small_airport', 'heliport', 'seaplane_base', 'closed'];

/**
 * Full set of filter keys accepted by findAirports, findNearestAirport and getAirportCount.
 * Shared with `src/execute.ts` so runtime dispatch and schema metadata stay aligned.
 */
export const TOOL_FILTER_KEYS = [
    'iata', 'icao', 'faa_code', 'time', 'utc', 'country_code', 'continent', 'airport',
    'city', 'city_code', 'latitude', 'longitude', 'elevation_ft', 'type', 'scheduled_service',
    'wikipedia', 'website', 'runway_length', 'flightradar24_url', 'radarbox_url',
    'flightaware_url', 'has_scheduled_service', 'min_runway_ft',
] as const;

/** Filters shared by findAirports, findNearestAirport and getAirportCount. */
const FILTER_PROPERTIES: Record<string, ToolProperty> = {
    country_code: {
        type: 'string',
        description: '2-letter ISO country code filter',
        pattern: '^[A-Za-z]{2}$'
    },
    continent: {
        type: 'string',
        description: '2-letter continent code filter',
        enum: ['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA']
    },
    type: {
        type: 'string',
        description: 'Airport type filter',
        enum: AIRPORT_TYPES
    },
    has_scheduled_service: {
        type: 'boolean',
        description: 'Filter by scheduled commercial service availability'
    },
    min_runway_ft: {
        type: 'number',
        description: 'Minimum runway length in feet',
        minimum: 0
    },
    time: {
        type: 'string',
        description: 'IANA timezone filter (e.g., "Europe/London")',
        maxLength: 64
    },
    city_code: {
        type: 'string',
        description: '3-letter IATA city/metro code filter (e.g., "NYC")',
        pattern: '^[A-Za-z]{3}$'
    }
};

const TOOL_SPECS: ToolSpec[] = [
    {
        name: 'getAirportByIata',
        dispatch: [{ kind: 'arg', key: 'iataCode' }],
        description: 'Look up an airport by its 3-letter IATA code (e.g., "LHR" for London Heathrow, "JFK" for New York JFK, "SIN" for Singapore Changi). Returns full airport details including location, timezone, and links.',
        parameters: {
            type: 'object',
            properties: {
                iataCode: {
                    type: 'string',
                    description: '3-letter uppercase IATA airport code (e.g., "LHR", "JFK", "SIN")',
                    pattern: '^[A-Za-z]{3}$'
                }
            },
            required: ['iataCode']
        }
    },
    {
        name: 'getAirportByIcao',
        dispatch: [{ kind: 'arg', key: 'icaoCode' }],
        description: 'Look up an airport by its 4-character ICAO code (e.g., "EGLL" for London Heathrow, "KJFK" for New York JFK). Returns full airport details.',
        parameters: {
            type: 'object',
            properties: {
                icaoCode: {
                    type: 'string',
                    description: '4-character uppercase ICAO airport code (e.g., "EGLL", "KJFK", "WSSS")',
                    pattern: '^[A-Za-z0-9]{4}$'
                }
            },
            required: ['icaoCode']
        }
    },
    {
        name: 'getAirportByFaaCode',
        dispatch: [{ kind: 'arg', key: 'faaCode' }],
        description: 'Look up a US airport by its 3-character FAA location identifier (e.g., "80F", "U07", "L08"). Returns full airport details.',
        parameters: {
            type: 'object',
            properties: {
                faaCode: {
                    type: 'string',
                    description: '3-character alphanumeric FAA location identifier (e.g., "80F", "U07")',
                    pattern: '^[A-Za-z0-9]{3}$'
                }
            },
            required: ['faaCode']
        }
    },
    {
        name: 'getAirportByAnyCode',
        dispatch: [{ kind: 'arg', key: 'code' }],
        description: 'Look up an airport by IATA, ICAO, or FAA code. Precedence: 4-character codes match ICAO; 3-character codes check IATA first (letters only), then FAA location identifier.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: '3-character IATA/FAA code or 4-character ICAO code (e.g., "LHR", "EGLL", "80F")',
                    pattern: '^[A-Za-z0-9]{3,4}$'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'getAirportByCountryCode',
        dispatch: [{ kind: 'arg', key: 'countryCode' }],
        description: 'Get all airports in a country by its ISO 3166-1 alpha-2 code (e.g., "US" for United States, "GB" for United Kingdom, "SG" for Singapore).',
        parameters: {
            type: 'object',
            properties: {
                countryCode: {
                    type: 'string',
                    description: '2-letter uppercase ISO country code (e.g., "US", "GB", "SG")'
                }
            },
            required: ['countryCode']
        }
    },
    {
        name: 'getAirportByContinent',
        dispatch: [{ kind: 'arg', key: 'continentCode' }],
        description: 'Get all airports on a continent. Valid codes: AF (Africa), AN (Antarctica), AS (Asia), EU (Europe), NA (North America), OC (Oceania), SA (South America).',
        parameters: {
            type: 'object',
            properties: {
                continentCode: {
                    type: 'string',
                    description: '2-letter continent code',
                    enum: ['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA']
                }
            },
            required: ['continentCode']
        }
    },
    {
        name: 'searchByName',
        dispatch: [{ kind: 'arg', key: 'query' }],
        description: 'Search for airports by name using case-insensitive partial matching. Use this when you have an airport name but not its code (e.g., "Heathrow", "Changi", "Charles de Gaulle").',
        parameters: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Airport name or partial name to search for (2-100 characters)'
                }
            },
            required: ['query']
        }
    },
    {
        name: 'findNearbyAirports',
        dispatch: [{ kind: 'arg', key: 'lat' }, { kind: 'arg', key: 'lon' }, { kind: 'arg', key: 'radiusKm', default: 100 }, { kind: 'arg', key: 'limit' }],
        description: 'Find all airports within a radius of a geographic point. Useful for finding airports near a city or location.',
        parameters: {
            type: 'object',
            properties: {
                lat: {
                    type: 'number',
                    description: 'Latitude in decimal degrees (-90 to 90)',
                    minimum: -90,
                    maximum: 90
                },
                lon: {
                    type: 'number',
                    description: 'Longitude in decimal degrees (-180 to 180)',
                    minimum: -180,
                    maximum: 180
                },
                radiusKm: {
                    type: 'number',
                    description: 'Search radius in kilometers (minimum 1)',
                    minimum: 1,
                    default: 100
                },
                limit: {
                    type: 'integer',
                    description: 'Optional maximum number of results, nearest first (default: all matching airports)',
                    minimum: 1,
                    maximum: 10000
                }
            },
            required: ['lat', 'lon']
        }
    },
    {
        name: 'getAirportsByType',
        dispatch: [{ kind: 'arg', key: 'type' }, { kind: 'arg', key: 'limit' }],
        description: 'Filter airports by classification type. Types: "large_airport", "medium_airport", "small_airport", "heliport", "seaplane_base", "closed". Pass "airport" to get all airport types.',
        parameters: {
            type: 'object',
            properties: {
                type: {
                    type: 'string',
                    description: 'Airport type classification',
                    enum: ['large_airport', 'medium_airport', 'small_airport', 'heliport', 'seaplane_base', 'closed', 'airport']
                },
                limit: {
                    type: 'integer',
                    description: 'Optional maximum number of results (default: all matching airports)',
                    minimum: 1,
                    maximum: 100000
                }
            },
            required: ['type']
        }
    },
    {
        name: 'getAutocompleteSuggestions',
        dispatch: [{ kind: 'arg', key: 'query' }],
        description: 'Get autocomplete suggestions for airports based on partial input. Matches IATA/ICAO codes, city names, metro codes, and airport names, with major airports first. Returns up to 10 results.',
        parameters: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Partial search query (2-100 characters)'
                }
            },
            required: ['query']
        }
    },
    {
        name: 'calculateDistance',
        dispatch: [{ kind: 'arg', key: 'code1' }, { kind: 'arg', key: 'code2' }],
        description: 'Calculate the great-circle (Haversine) distance in kilometers between two airports. Accepts either IATA or ICAO codes.',
        parameters: {
            type: 'object',
            properties: {
                code1: {
                    type: 'string',
                    description: 'IATA or ICAO code of the first airport'
                },
                code2: {
                    type: 'string',
                    description: 'IATA or ICAO code of the second airport'
                }
            },
            required: ['code1', 'code2']
        }
    },
    {
        name: 'distanceAndBearing',
        dispatch: [{ kind: 'arg', key: 'fromCode' }, { kind: 'arg', key: 'toCode' }],
        description: 'Calculate the great-circle distance between two airports in kilometers, with the true bearing (degrees clockwise from north) on departure and on arrival. Returns null if an airport is not found.',
        parameters: {
            type: 'object',
            properties: {
                fromCode: {
                    type: 'string',
                    description: 'IATA or ICAO code of the departure airport'
                },
                toCode: {
                    type: 'string',
                    description: 'IATA or ICAO code of the arrival airport'
                }
            },
            required: ['fromCode', 'toCode']
        }
    },
    {
        name: 'getAirportLinks',
        dispatch: [{ kind: 'arg', key: 'code' }],
        description: 'Get external links for an airport including Wikipedia, official website, FlightRadar24, RadarBox, and FlightAware URLs.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: 'IATA or ICAO code of the airport'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'getAirportsByTimezone',
        dispatch: [{ kind: 'arg', key: 'timezone' }],
        description: 'Get all airports in a specific IANA timezone (e.g., "Europe/London", "Asia/Singapore", "America/New_York").',
        parameters: {
            type: 'object',
            properties: {
                timezone: {
                    type: 'string',
                    description: 'IANA timezone identifier (e.g., "Europe/London")'
                }
            },
            required: ['timezone']
        }
    },
    {
        name: 'findAirports',
        dispatch: [{ kind: 'filters' }],
        description: 'Advanced multi-criteria airport search. Combine filters with AND logic. Supports country, continent, type, timezone, scheduled service, and minimum runway length filters.',
        parameters: {
            type: 'object',
            properties: { ...FILTER_PROPERTIES },
            required: [] as string[]
        }
    },
    {
        name: 'getAirportStatsByCountry',
        dispatch: [{ kind: 'arg', key: 'countryCode' }],
        description: 'Get aggregated airport statistics for a country: total count, breakdown by type, scheduled service count, average runway length, average elevation, and timezones.',
        parameters: {
            type: 'object',
            properties: {
                countryCode: {
                    type: 'string',
                    description: '2-letter uppercase ISO country code'
                }
            },
            required: ['countryCode']
        }
    },
    {
        name: 'getAirportStatsByContinent',
        dispatch: [{ kind: 'arg', key: 'continentCode' }],
        description: 'Get aggregated airport statistics for a continent: total count, breakdown by type and country, scheduled service count, average runway length, and average elevation.',
        parameters: {
            type: 'object',
            properties: {
                continentCode: {
                    type: 'string',
                    description: '2-letter continent code',
                    enum: ['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA']
                }
            },
            required: ['continentCode']
        }
    },
    {
        name: 'getLargestAirportsByContinent',
        dispatch: [{ kind: 'arg', key: 'continentCode' }, { kind: 'arg', key: 'limit' }, { kind: 'arg', key: 'sortBy' }],
        description: 'Get the top airports on a continent ranked by runway length or elevation.',
        parameters: {
            type: 'object',
            properties: {
                continentCode: {
                    type: 'string',
                    description: '2-letter continent code',
                    enum: ['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA']
                },
                limit: {
                    type: 'integer',
                    description: 'Number of results to return (1-1000)',
                    minimum: 1,
                    maximum: 1000,
                    default: 10
                },
                sortBy: {
                    type: 'string',
                    description: 'Ranking criteria',
                    enum: ['runway', 'elevation']
                }
            },
            required: ['continentCode']
        }
    },
    {
        name: 'getMultipleAirports',
        dispatch: [{ kind: 'arg', key: 'codes' }],
        description: 'Fetch multiple airports in a single call by their IATA or ICAO codes. Returns null for unresolved codes. Maximum 500 codes.',
        parameters: {
            type: 'object',
            properties: {
                codes: {
                    type: 'array',
                    description: 'Array of 2-500 IATA or ICAO codes',
                    items: { type: 'string', pattern: '^[A-Za-z0-9]{3,4}$' },
                    minItems: 1,
                    maxItems: 500
                }
            },
            required: ['codes']
        }
    },
    {
        name: 'calculateDistanceMatrix',
        dispatch: [{ kind: 'arg', key: 'codes' }],
        description: 'Calculate distances between all pairs of airports. Returns a symmetric distance matrix. Maximum 100 codes.',
        parameters: {
            type: 'object',
            properties: {
                codes: {
                    type: 'array',
                    description: 'Array of 2-100 IATA or ICAO codes',
                    items: { type: 'string', pattern: '^[A-Za-z0-9]{3,4}$' },
                    minItems: 2,
                    maxItems: 100
                }
            },
            required: ['codes']
        }
    },
    {
        name: 'findNearestAirport',
        dispatch: [{ kind: 'arg', key: 'lat' }, { kind: 'arg', key: 'lon' }, { kind: 'filters' }],
        description: 'Find the single closest airport to a geographic point, optionally filtered by type, country, or other criteria.',
        parameters: {
            type: 'object',
            properties: {
                lat: {
                    type: 'number',
                    description: 'Latitude in decimal degrees (-90 to 90)',
                    minimum: -90,
                    maximum: 90
                },
                lon: {
                    type: 'number',
                    description: 'Longitude in decimal degrees (-180 to 180)',
                    minimum: -180,
                    maximum: 180
                },
                ...FILTER_PROPERTIES
            },
            required: ['lat', 'lon']
        }
    },
    {
        name: 'validateIataCode',
        dispatch: [{ kind: 'arg', key: 'code' }],
        description: 'Check whether a 3-letter IATA code exists in the airport database. Returns true/false.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: '3-letter IATA code to validate',
                    pattern: '^[A-Za-z]{3}$'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'validateIcaoCode',
        dispatch: [{ kind: 'arg', key: 'code' }],
        description: 'Check whether a 4-character ICAO code exists in the airport database. Returns true/false.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: '4-character ICAO code to validate',
                    pattern: '^[A-Za-z0-9]{4}$'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'getAirportCount',
        dispatch: [{ kind: 'filters' }],
        description: 'Get the count of airports matching optional filters. Call with no filters for the total number of airports in the database.',
        parameters: {
            type: 'object',
            properties: { ...FILTER_PROPERTIES },
            required: [] as string[]
        }
    },
    {
        name: 'isAirportOperational',
        dispatch: [{ kind: 'arg', key: 'code' }],
        description: 'Check whether an airport has scheduled commercial service (is operational). Accepts IATA or ICAO code.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: 'IATA or ICAO code of the airport'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'search',
        dispatch: [{ kind: 'arg', key: 'query' }, { kind: 'object', keys: ['limit', 'scheduledOnly', 'types', 'country_code', 'fuzzy'] }],
        description: 'Ranked airport search across codes, cities, and names. Best general-purpose lookup when the user gives a city ("New York", "London"), a metro code ("NYC", "LON"), an airport name ("Heathrow"), or a code. Accent-insensitive and typo-tolerant; major airports with scheduled service rank first. Optional limit, scheduledOnly, types, country_code and fuzzy. City and airport names in other scripts also work (e.g., "東京", "Москва").',
        parameters: {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Search text, 2-100 characters (e.g., "new york", "LON", "heathrow", "Zürich")',
                    minLength: 2,
                    maxLength: 100
                },
                limit: {
                    type: 'integer',
                    description: 'Maximum number of results (1-100, default 10)',
                    minimum: 1,
                    maximum: 100
                },
                scheduledOnly: {
                    type: 'boolean',
                    description: 'Only return airports with scheduled commercial service'
                },
                country_code: {
                    type: 'string',
                    description: 'Optional 2-letter ISO country code filter (e.g., "US")',
                    pattern: '^[A-Za-z]{2}$'
                },
                types: {
                    type: 'array',
                    description: 'Optional airport types to restrict to (e.g., ["large_airport", "medium_airport"])',
                    items: { type: 'string', enum: AIRPORT_TYPES },
                    minItems: 1,
                    maxItems: 6
                },
                fuzzy: {
                    type: 'boolean',
                    description: 'Allow typo-tolerant matching (default true)'
                }
            },
            required: ['query']
        }
    },
    {
        name: 'getAirportsByCity',
        dispatch: [{ kind: 'arg', key: 'city' }],
        description: 'Find airports serving a city by name (case- and accent-insensitive), major airports first. Some airports list their own municipality (e.g., EWR is "Newark"); use getAirportsByCityCode for whole metro areas.',
        parameters: {
            type: 'object',
            properties: {
                city: {
                    type: 'string',
                    description: 'City name (e.g., "London", "São Paulo", "Tokyo")',
                    minLength: 1,
                    maxLength: 100
                }
            },
            required: ['city']
        }
    },
    {
        name: 'getAirportsByCityCode',
        dispatch: [{ kind: 'arg', key: 'cityCode' }],
        description: 'Find all airports in an IATA city/metropolitan area code (e.g., "NYC" for JFK, LGA, EWR; "LON" for LHR, LGW, STN, LTN, LCY; "TYO" for HND, NRT).',
        parameters: {
            type: 'object',
            properties: {
                cityCode: {
                    type: 'string',
                    description: '3-letter uppercase IATA city code (e.g., "NYC", "LON", "PAR")'
                }
            },
            required: ['cityCode']
        }
    },
    {
        name: 'getUtcOffset',
        dispatch: [{ kind: 'arg', key: 'code' }, { kind: 'arg', key: 'date' }],
        description: 'Get the real UTC offset in hours at an airport for a given moment, accounting for daylight saving time (e.g., JFK is -4 in July and -5 in December). Prefer this over the static utc field.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: 'IATA or ICAO code of the airport'
                },
                date: {
                    type: 'string',
                    description: 'Optional ISO 8601 date-time (default: now)'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'getLocalTime',
        dispatch: [{ kind: 'arg', key: 'code' }, { kind: 'arg', key: 'date' }],
        description: 'Get the current (or a given) local date and time at an airport, with UTC offset and whether daylight saving time is in effect.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: 'IATA or ICAO code of the airport'
                },
                date: {
                    type: 'string',
                    description: 'Optional ISO 8601 date-time to convert (default: now)'
                }
            },
            required: ['code']
        }
    },
    {
        name: 'convertAirportTime',
        dispatch: [{ kind: 'arg', key: 'fromCode' }, { kind: 'arg', key: 'toCode' }, { kind: 'arg', key: 'date' }],
        description: 'Show one moment in the local time of two airports (e.g., a 09:00 departure from JFK is 14:00 at LHR), with UTC offsets, daylight saving status and the difference in hours.',
        parameters: {
            type: 'object',
            properties: {
                fromCode: {
                    type: 'string',
                    description: 'IATA or ICAO code of the first airport'
                },
                toCode: {
                    type: 'string',
                    description: 'IATA or ICAO code of the second airport'
                },
                date: {
                    type: 'string',
                    description: 'Optional ISO 8601 date-time with "Z" or a UTC offset, e.g. "2026-07-01T09:00:00-04:00" (default: now). It is a moment in time, not a wall-clock time at the first airport.'
                }
            },
            required: ['fromCode', 'toCode']
        }
    },
    {
        name: 'formatAirportTime',
        dispatch: [{ kind: 'arg', key: 'code' }, { kind: 'restObject', exclude: ['code'] }],
        description: 'Format a moment as a human-readable string in the airport\'s local time zone and a given locale. Pass date/locale/dateStyle/timeStyle as the second (options) argument.',
        parameters: {
            type: 'object',
            properties: {
                code: {
                    type: 'string',
                    description: 'IATA or ICAO code of the airport'
                },
                date: {
                    type: 'string',
                    description: 'Optional ISO 8601 date-time to format (default: now)'
                },
                locale: {
                    type: 'string',
                    description: 'Optional BCP 47 locale (default: "en-US")'
                },
                dateStyle: {
                    type: 'string',
                    description: 'Optional date style',
                    enum: ['full', 'long', 'medium', 'short']
                },
                timeStyle: {
                    type: 'string',
                    description: 'Optional time style',
                    enum: ['full', 'long', 'medium', 'short']
                }
            },
            required: ['code']
        }
    }
];

/**
 * Tool definitions with `additionalProperties: false`, so frameworks can reject
 * arguments that are not part of the schema.
 */
export const airportTools: ToolDefinition[] = TOOL_SPECS.map(({ dispatch: _dispatch, ...tool }) => ({
    ...tool,
    parameters: { ...tool.parameters, additionalProperties: false },
}));

/** Dispatch metadata derived from the same source as `airportTools`. */
export const toolDispatchSpecs: ReadonlyArray<ToolDispatchSpec> = TOOL_SPECS.map(({ name, dispatch }) => ({
    name,
    args: dispatch,
}));
