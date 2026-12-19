// Minimal Cloudflare Workers runtime types used by this Worker. Kept local so
// the project needs no extra type packages.
interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes?: number; rows_read?: number; rows_written?: number };
}
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}
interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}
interface DurableObjectId {
  toString(): string;
}
interface DurableObjectStub {
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
}
interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub;
}
interface DurableObjectState {
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}
interface WebSocket {
  accept(): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}
declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}
interface ResponseInit {
  webSocket?: WebSocket | null;
}
interface Fetcher {
  fetch(input: string | Request, init?: RequestInit): Promise<Response>;
}
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}
interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}
interface ScheduledController {
  cron: string;
  scheduledTime: number;
}
interface Env {
  DB: D1Database;
  AUTH_LIMITER?: RateLimit;
  PUBLIC_LIMITER?: RateLimit;
  SEARCH_LIMITER?: RateLimit;
  ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
  GOOGLE_MAPS_API_KEY?: string;
  /** openrouteservice API key, set as a Worker secret, for real route travel times. */
  ORS_API_KEY?: string;
}
