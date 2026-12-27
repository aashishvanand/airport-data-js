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

let payload: CompressedPayload | null = null;
let payloadMeta: DatasetMeta | null = null;

/** @internal */
export function setPayload(p: CompressedPayload): void {
    payload = p;
    payloadMeta = p.meta ?? null;
}

/** @internal */
export function getPayload(): CompressedPayload {
    if (!payload) {
        throw new Error('airport-data-js: dataset not registered. Import from "airport-data-js" or "airport-data-js/lite".');
    }
    return payload;
}

/** @internal */
export function getPayloadMeta(): DatasetMeta | null {
    return payloadMeta;
}

/**
 * Releases the compressed payload once the rows have been built.
 * Metadata is retained so `getDatasetInfo()` works after decompression.
 * @internal
 */
export function clearPayload(): void {
    payload = null;
}
