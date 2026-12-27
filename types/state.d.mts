/**
 * Holds the compressed dataset for the current entry point.
 * `index.ts` registers the full dataset, `lite.ts` the lite one; `core.ts`
 * reads it lazily on first use.
 * @internal
 */
export interface DatasetMeta {
    generatedAt: string;
    sources: string[];
    sha256: string;
    recordCount: number;
    schemaVersion: number;
    tzDataVersion: string;
    variant: string;
}
export interface CompressedPayload {
    gzip: string;
    meta?: DatasetMeta;
}
/** @internal */
export declare function setPayload(p: CompressedPayload): void;
/** @internal */
export declare function getPayload(): CompressedPayload;
/** @internal */
export declare function getPayloadMeta(): DatasetMeta | null;
/**
 * Releases the compressed payload once the rows have been built.
 * Metadata is retained so `getDatasetInfo()` works after decompression.
 * @internal
 */
export declare function clearPayload(): void;
