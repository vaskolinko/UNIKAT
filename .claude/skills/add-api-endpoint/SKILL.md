---
name: add-api-endpoint
description: Doda novo API končno točko v Express backend projekta UNIKAT (route, validacija, zaščita s prijavo, priklop v server.ts in testi). Uporabi, ko uporabnik ali naloga v tasks.md zahteva novo REST pot, npr. POST /api/flower-orders ali GET /api/reservations.
---

# Dodajanje nove API končne točke

Postopek za novo pot v `backend/`. Sledi korakom po vrsti in ne preskakuj testov.

## 1. Preberi kontekst

- Specifikacijo funkcionalnosti v `docs/specs/NNN-ime/spec.md` in naloge v `tasks.md`, če obstajajo.
- Uporabniško zgodbo in sprejemne kriterije v `docs/05-uporabniske-zgodbe.md`.
- Model v `backend/prisma/schema.prisma`. Če pot potrebuje novo tabelo ali polje, se ustavi in vprašaj uporabnika. Sheme in migracij ne spreminjaj sam.
- Obstoječo pot `backend/src/routes/auth.ts` kot primer sloga.

## 2. Ustvari datoteko poti

- Nova skupina poti je nova datoteka `backend/src/routes/<ime>.ts` (ime v angleščini, kebab-case ali camelCase, npr. `flowerOrders.ts`).
- Začni iz predloge [templates/route.ts](templates/route.ts).
- Importi imajo končnico `.js`:
  - `import prisma from "../config/prisma.js";`
  - `import { requireAuth } from "../middleware/authMiddleware.js";`
- Poti, ki so namenjene samo lastnici, so pod `/api/owner/<ime>` (npr. `/api/owner/flower-orders`, datoteka `ownerFlowerOrders.ts`). Zaščiti jih na ravni routerja, takoj za `const router = Router();`, da zaščite ni mogoče pozabiti pri posamezni poti:

  ```ts
  import { UserRole } from "@prisma/client";
  import { requireAuth, requireRole } from "../middleware/authMiddleware.js";

  router.use(requireAuth, requireRole(UserRole.OWNER));
  ```

  Vlogo preverja `requireRole` iz `backend/src/middleware/authMiddleware.ts`, ki jo pri vsaki zahtevi prebere iz baze (seja hrani samo `userId`). Vloge ne preverjaj ročno v posamezni poti in je ne beri iz telesa zahtevka. Vloga `ADMIN` do poti za lastnico nima dostopa (ADR 0003).

## 3. Validacija in poslovna pravila

- Vsa validacija je na backendu (ADR 0003). Ne zanašaj se na frontend.
- Preveri tipe (`typeof x === "string"`), prazne nize (`trim()`), številke (`Number.isInteger`) in datume (`new Date(...)` ter `isNaN`).
- Napake vrni kot `res.status(<koda>).json({ message: "<sporočilo v slovenščini>" })`:
  - 400 neveljavni podatki
  - 401 ni prijave (to že naredi `requireAuth`)
  - 403 uporabnik nima pravic (npr. ni lastnik zapisa ali nima vloge OWNER)
  - 404 zapis ne obstaja
  - 409 konflikt (npr. zaseden termin)
- ID prijavljenega uporabnika vzemi iz `req.session.userId`, nikoli iz telesa zahtevka.

## 4. Dostop do baze

- Uporabljaj `prisma.<model>.<metoda>` iz `../config/prisma.js`.
- Z `select` vrni samo polja, ki jih frontend potrebuje. Nikoli ne vrni `passwordHash`.
- Klic baze daj v `try/catch`. V `catch` zapiši `console.error(...)` in vrni 500 z `{ message: "..." }`.

## 5. Priklopi pot

V `backend/src/server.ts` dodaj import in priklop poleg obstoječega `/api/auth`:

```ts
import flowerOrderRoutes from "./routes/flowerOrders.js";
app.use("/api/flower-orders", flowerOrderRoutes);
```

## 6. Testi

Uporabi skill `write-backend-test`. Za vsako novo pot dodaj vsaj:

- uspešen primer (pravilna statusna koda in oblika odgovora),
- vsaj en primer neveljavnih podatkov (400) in preverjanje, da se baza ni klicala,
- dostop brez prijave (401), če je pot zaščitena.

Pri poteh za lastnico (`/api/owner/...`) za vsako pot dodaj še:

- 403 za prijavljenega uporabnika z vlogo `CUSTOMER` in z vlogo `ADMIN` (`it.each`) ter preverjanje, da se baza za naročila oziroma zapise ni klicala,
- uspešen dostop z vlogo `OWNER`.

Ker `requireRole` ob vsaki zahtevi bere vlogo iz baze, mora `loginAgent(role)` po prijavi nastaviti še `prismaMock.user.findUnique.mockResolvedValue({ id, role })`. Primer je v `backend/tests/ownerFlowerOrders.test.ts`.

## 7. Preverjanje

V mapi `backend` zaženi in popravi vse napake:

```bash
npm run lint
npm test
npm run build
```

Na koncu na kratko povzemi, katere poti so dodane, katere statusne kode vračajo in kateri testi jih pokrivajo.
