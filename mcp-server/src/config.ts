// Konfiguracija strežnika iz okoljskih spremenljivk.
// Poverilnice se nikoli ne zapišejo v kodo ali repozitorij.

export type Config = {
  apiUrl: string;
  email: string;
  password: string;
};

const DEFAULT_API_URL = "http://localhost:3000";

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const apiUrl = (env.UNIKAT_API_URL?.trim() || DEFAULT_API_URL).replace(/\/+$/, "");
  const email = env.UNIKAT_AGENT_EMAIL?.trim() ?? "";
  const password = env.UNIKAT_AGENT_PASSWORD ?? "";

  const missing: string[] = [];

  if (!email) {
    missing.push("UNIKAT_AGENT_EMAIL");
  }

  if (!password) {
    missing.push("UNIKAT_AGENT_PASSWORD");
  }

  if (missing.length > 0) {
    throw new Error(
      `Manjkajo okoljske spremenljivke: ${missing.join(", ")}. ` +
        "Nastavi e-pošto in geslo računa za agenta (glej mcp-server/README.md)."
    );
  }

  return { apiUrl, email, password };
}
