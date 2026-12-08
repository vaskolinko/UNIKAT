# AGENTS.md

Navodila za kodirnega agenta, ki dela na projektu UNIKAT. Spletna aplikacija za poročne storitve, ličenje in naročila cvetja: React frontend, Express backend, PostgreSQL s Prismo.

## Ukazi

Backend (mapa `backend`):

```bash
npm install                # namestitev
npx prisma migrate dev     # migracije na lokalni bazi (samo z dovoljenjem uporabnika)
npm run dev                # razvojni strežnik, http://localhost:3000
npm run lint               # ESLint
npm run typecheck          # tsc --noEmit (esbuild v buildu tipov ne preverja)
npm test                   # Vitest
npm run build              # prisma generate + esbuild v dist/server.js
```

Frontend (mapa `frontend`):

```bash
npm install
npm run dev                # Vite, http://localhost:5173
npm run lint
npm test
npm run build              # tsc + vite build v dist/
```

Lokalna baza: `docker start unikat-db` (PostgreSQL v Dockerju). Backend potrebuje `backend/.env` z `DATABASE_URL` in `SESSION_SECRET`. Datoteke `.env` ne beri in ne spreminjaj.

## Struktura projekta

```
backend/
  src/server.ts            # Express app, CORS, seje, priklop poti
  src/routes/              # API poti (npr. auth.ts -> /api/auth)
  src/middleware/          # requireAuth in drugi middleware
  src/config/prisma.ts     # Prisma client (default export)
  prisma/schema.prisma     # podatkovni model
  prisma/migrations/       # migracije (ne spreminjaj)
  tests/                   # Vitest + Supertest testi
frontend/
  src/App.tsx              # usmerjanje glede na window.location.pathname
  src/pages/               # strani (Dashboard, BookingPage ...)
  src/config.ts            # API_URL iz VITE_API_URL
  src/types.ts             # skupni tipi (User ...)
docs/                      # dokumentacija projekta
mcp-server/                # MCP strežnik "unikat" (stdio), kliče backend API
  src/tools/               # MCP orodja
  src/resources/           # MCP viri
.github/workflows/ci-cd.yml  # CI/CD cevovod (lint, build, test, deploy)
```

## Dokumentacija in kdaj jo prebrati

- `docs/05-uporabniske-zgodbe.md`: preden začneš novo funkcionalnost. Sprejemni kriteriji so tam.
- `docs/03-podatkovni-model.md` in `backend/prisma/schema.prisma`: preden se dotakneš podatkov ali API-ja.
- `docs/adr/`: preden spremeniš arhitekturo, avtentikacijo ali način shranjevanja. Odločitve v ADR-jih upoštevaj.
- `docs/06-wireframes.md` in `docs/wireframes/`: preden narediš novo stran.
- `docs/specs/NNN-ime/`: specifikacija, načrt in naloge za funkcionalnost, na kateri delaš. Delaj po `tasks.md` in sproti označuj opravljene naloge.

## Konvencije

Splošno:
- TypeScript povsod, brez `any`. Skupne tipe daj v `frontend/src/types.ts`.
- Besedila za uporabnika in sporočila napak so v slovenščini, imena v kodi (spremenljivke, funkcije, datoteke) v angleščini.
- Backend uporablja ES module: relativni importi imajo končnico `.js` (npr. `../config/prisma.js`).

Backend:
- Nova skupina poti je svoja datoteka v `src/routes/` in se priklopi v `server.ts` pod `/api/<ime>`.
- Validacija in poslovna pravila so vedno na backendu (ADR 0003). Frontend validacija je samo za udobje.
- Odgovori so JSON. Napake vrnejo `{ message: "..." }` s pravo statusno kodo (400 validacija, 401 ni prijave, 403 ni pravic, 404 ne obstaja, 409 konflikt, 500 napaka strežnika).
- Zaščitene poti uporabljajo middleware `requireAuth`.
- Nikoli ne vračaj `passwordHash`. Uporabi `select` s polji, ki jih frontend potrebuje.

Frontend:
- Klici API-ja uporabljajo `${API_URL}` iz `src/config.ts` in `credentials: "include"`, kadar je potrebna seja.
- Nova stran je komponenta v `src/pages/` in se doda v `App.tsx`.

Testi:
- Backend testi so v `backend/tests/*.test.ts`. Prisma je mockana z `vi.mock("../src/config/prisma.js")`, testi se ne povezujejo na bazo.
- Frontend testi so ob komponenti (`Ime.test.tsx`) in uporabljajo Testing Library.
- Za vsako novo API pot dodaj teste za uspešen primer in vsaj eno napako validacije.
- Datume v testih (backend in frontend) računaj relativno na današnji dan, ne zapisuj fiksnih datumov, razen pri testih pomožnih funkcij z vnaprej podanim "danes".

Git:
- Razvoj poteka na veji `razvoj`. Spremembe gredo v `main` samo prek pull requesta iz `razvoj`. Ne ustvarjaj novih vej, razen če uporabnik to izrecno zahteva.
- Pred začetkom dela preveri, da je `razvoj` posodobljen z `main`.
- Commit sporočila so v slovenščini, kratka in opisna.

## Preden oddaš spremembo

V mapi, ki si jo spremenil (backend, frontend ali obe), obvezno poženi:

```bash
npm run lint
npm test
npm run build
```

V `backend` poženi še `npm run typecheck`, ker build z esbuild tipov ne preverja. V `frontend` tipe preveri že `tsc` v `npm run build`.

Če kaj od tega pade, napako popravi, preden spremembo predaš uporabniku. Ne izklapljaj pravil linterja in ne briši testov, da bi prišel skozi.

## Česa ne spreminjaj brez izrecne potrditve uporabnika

- `backend/prisma/migrations/` in ukazi `prisma migrate` (spremembe baze)
- `backend/prisma/schema.prisma` (podatkovni model)
- `.github/workflows/` (CI/CD cevovod)
- `.env`, `.env.*` in druge datoteke s skrivnostmi
- `.claude/settings.json` in `.mcp.json` (nastavitve agenta)
- `package.json` odvisnosti (nameščanje novih knjižnic)
- `frontend/public/vercel.json` in nastavitve namestitve

## Varnostne omejitve

Omejitve so nastavljene v `.claude/settings.json`:

- Prepovedano (deny): branje in urejanje `.env` in `.env.*`, branje zasebnih ključev (`*.pem`, `*.key`), ukazi `rm -rf`, `rm -r`, `git push --force` (in `-f`), `git reset --hard`, `git push` na `main` ter `Remove-Item` v PowerShellu.
- Zahteva potrditev (ask): `git push`, `npm install`, `npx prisma`, urejanje `backend/prisma/`, `.github/workflows/`, `.claude/settings.json`, `.mcp.json` in `frontend/public/vercel.json`.
- Dovoljeno brez vprašanja (allow): `npm run lint`, `npm test`, `npm run test:coverage`, `npm run build`, `git status`, `git diff`, `git log`.
- Hook `.claude/hooks/lint-changed-file.mjs` po vsakem urejanju `.ts` ali `.tsx` datoteke v `backend/` ali `frontend/` zažene `eslint --fix` na tej datoteki. Če napake ostanejo, jih agent dobi nazaj in jih mora popraviti.

## MCP

Konfiguracija je v `.mcp.json`. Na voljo je GitHub MCP strežnik za repozitorij `vaskolinko/UNIKAT`:

- Uporabi ga za pregled pull requestov, issues in stanja GitHub Actions (npr. ali je cevovod na PR zelen in zakaj je job padel).
- Pull request lahko odpreš samo, ko uporabnik to izrecno zahteva. PR vedno cilja vejo `main` v forku `vaskolinko/UNIKAT`, ne izvornega repozitorija.
- Ne mergaj PR-jev in ne spreminjaj nastavitev repozitorija.

Token se bere iz okoljske spremenljivke `GITHUB_PAT` in ni zapisan v repozitoriju.

Strežnik `unikat` (mapa `mcp-server/`, TypeScript, `@modelcontextprotocol/sdk` v1 + zod) teče lokalno prek stdio in kliče backend API z računom za agenta:

- Orodja: `get_current_user`, `list_flower_orders` (neobvezen `status`), `create_flower_order`. Vir: `unikat://docs/flower-order-model`.
- Pred uporabo: `cd mcp-server && npm install && npm run build`, backend mora teči. Okoljske spremenljivke: `UNIKAT_API_URL` (privzeto `http://localhost:3000`), `UNIKAT_AGENT_EMAIL`, `UNIKAT_AGENT_PASSWORD`. Poverilnic ne zapisuj v repozitorij.
- Po spremembi v `mcp-server/` poženi `npm run build`. Validacija ostane na backendu, MCP strežnik je samo tanek klient. Če se spremeni model `FlowerOrder` ali validacija v `backend/src/routes/flowerOrders.ts`, posodobi tudi zod sheme in vir.
- Podrobnosti so v `mcp-server/README.md`.
