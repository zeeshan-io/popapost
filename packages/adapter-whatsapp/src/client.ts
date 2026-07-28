/**
 * WAHA HTTP Client — thin wrapper for the WAHA REST API.
 * Handles authentication and base URL configuration.
 */
export class WahaClient {
  private baseUrl: string;
  private apiKey: string;
  private session: string;
  private fetchImplementation: typeof fetch;
  private requestTimeoutMs: number;

  constructor(config: {
    baseUrl: string;
    apiKey: string;
    session?: string;
    fetchImplementation?: typeof fetch;
    requestTimeoutMs?: number;
  }) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.apiKey = config.apiKey;
    this.session = config.session ?? "default";
    this.fetchImplementation = config.fetchImplementation ?? fetch;
    this.requestTimeoutMs = config.requestTimeoutMs ?? 30_000;

    if (!Number.isInteger(this.requestTimeoutMs) || this.requestTimeoutMs < 1) {
      throw new Error("WAHA request timeout must be a positive integer");
    }
  }

  async request<T>(
    method: string,
    path: string,
    body?: unknown
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const response = await this.fetchImplementation(url, {
      method,
      headers: {
        "X-Api-Key": this.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(this.requestTimeoutMs),
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`WAHA ${method} ${path} failed (${response.status}): ${text}`);
    }

    return response.json() as Promise<T>;
  }

  get sessionName() {
    return this.session;
  }
}
