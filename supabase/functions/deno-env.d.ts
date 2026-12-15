// Editor-only type shims for Deno Edge Functions (see tsconfig.json in this folder).
// Covers just what the functions here use; the real types come from Deno at deploy time.

declare namespace Deno {
  export const env: { get(key: string): string | undefined };
  export function serve(handler: (request: Request) => Response | Promise<Response>): unknown;
}

declare module 'npm:@supabase/supabase-js@2' {
  // Minimal surface: the query builder is typed loosely on purpose.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function createClient(url: string, key: string): any;
}
