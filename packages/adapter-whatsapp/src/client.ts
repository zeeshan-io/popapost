/**
 * WAHA HTTP Client — thin wrapper for the WAHA REST API.
 * Handles authentication and base URL configuration.
 */
export class WahaHttpError extends Error {
  constructor(readonly status: number) {
    super("whatsapp_request_failed");
    this.name = "WahaHttpError";
  }
}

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
      cache: "no-store",
      signal: AbortSignal.timeout(this.requestTimeoutMs),
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      // Paths, bodies and response text can contain phone IDs or credentials.
      await response.body?.cancel();
      throw new WahaHttpError(response.status);
    }
    if (response.status === 204 || response.headers.get("content-length") === "0") return undefined as T;
    const text = await response.text();
    if (!text) return undefined as T;
    try { return JSON.parse(text) as T; }
    catch { throw new Error("invalid_whatsapp_response"); }
  }

  get sessionName() {
    return this.session;
  }
}
