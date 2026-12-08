import type { Config } from "./config.js";
import { logInfo } from "./logger.js";

export type ApiResult =
  | { ok: true; status: number; data: unknown }
  | { ok: false; status: number; message: string };

type HttpMethod = "GET" | "POST";

// Klient za backend UNIKAT. Prijavi se z računom agenta, shrani piškotek seje
// in ga pošilja pri vseh klicih. Ob 401 se enkrat ponovno prijavi in ponovi klic.
export class UnikatApiClient {
  private sessionCookie: string | null = null;

  constructor(private readonly config: Config) {}

  async get(path: string): Promise<ApiResult> {
    return this.request("GET", path);
  }

  async post(path: string, body: unknown): Promise<ApiResult> {
    return this.request("POST", path, body);
  }

  private async request(method: HttpMethod, path: string, body?: unknown): Promise<ApiResult> {
    if (!this.sessionCookie) {
      const login = await this.login();

      if (!login.ok) {
        return login;
      }
    }

    const first = await this.send(method, path, body);

    if (first.ok || first.status !== 401) {
      return first;
    }

    // Seja je potekla ali je bila izbrisana: enkrat se ponovno prijavimo.
    logInfo("Seja ni veljavna (401), ponovna prijava.");
    this.sessionCookie = null;

    const login = await this.login();

    if (!login.ok) {
      return login;
    }

    return this.send(method, path, body);
  }

  private async login(): Promise<ApiResult> {
    let response: Response;

    try {
      response = await fetch(`${this.config.apiUrl}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: this.config.email,
          password: this.config.password,
        }),
      });
    } catch (error) {
      return connectionError(this.config.apiUrl, error);
    }

    const data = await readJson(response);

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: `Prijava agenta ni uspela: ${extractMessage(data, response.status)}`,
      };
    }

    const cookie = extractSessionCookie(response.headers);

    if (!cookie) {
      return {
        ok: false,
        status: 500,
        message: "Prijava agenta ni vrnila piškotka seje.",
      };
    }

    this.sessionCookie = cookie;
    logInfo("Agent je prijavljen v backend.");

    return { ok: true, status: response.status, data };
  }

  private async send(method: HttpMethod, path: string, body?: unknown): Promise<ApiResult> {
    const headers: Record<string, string> = { Accept: "application/json" };

    if (this.sessionCookie) {
      headers.Cookie = this.sessionCookie;
    }

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    let response: Response;

    try {
      response = await fetch(`${this.config.apiUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      return connectionError(this.config.apiUrl, error);
    }

    // Backend lahko pri odgovoru osveži piškotek seje.
    const refreshed = extractSessionCookie(response.headers);

    if (refreshed) {
      this.sessionCookie = refreshed;
    }

    const data = await readJson(response);

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: extractMessage(data, response.status),
      };
    }

    return { ok: true, status: response.status, data };
  }
}

// Iz glav set-cookie vzame pare ime=vrednost (brez atributov, kot sta Path in HttpOnly).
function extractSessionCookie(headers: Headers): string | null {
  const setCookies = headers.getSetCookie();

  if (setCookies.length === 0) {
    return null;
  }

  return setCookies.map((cookie) => cookie.split(";")[0].trim()).join("; ");
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function extractMessage(data: unknown, status: number): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "message" in data &&
    typeof data.message === "string"
  ) {
    return data.message;
  }

  return `Backend je vrnil napako (status ${status}).`;
}

function connectionError(apiUrl: string, error: unknown): ApiResult {
  const detail = error instanceof Error ? ` (${error.message})` : "";

  return {
    ok: false,
    status: 0,
    message: `Backend na ${apiUrl} ni dosegljiv${detail}. Preveri, da strežnik teče.`,
  };
}
