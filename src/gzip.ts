import { ungzip } from 'pako';

/**
 * Decodes a base64 string into raw bytes.
 * Uses the `atob` global, available in both Node.js (16+) and browsers.
 * @internal
 */
export function base64ToBytes(base64: string): Uint8Array {
    // Node, Bun and Deno decode base64 natively and much faster than atob.
    const BufferCtor = (globalThis as { Buffer?: { from(input: string, encoding: string): Uint8Array } }).Buffer;
    if (BufferCtor) return BufferCtor.from(base64, 'base64');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

/**
 * Decompresses a gzip payload to text. Node's built-in zlib is used when available
 * (much faster than pako); the browser bundle falls back to pako.
 * @internal
 */
export function gunzipToText(bytes: Uint8Array): string {
    const getBuiltinModule = (globalThis as {
        process?: { getBuiltinModule?: (id: string) => { gunzipSync(input: Uint8Array): Uint8Array } };
    }).process?.getBuiltinModule;
    if (typeof getBuiltinModule === 'function') {
        try {
            return new TextDecoder().decode(getBuiltinModule('zlib').gunzipSync(bytes));
        } catch {
            // Edge runtimes can expose `process` without zlib; fall through to pako.
        }
    }
    return ungzip(bytes, { toText: true } as const);
}
