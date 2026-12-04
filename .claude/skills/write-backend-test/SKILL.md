---
name: write-backend-test
description: Napiše Vitest + Supertest teste za backend UNIKAT po konvencijah projekta (mockana Prisma, brez prave baze, slovenska imena testov). Uporabi, ko dodajaš ali spreminjaš API pot, popravljaš napako v backendu ali uporabnik prosi za teste.
---

# Pisanje backend testov

## Kje in kako

- Testi so v `backend/tests/<ime>.test.ts`, ena datoteka na skupino poti (npr. `flowerOrders.test.ts`).
- Testi se nikoli ne povezujejo na pravo bazo. Prisma je mockana.
- Imena `describe` in `it` so v slovenščini in opisujejo pričakovano vedenje: `it("zavrne količino manjšo od 1", ...)`.
- Zaženeš jih z `npm test` v mapi `backend`. CI jih požene z lažnima `DATABASE_URL` in `SESSION_SECRET`.

## Osnovna struktura

```ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), create: vi.fn() },
  flowerOrder: { findMany: vi.fn(), create: vi.fn() },
}));

vi.mock("../src/config/prisma.js", () => ({ default: prismaMock }));

import app from "../src/server.js";

describe("Naročila šopkov", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("brez prijave vrne 401", async () => {
    const res = await request(app).get("/api/flower-orders");
    expect(res.status).toBe(401);
  });
});
```

Pravila:

- `vi.hoisted` in `vi.mock` morata biti pred importom `app`.
- V `prismaMock` dodaj samo modele in metode, ki jih pot uporablja.
- V `beforeEach` vedno pokliči `vi.clearAllMocks()` in nastavi privzete vrednosti mockov.

## Testi za prijavljenega uporabnika

Seje so v PostgreSQL (`connect-pg-simple`). V testih seje shrani v pomnilnik in se prijavi prek prave poti `/api/auth/login`:

```ts
import bcrypt from "bcrypt";

vi.mock("connect-pg-simple", async () => {
  const session = await import("express-session");
  return { default: () => session.default.MemoryStore };
});

async function loginAgent() {
  prismaMock.user.findUnique.mockResolvedValueOnce({
    id: 1,
    firstName: "Ana",
    lastName: "Novak",
    email: "ana@example.com",
    role: "CUSTOMER",
    passwordHash: await bcrypt.hash("VarnoGeslo123", 4),
  });

  const agent = request.agent(app);
  await agent
    .post("/api/auth/login")
    .send({ email: "ana@example.com", password: "VarnoGeslo123" })
    .expect(200);
  return agent;
}
```

Nato uporabljaj `const agent = await loginAgent();` in `agent.post(...)`. Agent si zapomni piškotek seje. Za bcrypt v testih uporabi 4 kroge, da so testi hitri.

Če se `server.ts` spremeni tako, da ta mock ne deluje več, najprej preberi `server.ts` in prilagodi mock, ne preskakuj testov.

## Kaj pokriti za vsako pot

1. Uspešen primer: statusna koda (200 ali 201) in oblika odgovora.
2. Vsaka validacija posebej (400) in `expect(prismaMock.<model>.create).not.toHaveBeenCalled()`.
3. Dostop brez prijave (401), če je pot zaščitena.
4. Pravice (403), če pot preverja lastništvo ali vlogo.
5. Napaka baze (500): `mockRejectedValue(new Error("DB napaka"))`.
6. Da odgovor ne vsebuje občutljivih polj (`passwordHash`).

Datume v testih računaj relativno na danes (npr. `new Date(Date.now() + 3 * 86400000)`), ne zapisuj fiksnih datumov, sicer testi čez čas padejo.

## Preverjanje

```bash
npm run lint
npm test
```

Ne briši in ne preskakuj (`it.skip`) obstoječih testov. Če test pade, popravi kodo ali test in pojasni, zakaj.
