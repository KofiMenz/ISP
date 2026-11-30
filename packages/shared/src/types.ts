/** Standard API error envelope. */
export interface ApiError {
  statusCode: number;
  message: string;
  error?: string;
  details?: unknown;
  timestamp: string;
  path?: string;
}

export interface ApiOk<T = unknown> {
  data: T;
}
