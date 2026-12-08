# UNIKAT MCP strežnik

MCP strežnik (Model Context Protocol), prek katerega lahko AI agent (npr. Claude Code) dela z aplikacijo UNIKAT: prebere prijavljenega uporabnika, pregleda naročila cvetja in odda novo naročilo. Strežnik teče lokalno prek stdio in kliče obstoječi backend API. Do baze ne dostopa neposredno, zato vsa validacija in poslovna pravila ostanejo na backendu (ADR 0003).

Zgrajen je z uradnim TypeScript SDK `@modelcontextprotocol/sdk` (v1) in knjižnico `zod`.

## Zagon

### 1. Namestitev in build

```bash
cd mcp-server
npm install
npm run build      # tsc → dist/
```

### 2. Backend

Backend mora teči, privzeto na `http://localhost:3000`:

```bash
docker start unikat-db
cd backend && npm run dev
```

### 3. Račun za agenta

Agent se v backend prijavi s svojim računom. Zanj ustvari ločen račun z vlogo `CUSTOMER`, npr. prek registracije v aplikaciji ali z `POST /api/auth/register`. Osebnega računa ali računa lastnice ne uporabljaj. Naročila, ki jih agent odda, so vezana na ta račun.

### 4. Okoljske spremenljivke

| Spremenljivka | Obvezna | Opis |
|---|---|---|
| `UNIKAT_API_URL` | ne | URL backenda, privzeto `http://localhost:3000` |
| `UNIKAT_AGENT_EMAIL` | da | e-pošta računa za agenta |
| `UNIKAT_AGENT_PASSWORD` | da | geslo računa za agenta |

Poverilnice nastavi v okolju svoje lupine, ne v repozitoriju. PowerShell:

```powershell
$env:UNIKAT_AGENT_EMAIL = "agent@primer.si"
$env:UNIKAT_AGENT_PASSWORD = "..."
```

Bash:

```bash
export UNIKAT_AGENT_EMAIL="agent@primer.si"
export UNIKAT_AGENT_PASSWORD="..."
```

Če e-pošta ali geslo manjka, strežnik ob zagonu izpiše napako na stderr in se konča.

### 5. Povezava z agentom

Strežnik je v korenskem `.mcp.json` registriran kot `unikat`:

```json
"unikat": {
  "type": "stdio",
  "command": "node",
  "args": ["mcp-server/dist/index.js"],
  "env": {
    "UNIKAT_API_URL": "${UNIKAT_API_URL:-http://localhost:3000}",
    "UNIKAT_AGENT_EMAIL": "${UNIKAT_AGENT_EMAIL}",
    "UNIKAT_AGENT_PASSWORD": "${UNIKAT_AGENT_PASSWORD}"
  }
}
```

Claude Code zažene strežnik iz korena repozitorija, vrednosti pa vzame iz okolja. Po buildu in nastavitvi spremenljivk zaženi Claude Code v korenu projekta in z `/mcp` preveri, da je strežnik `unikat` povezan.

Ročni zagon (za razhroščevanje): `npm start` v mapi `mcp-server`.

## Kako deluje

- Ob prvem klicu se strežnik prijavi prek `POST /api/auth/login`, shrani piškotek seje iz `set-cookie` in ga pošilja pri vseh nadaljnjih klicih.
- Če backend vrne 401 (npr. ker je seja potekla), se strežnik enkrat ponovno prijavi in ponovi klic.
- Napake API-ja (`{ message }`) in nedosegljiv backend se vrnejo kot rezultat orodja z `isError: true` in sporočilom.
- Argumente orodij pred klicem preveri zod. Neveljavni argumenti se zavrnejo, preden pridejo do backenda.
- Logi gredo samo na stderr, ker stdout uporablja MCP protokol.

## Orodja

### `get_current_user` (branje)

Vrne uporabnika, s katerim je agent prijavljen (`id`, `firstName`, `lastName`, `email`, `role`). Kliče `GET /api/auth/me`. Nima argumentov.

### `list_flower_orders` (branje)

Vrne naročila prijavljenega uporabnika, od najnovejšega. Kliče `GET /api/flower-orders`.

| Argument | Tip | Obvezen | Opis |
|---|---|---|---|
| `status` | `PENDING` \| `APPROVED` \| `REJECTED` | ne | filter po statusu |

Backend filtra po statusu ne podpira, zato naročila filtrira MCP strežnik. Rezultat: `{ count, orders }`.

### `create_flower_order` (pisanje)

Odda novo naročilo s statusom `PENDING`. Kliče `POST /api/flower-orders`.

| Argument | Tip | Obvezen | Dovoljene vrednosti |
|---|---|---|---|
| `type` | enum | da | `BOUQUET`, `ARRANGEMENT` |
| `size` | enum | da | `SMALL`, `MEDIUM`, `LARGE` |
| `quantity` | celo število | da | 1–50 |
| `fulfillmentMethod` | enum | da | `PICKUP`, `DELIVERY` |
| `requestedDate` | niz | da | `YYYY-MM-DD`, med danes in istim dnem naslednjega meseca |
| `note` | niz | ne | največ 500 znakov; pri dostavi vsebuje naslov |

Zod preveri samo obliko datuma. Ali je datum v dovoljenem obsegu (čas Europe/Ljubljana), preveri backend in pri napaki vrne 400, kar orodje vrne kot `isError: true`.

## Vir

### `unikat://docs/flower-order-model` (`text/markdown`)

Opis modela `FlowerOrder`: polja naročila, dovoljene vrednosti, pravila za datum, količino in opombo, statusi in napake API-ja. Vir temelji na `backend/prisma/schema.prisma` in `docs/specs/001-narocilo-sopka/spec.md`. Agent naj ga prebere, preden odda naročilo.

## Primer uporabe z agentom

> Kdo sem prijavljen v UNIKAT in katera moja naročila še čakajo na odločitev?

Agent pokliče `get_current_user` in `list_flower_orders` z `{ "status": "PENDING" }`.

> Naroči srednji šopek, 2 kosa, z dostavo za 20. december na naslov Slovenska 1, Ljubljana.

Agent prebere vir `unikat://docs/flower-order-model` in pokliče `create_flower_order`:

```json
{
  "type": "BOUQUET",
  "size": "MEDIUM",
  "quantity": 2,
  "fulfillmentMethod": "DELIVERY",
  "requestedDate": "2026-12-20",
  "note": "Naslov dostave: Slovenska 1, Ljubljana"
}
```

Če datum ni v dovoljenem obsegu, orodje vrne napako backenda, npr. »Želeni datum mora biti med danes in istim dnem naslednjega meseca.«, agent pa uporabnika prosi za drug datum.

## Struktura

```
src/
  index.ts                     # zagon, registracija orodij in vira, stdio transport
  config.ts                    # okoljske spremenljivke
  apiClient.ts                 # prijava, piškotek seje, ponovna prijava ob 401
  logger.ts                    # logi na stderr
  toolResult.ts                # pretvorba odgovorov v rezultat orodja
  tools/currentUser.ts         # get_current_user
  tools/flowerOrders.ts        # list_flower_orders, create_flower_order
  resources/flowerOrderModel.ts  # unikat://docs/flower-order-model
```
