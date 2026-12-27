/**
 * A Map that holds at most `max` entries, dropping the least recently used one.
 * @internal
 */
export class BoundedCache<V> {
    private readonly entries = new Map<string, V>();

    constructor(private readonly max: number) {}

    get size(): number {
        return this.entries.size;
    }

    /** The cached value for `key`, or the result of `create`, which is then cached. */
    getOrCreate(key: string, create: () => V): V {
        if (this.entries.has(key)) {
            const value = this.entries.get(key) as V;
            // Re-inserting keeps the Map ordered from least to most recently used.
            this.entries.delete(key);
            this.entries.set(key, value);
            return value;
        }
        const value = create();
        this.entries.set(key, value);
        if (this.entries.size > this.max) this.entries.delete(this.entries.keys().next().value as string);
        return value;
    }
}
