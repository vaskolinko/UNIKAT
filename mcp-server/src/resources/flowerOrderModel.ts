import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { MAX_NOTE_LENGTH, MAX_QUANTITY, MIN_QUANTITY } from "../tools/flowerOrders.js";

export const FLOWER_ORDER_MODEL_URI = "unikat://docs/flower-order-model";

// Vsebina temelji na modelu FlowerOrder v backend/prisma/schema.prisma
// in specifikaciji docs/specs/001-narocilo-sopka/spec.md.
export const FLOWER_ORDER_MODEL_MARKDOWN = `# Model naročila cvetja (FlowerOrder)

Naročilo šopka ali aranžmaja, ki ga odda prijavljen uporabnik. Naročilo je vezano
na uporabnika iz seje (pri MCP strežniku je to račun agenta), ne na podatke zahtevka.

## Polja, ki jih pošlje stranka

| Polje | Tip | Obvezno | Dovoljene vrednosti |
|---|---|---|---|
| \`type\` | enum | da | \`BOUQUET\` (šopek), \`ARRANGEMENT\` (aranžma) |
| \`size\` | enum | da | \`SMALL\` (majhna), \`MEDIUM\` (srednja), \`LARGE\` (velika) |
| \`quantity\` | celo število | da | od ${MIN_QUANTITY} do ${MAX_QUANTITY} (obe meji vključeni) |
| \`fulfillmentMethod\` | enum | da | \`PICKUP\` (prevzem), \`DELIVERY\` (dostava) |
| \`requestedDate\` | niz \`YYYY-MM-DD\` | da | glej pravila za datum |
| \`note\` | niz | ne | največ ${MAX_NOTE_LENGTH} znakov |

## Polja, ki jih nastavi strežnik

| Polje | Opis |
|---|---|
| \`id\` | UUID naročila |
| \`status\` | status naročila, novo naročilo ima vedno \`PENDING\` |
| \`decisionReason\` | razlog odločitve lastnice (lahko \`null\`) |
| \`decidedAt\` | čas odločitve lastnice (lahko \`null\`) |
| \`createdAt\` | čas oddaje naročila |

Polji \`status\` in \`userId\` stranka ne more nastaviti; strežnik ju ignorira.

## Pravila

### Želeni datum (\`requestedDate\`)

- Oblika \`YYYY-MM-DD\` in veljaven koledarski datum.
- Biti mora med današnjim dnem in istim dnem naslednjega koledarskega meseca,
  obe meji vključeni (npr. od 7. 12. do 7. 1.).
- Če isti dan v naslednjem mesecu ne obstaja (npr. 31. 1. → februar), je zadnji
  dovoljeni dan zadnji dan naslednjega meseca.
- "Danes" je koledarski dan v časovnem pasu Europe/Ljubljana.
- Končno preverjanje datuma izvede backend; napačen datum vrne napako 400.

### Količina (\`quantity\`)

- Celo število od ${MIN_QUANTITY} do ${MAX_QUANTITY}. Decimalna števila in vrednosti izven obsega vrnejo napako 400.

### Opomba (\`note\`)

- Neobvezna. Presledki na začetku in koncu se odstranijo, prazna opomba se shrani kot \`null\`.
- Največ ${MAX_NOTE_LENGTH} znakov.
- Model nima polja za naslov dostave, zato se pri \`DELIVERY\` naslov vpiše v opombo.

## Statusi

| Status | Pomen |
|---|---|
| \`PENDING\` | oddano, čaka na odločitev lastnice |
| \`APPROVED\` | lastnica je naročilo potrdila |
| \`REJECTED\` | lastnica je naročilo zavrnila (razlog v \`decisionReason\`) |

## Napake API-ja

Napake vrnejo JSON \`{ "message": "..." }\` v slovenščini:
400 neveljavni podatki, 401 uporabnik ni prijavljen, 500 napaka strežnika.
`;

export function registerFlowerOrderModelResource(server: McpServer): void {
  server.registerResource(
    "flower-order-model",
    FLOWER_ORDER_MODEL_URI,
    {
      title: "Model naročila cvetja",
      description:
        "Polja naročila šopka ali aranžmaja, dovoljene vrednosti, pravila za datum, količino in opombo ter statusi.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: FLOWER_ORDER_MODEL_MARKDOWN,
        },
      ],
    })
  );
}
