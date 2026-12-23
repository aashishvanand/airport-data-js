/**
 * A Map that holds at most `max` entries, dropping the least recently used one.
 * @internal
 */
export declare class BoundedCache<V> {
    private readonly max;
    private readonly entries;
    constructor(max: number);
    get size(): number;
    /** The cached value for `key`, or the result of `create`, which is then cached. */
    getOrCreate(key: string, create: () => V): V;
}
