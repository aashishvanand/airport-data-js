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

/** Distinct strings with the rows they occur in, grouped by length for typo matching. */
interface Vocabulary {
    byLength: Map<number, VocabularyEntry[]>;
}

interface VocabularyEntry {
    text: string;
    letters: number;
    rows: number[];
}

/** Bit set of the characters in a word: a-z in bits 0-25, everything else shares the rest. */
function letterSet(text: string): number {
    let bits = 0;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        bits |= 1 << (c >= 97 && c <= 122 ? c - 97 : 26 + (c % 6));
    }
    return bits;
}

function bitCount(n: number): number {
    n -= (n >>> 1) & 0x55555555;
    n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
    return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

function buildVocabulary(texts: Iterable<[text: string, row: number]>): Vocabulary {
    const entries = new Map<string, VocabularyEntry>();
    const byLength = new Map<number, VocabularyEntry[]>();
    for (const [text, row] of texts) {
        if (!text) continue;
        const known = entries.get(text);
        if (known) {
            if (known.rows[known.rows.length - 1] !== row) known.rows.push(row);
            continue;
        }
        const entry = { text, letters: letterSet(text), rows: [row] };
        entries.set(text, entry);
        const sameLength = byLength.get(text.length);
        if (sameLength) sameLength.push(entry);
        else byLength.set(text.length, [entry]);
    }
    return { byLength };
}

/**
 * All rows' text joined into one string, so the engine's substring search finds matches
 * in every row at once. Offsets map a position in it back to a row.
 */
class JoinedText {
    private readonly text: string;
    private readonly starts: Uint32Array;

    constructor(rows: string[]) {
        this.starts = new Uint32Array(rows.length);
        let offset = 0;
        for (let i = 0; i < rows.length; i++) {
            this.starts[i] = offset;
            offset += rows[i].length + 1;
        }
        this.text = rows.join('\n') + '\n';
    }

    /** Adds the rows that contain `needle` (which must not contain a newline) to `found`. */
    addMatches(needle: string, found: Set<number>): void {
        const { text, starts } = this;
        let row = 0;
        for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, starts[row + 1])) {
            let high = starts.length;
            while (row + 1 < high) {
                const mid = (row + high) >>> 1;
                if (starts[mid] <= at) row = mid;
                else high = mid;
            }
            found.add(row);
            // One match per row is enough: continue from the next row.
            if (row + 1 >= starts.length) break;
        }
    }
}

export class SearchIndex {
    /** " name \t city", where the leading spaces make " word" match only the start of a word. */
    private readonly words: JoinedText;
    /** "\tIATA\tICAO", where the tabs make "\tCODE" match only the start of a code. */
    private readonly codes: JoinedText;
    // Only typo matching needs these, so they are built on its first use.
    private cities: Vocabulary | null = null;
    private nameWords: Vocabulary | null = null;

    constructor(private readonly rows: readonly SearchText[], codes: Array<{ iata: string; icao: string }>) {
        this.words = new JoinedText(rows.map(({ name, city }) => ` ${name}\t ${city}`));
        this.codes = new JoinedText(codes.map(({ iata, icao }) => `\t${iata}\t${icao}`));
    }

    /**
     * Rows where a code starts with `code`, the name or city contains `query`, or every
     * query word starts a word of the name.
     */
    exactCandidates(query: string, words: readonly string[], code: string): Set<number> {
        const found = new Set<number>();
        if (!/[\t\n]/.test(code)) this.codes.addMatches(`\t${code}`, found);
        this.words.addMatches(query, found);
        // A query of one word is a substring of any word it starts, so it is covered above.
        // For several words, the rows of the longest (usually the rarest) include them all.
        if (words.length > 1) this.words.addMatches(` ${longest(words)}`, found);
        return found;
    }

    /**
     * Rows whose city or a word of whose name may be within `maxEdits` of the query. For
     * several words, rows with a word near the longest one, since every word has to match.
     */
    typoCandidates(query: string, words: readonly string[], maxEdits: number): Set<number> {
        this.cities ??= buildVocabulary(this.rows.map((row, i): [string, number] => [row.city, i]));
        this.nameWords ??= buildVocabulary(this.nameWordRows());
        const found = new Set<number>();
        addSimilar(this.cities, query, maxEdits, found);
        const word = longest(words);
        addSimilar(this.nameWords, word, maxEdits, found);
        if (words.length > 1) this.words.addMatches(` ${word}`, found);
        return found;
    }

    private *nameWordRows(): Iterable<[string, number]> {
        for (let i = 0; i < this.rows.length; i++) {
            for (const word of this.rows[i].nameTokens) yield [word, i];
        }
    }
}

function longest(words: readonly string[]): string {
    return words.reduce((a, b) => (b.length > a.length ? b : a));
}

/** Adds the rows of vocabulary entries that could be within `maxEdits` edits of `text`. */
function addSimilar(vocabulary: Vocabulary, text: string, maxEdits: number, found: Set<number>): void {
    const letters = letterSet(text);
    for (let length = text.length - maxEdits; length <= text.length + maxEdits; length++) {
        for (const entry of vocabulary.byLength.get(length) ?? []) {
            // One edit adds at most one character to the set and removes at most one.
            if (bitCount(entry.letters ^ letters) > 2 * maxEdits) continue;
            for (const row of entry.rows) found.add(row);
        }
    }
}
