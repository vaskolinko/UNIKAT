import { Router } from "express";
import {
  FlowerOrderSize,
  FlowerOrderType,
  FulfillmentMethod,
} from "@prisma/client";
import prisma from "../config/prisma.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  isRequestedDateInRange,
  isValidDateString,
} from "../utils/flowerOrderDate.js";

const router = Router();

export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 50;
export const MAX_NOTE_LENGTH = 500;

// Polja naročila, ki jih vrnemo frontendu
const flowerOrderSelect = {
  id: true,
  type: true,
  size: true,
  quantity: true,
  fulfillmentMethod: true,
  requestedDate: true,
  note: true,
  status: true,
  createdAt: true,
} as const;

const NOT_LOGGED_IN_MESSAGE = "Za dostop se moraš prijaviti.";

const FLOWER_ORDER_TYPES = Object.values(FlowerOrderType);
const FLOWER_ORDER_SIZES = Object.values(FlowerOrderSize);
const FULFILLMENT_METHODS = Object.values(FulfillmentMethod);

type ValidatedFlowerOrder = {
  type: FlowerOrderType;
  size: FlowerOrderSize;
  quantity: number;
  fulfillmentMethod: FulfillmentMethod;
  requestedDate: string;
  note: string | null;
};

type ValidationResult =
  | { ok: true; data: ValidatedFlowerOrder }
  | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

// Preveri telo zahtevka in vrne samo dovoljena polja.
// Polja, kot sta status in userId, se ne prenesejo naprej.
function validateFlowerOrder(body: unknown): ValidationResult {
  if (!isRecord(body)) {
    return { ok: false, message: "Neveljavni podatki naročila." };
  }

  const { type, size, quantity, fulfillmentMethod, requestedDate, note } = body;

  if (!isOneOf(type, FLOWER_ORDER_TYPES)) {
    return { ok: false, message: "Izberi vrsto izdelka (šopek ali aranžma)." };
  }

  if (!isOneOf(size, FLOWER_ORDER_SIZES)) {
    return { ok: false, message: "Izberi velikost (majhna, srednja ali velika)." };
  }

  if (
    typeof quantity !== "number" ||
    !Number.isInteger(quantity) ||
    quantity < MIN_QUANTITY ||
    quantity > MAX_QUANTITY
  ) {
    return {
      ok: false,
      message: `Količina mora biti celo število od ${MIN_QUANTITY} do ${MAX_QUANTITY}.`,
    };
  }

  if (!isOneOf(fulfillmentMethod, FULFILLMENT_METHODS)) {
    return { ok: false, message: "Izberi način izvedbe (prevzem ali dostava)." };
  }

  if (!isValidDateString(requestedDate)) {
    return { ok: false, message: "Vnesi veljaven želeni datum." };
  }

  if (!isRequestedDateInRange(requestedDate)) {
    return {
      ok: false,
      message: "Želeni datum mora biti med danes in istim dnem naslednjega meseca.",
    };
  }

  let normalizedNote: string | null = null;

  if (note !== undefined && note !== null) {
    if (typeof note !== "string" || note.trim().length > MAX_NOTE_LENGTH) {
      return {
        ok: false,
        message: `Opomba mora biti besedilo z največ ${MAX_NOTE_LENGTH} znaki.`,
      };
    }

    normalizedNote = note.trim() || null;
  }

  return {
    ok: true,
    data: {
      type,
      size,
      quantity,
      fulfillmentMethod,
      requestedDate,
      note: normalizedNote,
    },
  };
}

// GET /api/flower-orders - naročila prijavljenega uporabnika, od najnovejšega
router.get("/", requireAuth, async (req, res) => {
  // requireAuth to že preveri. Brez userId bi Prisma filter izpustila
  // in vrnila naročila vseh uporabnikov, zato preverimo še enkrat.
  const userId = req.session.userId;

  if (!userId) {
    return res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE });
  }

  try {
    const orders = await prisma.flowerOrder.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: flowerOrderSelect,
    });

    return res.status(200).json({ orders });
  } catch (error) {
    console.error("Napaka pri pridobivanju naročil:", error);

    return res.status(500).json({
      message: "Pri pridobivanju naročil je prišlo do napake.",
    });
  }
});

// POST /api/flower-orders - oddaja novega naročila
router.post("/", requireAuth, async (req, res) => {
  const userId = req.session.userId;

  if (!userId) {
    return res.status(401).json({ message: NOT_LOGGED_IN_MESSAGE });
  }

  const validation = validateFlowerOrder(req.body);

  if (!validation.ok) {
    return res.status(400).json({ message: validation.message });
  }

  const { requestedDate, ...orderData } = validation.data;

  try {
    // Status ni nastavljen: baza ga privzeto nastavi na PENDING.
    const order = await prisma.flowerOrder.create({
      data: {
        ...orderData,
        requestedDate: new Date(`${requestedDate}T00:00:00.000Z`),
        userId,
      },
      select: flowerOrderSelect,
    });

    return res.status(201).json({
      message: "Naročilo je bilo uspešno oddano.",
      order,
    });
  } catch (error) {
    console.error("Napaka pri oddaji naročila:", error);

    return res.status(500).json({
      message: "Pri oddaji naročila je prišlo do napake.",
    });
  }
});

export default router;
