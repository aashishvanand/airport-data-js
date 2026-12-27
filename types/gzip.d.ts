/**
 * Decodes a base64 string into raw bytes.
 * Uses the `atob` global, available in both Node.js (16+) and browsers.
 * @internal
 */
export declare function base64ToBytes(base64: string): Uint8Array;
/**
 * Decompresses a gzip payload to text. Node's built-in zlib is used when available
 * (much faster than pako); the browser bundle falls back to pako.
 * @internal
 */
export declare function gunzipToText(bytes: Uint8Array): string;
