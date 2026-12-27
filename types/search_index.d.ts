/**
 * Candidate lookup for ranked search. Each function returns every row that can match, and
 * possibly a few that cannot: `core.ts` still scores each one with the full ranking rules,
 * so the index decides how much work is done but never what is returned.
 * @internal
 */
/** The searchable text of one row, normalized to lowercase words separated by one space. */
export interface SearchText {
    name: string;
    nameTokens: string[];
    city: string;
}
export declare class SearchIndex {
    private readonly rows;
    /** " name \t city", where the leading spaces make " word" match only the start of a word. */
    private readonly words;
    /** "\tIATA\tICAO", where the tabs make "\tCODE" match only the start of a code. */
    private readonly codes;
    private cities;
    private nameWords;
    constructor(rows: readonly SearchText[], codes: Array<{
        iata: string;
        icao: string;
    }>);
    /**
     * Rows where a code starts with `code`, the name or city contains `query`, or every
     * query word starts a word of the name.
     */
    exactCandidates(query: string, words: readonly string[], code: string): Set<number>;
    /**
     * Rows whose city or a word of whose name may be within `maxEdits` of the query. For
     * several words, rows with a word near the longest one, since every word has to match.
     */
    typoCandidates(query: string, words: readonly string[], maxEdits: number): Set<number>;
    private nameWordRows;
}
