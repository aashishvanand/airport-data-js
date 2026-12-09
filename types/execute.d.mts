/**
 * Dispatches the JSON Schema tool definitions from `airport-data-js/tools` to the
 * library functions, flattening the arguments the way the schemas describe them.
 *
 * Lives in the main entry point (which has the dataset registered) rather than in
 * `airport-data-js/tools`, so the tools bundle stays small.
 */
type Args = Record<string, unknown>;
export declare function executeTool(name: string, args?: Args): Promise<unknown>;
export {};
