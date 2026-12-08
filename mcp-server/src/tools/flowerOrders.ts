import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { UnikatApiClient } from "../apiClient.js";
import { apiResultToTool, errorResult, okResult } from "../toolResult.js";

// Dovoljene vrednosti ustrezajo enumom v backend/prisma/schema.prisma
// in validaciji v backend/src/routes/flowerOrders.ts.
export const FLOWER_ORDER_TYPES = ["BOUQUET", "ARRANGEMENT"] as const;
export const FLOWER_ORDER_SIZES = ["SMALL", "MEDIUM", "LARGE"] as const;
export const FULFILLMENT_METHODS = ["PICKUP", "DELIVERY"] as const;
export const ORDER_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;
export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 50;
export const MAX_NOTE_LENGTH = 500;

const FLOWER_ORDERS_PATH = "/api/flower-orders";

type FlowerOrder = { status?: unknown } & Record<string, unknown>;

function extractOrders(data: unknown): FlowerOrder[] | null {
  if (typeof data !== "object" || data === null || !("orders" in data)) {
    return null;
  }

  return Array.isArray(data.orders) ? (data.orders as FlowerOrder[]) : null;
}

export function registerFlowerOrderTools(server: McpServer, api: UnikatApiClient): void {
  server.registerTool(
    "list_flower_orders",
    {
      title: "Seznam naročil cvetja",
      description:
        "Vrne naročila šopkov in aranžmajev prijavljenega uporabnika (agenta), od najnovejšega. " +
        "Neobvezen argument status filtrira naročila po statusu. Samo branje.",
      inputSchema: {
        status: z
          .enum(ORDER_STATUSES)
          .optional()
          .describe("Filter po statusu: PENDING (v obdelavi), APPROVED (potrjeno), REJECTED (zavrnjeno)."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ status }) => {
      const result = await api.get(FLOWER_ORDERS_PATH);

      if (!result.ok) {
        return apiResultToTool(result);
      }

      const orders = extractOrders(result.data);

      if (!orders) {
        return errorResult("Backend je vrnil nepričakovan odgovor brez seznama naročil.");
      }

      // Backend filtra po statusu ne podpira, zato filtriramo tukaj.
      const filtered = status ? orders.filter((order) => order.status === status) : orders;

      return okResult({ count: filtered.length, orders: filtered });
    }
  );

  server.registerTool(
    "create_flower_order",
    {
      title: "Oddaja naročila cvetja",
      description:
        "Odda novo naročilo šopka ali aranžmaja v imenu prijavljenega uporabnika (agenta). " +
        "Naročilo dobi status PENDING. Želeni datum mora biti med današnjim dnem in istim dnem " +
        "naslednjega koledarskega meseca (čas Europe/Ljubljana); to končno preveri backend. " +
        "Pri dostavi vpiši naslov v opombo. Za podrobnosti preberi vir unikat://docs/flower-order-model.",
      inputSchema: {
        type: z
          .enum(FLOWER_ORDER_TYPES)
          .describe("Vrsta izdelka: BOUQUET (šopek) ali ARRANGEMENT (aranžma)."),
        size: z
          .enum(FLOWER_ORDER_SIZES)
          .describe("Velikost: SMALL (majhna), MEDIUM (srednja) ali LARGE (velika)."),
        quantity: z
          .number()
          .int("Količina mora biti celo število.")
          .min(MIN_QUANTITY, `Količina mora biti vsaj ${MIN_QUANTITY}.`)
          .max(MAX_QUANTITY, `Količina je lahko največ ${MAX_QUANTITY}.`)
          .describe(`Količina, celo število od ${MIN_QUANTITY} do ${MAX_QUANTITY}.`),
        fulfillmentMethod: z
          .enum(FULFILLMENT_METHODS)
          .describe("Način izvedbe: PICKUP (prevzem) ali DELIVERY (dostava)."),
        requestedDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Datum mora biti v obliki YYYY-MM-DD.")
          .describe("Želeni datum prevzema ali dostave v obliki YYYY-MM-DD."),
        note: z
          .string()
          .trim()
          .max(MAX_NOTE_LENGTH, `Opomba je lahko dolga največ ${MAX_NOTE_LENGTH} znakov.`)
          .optional()
          .describe(`Neobvezna opomba, največ ${MAX_NOTE_LENGTH} znakov. Pri dostavi vsebuje naslov.`),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ type, size, quantity, fulfillmentMethod, requestedDate, note }) => {
      const result = await api.post(FLOWER_ORDERS_PATH, {
        type,
        size,
        quantity,
        fulfillmentMethod,
        requestedDate,
        ...(note ? { note } : {}),
      });

      return apiResultToTool(result);
    }
  );
}
