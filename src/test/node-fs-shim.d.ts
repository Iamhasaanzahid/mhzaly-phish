// Minimal typing for reading source files in static UI regression tests.
// (The project does not otherwise depend on Node types.)
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
}
declare module 'node:path' {
  export function resolve(...parts: string[]): string;
}
declare const process: { cwd(): string };
