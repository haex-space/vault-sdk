/**
 * Client Context
 *
 * The configuration, request and logger types shared by the client modules.
 */

import type { HaexHubConfig } from "../types";

/**
 * Pending request tracking
 */
export interface PendingRequest<T = unknown> {
  method?: string;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
  /** Absent for requests that wait without a deadline (see `RequestOptions.timeout`). */
  timeout?: ReturnType<typeof setTimeout>;
}

/**
 * Client configuration (resolved with defaults)
 */
export type ClientConfig = Required<Omit<HaexHubConfig, "manifest">> & {
  manifest?: HaexHubConfig["manifest"];
};

/**
 * Logger function type
 */
export type LogFn = (...args: unknown[]) => void;
