import { Router } from "express";
import { ReservationStatus, UserRole } from "@prisma/client";
import prisma from "../config/prisma.js";
import { requireAuth, requireRole } from "../middleware/authMiddleware.js";
import { isOneOf, isRecord } from "../utils/validation.js";

const router = Router();

export const MAX_REASON_LENGTH = 500;

// Do vseh poti v tej skupini ima dostop samo lastnica (spec 002, zahteva 1, ADR 0003)
router.use(requireAuth, requireRole(UserRole.OWNER));

// Polja naročila, ki jih vrnemo lastnici. Brez userId, e-pošte in gesla stranke.
const ownerFlowerOrderSelect = {
  id: true,
  type: true,
  size: true,
  quantity: true,
  fulfillmentMethod: true,
  requestedDate: true,
  note: true,
  status: true,
  decisionReason: true,
  decidedAt: true,
  createdAt: true,
  user: {
    select: {
      firstName: true,
      lastName: true,
    },
  },
} as const;

const ORDER_STATUSES = Object.values(ReservationStatus);

type FlowerOrderDecision = Exclude<ReservationStatus, "PENDING">;

const DECISIONS: readonly FlowerOrderDecision[] = [
  ReservationStatus.APPROVED,
  ReservationStatus.REJECTED,
];

const REASON_MESSAGE = `Razlog mora biti besedilo z največ ${MAX_REASON_LENGTH} znaki.`;

type ValidatedDecision = {
  decision: FlowerOrderDecision;
  reason: string | null;
};

type DecisionValidationResult =
  | { ok: true; data: ValidatedDecision }
  | { ok: false; message: string };

// Preveri telo zahtevka za odločitev. Vrne samo dovoljena polja.
// Razlog se preveri tudi pri potrditvi, shrani pa se samo pri zavrnitvi.
export function validateDecision(body: unknown): DecisionValidationResult {
  if (!isRecord(body)) {
    return { ok: false, message: "Neveljavni podatki odločitve." };
  }

  const { decision, reason } = body;

  if (!isOneOf(decision, DECISIONS)) {
    return { ok: false, message: "Odločitev mora biti potrditev ali zavrnitev." };
  }

  let normalizedReason: string | null = null;

  if (reason !== undefined && reason !== null) {
    if (typeof reason !== "string" || reason.trim().length > MAX_REASON_LENGTH) {
      return { ok: false, message: REASON_MESSAGE };
    }

    normalizedReason = reason.trim() || null;
  }

  return { ok: true, data: { decision, reason: normalizedReason } };
}

// GET /api/owner/flower-orders?status=PENDING - vsa naročila, od najnovejšega
router.get("/", async (req, res) => {
  const { status } = req.query;
  let where: { status?: ReservationStatus } = {};

  if (status !== undefined && status !== "") {
    if (!isOneOf(status, ORDER_STATUSES)) {
      return res.status(400).json({
        message: "Neveljaven status. Dovoljeni so PENDING, APPROVED in REJECTED.",
      });
    }

    where = { status };
  }

  try {
    const orders = await prisma.flowerOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: ownerFlowerOrderSelect,
    });

    return res.status(200).json({ orders });
  } catch (error) {
    console.error("Napaka pri pridobivanju naročil za lastnico:", error);

    return res.status(500).json({
      message: "Pri pridobivanju naročil je prišlo do napake.",
    });
  }
});

// PATCH /api/owner/flower-orders/:id/decision - potrditev ali zavrnitev naročila
router.patch("/:id/decision", async (req, res) => {
  const { id } = req.params;
  const validation = validateDecision(req.body);

  if (!validation.ok) {
    return res.status(400).json({ message: validation.message });
  }

  const { decision, reason } = validation.data;

  try {
    // Pogoj status: PENDING je v isti poizvedbi, zato dve sočasni
    // odločitvi ne moreta prepisati ena druge.
    const { count } = await prisma.flowerOrder.updateMany({
      where: { id, status: ReservationStatus.PENDING },
      data: {
        status: decision,
        decidedAt: new Date(),
        decisionReason: decision === ReservationStatus.REJECTED ? reason : null,
      },
    });

    if (count === 0) {
      const existing = await prisma.flowerOrder.findUnique({
        where: { id },
        select: { status: true },
      });

      if (!existing) {
        return res.status(404).json({ message: "Naročilo ne obstaja." });
      }

      return res.status(409).json({
        message: "O naročilu je že bilo odločeno. Odločitve ni mogoče spremeniti.",
      });
    }

    const order = await prisma.flowerOrder.findUnique({
      where: { id },
      select: ownerFlowerOrderSelect,
    });

    return res.status(200).json({
      message:
        decision === ReservationStatus.APPROVED
          ? "Naročilo je potrjeno."
          : "Naročilo je zavrnjeno.",
      order,
    });
  } catch (error) {
    console.error("Napaka pri shranjevanju odločitve:", error);

    return res.status(500).json({
      message: "Pri shranjevanju odločitve je prišlo do napake.",
    });
  }
});

export default router;
