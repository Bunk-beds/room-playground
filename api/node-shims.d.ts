// Minimal Node declarations: @types/node is not in package.json and tsconfig
// cannot be edited. Covers only the APIs used by api/ and scripts/.
declare const process: {
  env: Record<string, string | undefined>;
  argv: string[];
  cwd(): string;
  exit(code?: number): never;
};

declare class Buffer extends Uint8Array {
  static byteLength(s: string, enc?: string): number;
  static concat(chunks: Buffer[]): Buffer;
  toString(enc?: string): string;
}

declare module "node:http" {
  export interface IncomingMessage {
    method?: string;
    url?: string;
    headers: Record<string, string | string[] | undefined>;
    socket: { remoteAddress?: string };
    on(event: "data", cb: (chunk: Buffer) => void): void;
    on(event: "end", cb: () => void): void;
    destroy(): void;
  }
  export interface ServerResponse {
    writeHead(status: number, headers?: Record<string, string>): void;
    end(body?: string): void;
  }
  export function createServer(
    handler: (req: IncomingMessage, res: ServerResponse) => void,
  ): { listen(port: number, cb?: () => void): void };
}

declare module "node:fs" {
  export function readFileSync(path: string): Buffer;
}

declare module "node:zlib" {
  export function gzipSync(data: Buffer): Buffer;
}

declare module "node:path" {
  export function resolve(...parts: string[]): string;
}
