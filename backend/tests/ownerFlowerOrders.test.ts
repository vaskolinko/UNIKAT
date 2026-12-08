import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import type { UserRole } from "@prisma/client";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  flowerOrder: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
}));

vi.mock("../src/config/prisma.js", () => ({ default: prismaMock }));

// Seje v testih hranimo v pomnilniku namesto v PostgreSQL
vi.mock("connect-pg-simple", async () => {
  const session = await import("express-session");
  return { default: () => session.default.MemoryStore };
});

import app from "../src/server.js";

const BASE_URL = "/api/owner/flower-orders";
const OWNER_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const ORDER_ID = "6f1c2b3a-4d5e-4f60-8a1b-2c3d4e5f6a7b";
const DAY_MS = 86400000;

type UpdateManyArgs = {
  where: Record<string, unknown>;
  data: { status: string; decidedAt: unknown; decisionReason: string | null };
};

type FindManyArgs = {
  where: Record<string, unknown>;
  orderBy: Record<string, unknown>;
  select: Record<string, unknown>;
};

// Datumi so relativni na današnji dan, nikoli fiksni
function storedOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    type: "BOUQUET",
    size: "MEDIUM",
    quantity: 2,
    fulfillmentMethod: "DELIVERY",
    requestedDate: new Date(Date.now() + 5 * DAY_MS),
    note: "Bele vrtnice. Dostava: Slovenska cesta 1, Ljubljana",
    status: "PENDING",
    decisionReason: null,
    decidedAt: null,
    createdAt: new Date(Date.now() - DAY_MS),
    user: { firstName: "Ana", lastName: "Novak" },
    ...overrides,
  };
}

// Prijava prek prave poti /api/auth/login. Nato requireRole pri vsaki
// zahtevi znova bere vlogo iz baze, zato nastavimo še ta odgovor.
async function loginAgent(role: UserRole) {
  prismaMock.user.findUnique.mockResolvedValueOnce({
    id: OWNER_ID,
    firstName: "Maja",
    lastName: "Kovač",
    email: "maja@example.com",
    role,
    passwordHash: await bcrypt.hash("VarnoGeslo123", 4),
  });

  const agent = request.agent(app);
  await agent
    .post("/api/auth/login")
    .send({ email: "maja@example.com", password: "VarnoGeslo123" })
    .expect(200);

  prismaMock.user.findUnique.mockResolvedValue({ id: OWNER_ID, role });
  return agent;
}

function lastUpdateManyArgs(): UpdateManyArgs {
  return prismaMock.flowerOrder.updateMany.mock.calls[0]![0] as UpdateManyArgs;
}

describe("Upravljanje naročil šopkov (lastnica)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockReset();
    prismaMock.flowerOrder.findMany.mockResolvedValue([]);
    prismaMock.flowerOrder.updateMany.mockResolvedValue({ count: 1 });
    // Mock vrne naročilo s statusom, ki ga je nastavila zadnja posodobitev
    prismaMock.flowerOrder.findUnique.mockImplementation(() => {
      const call = prismaMock.flowerOrder.updateMany.mock.calls[0];
      if (!call) {
        return Promise.resolve(storedOrder());
      }
      const { data } = call[0] as UpdateManyArgs;
      return Promise.resolve(storedOrder({ ...data }));
    });
  });

  describe("dostop", () => {
    const routes = [
      { name: "GET seznam", send: (agent: ReturnType<typeof request.agent> | ReturnType<typeof request>) => agent.get(BASE_URL) },
      {
        name: "PATCH odločitev",
        send: (agent: ReturnType<typeof request.agent> | ReturnType<typeof request>) =>
          agent.patch(`${BASE_URL}/${ORDER_ID}/decision`).send({ decision: "APPROVED" }),
      },
    ];

    it.each(routes)("$name brez prijave vrne 401", async ({ send }) => {
      const res = await send(request(app));

      expect(res.status).toBe(401);
      expect(res.body.message).toBe("Za dostop se moraš prijaviti.");
      expect(prismaMock.flowerOrder.findMany).not.toHaveBeenCalled();
      expect(prismaMock.flowerOrder.updateMany).not.toHaveBeenCalled();
    });

    it.each(
      routes.flatMap((route) =>
        (["CUSTOMER", "ADMIN"] as const).map((role) => ({ ...route, role }))
      )
    )("$name z vlogo $role vrne 403", async ({ send, role }) => {
      const agent = await loginAgent(role);

      const res = await send(agent);

      expect(res.status).toBe(403);
      expect(res.body.message).toBe("Za to dejanje nimaš pravic.");
      expect(prismaMock.flowerOrder.findMany).not.toHaveBeenCalled();
      expect(prismaMock.flowerOrder.updateMany).not.toHaveBeenCalled();
    });

    it.each(routes)("$name z vlogo OWNER uspe", async ({ send }) => {
      const agent = await loginAgent("OWNER");

      const res = await send(agent);

      expect(res.status).toBe(200);
    });
  });

  describe("GET /api/owner/flower-orders", () => {
    it("vrne vsa naročila od najnovejšega z imenom in priimkom stranke", async () => {
      prismaMock.flowerOrder.findMany.mockResolvedValue([
        storedOrder({ id: "b", createdAt: new Date() }),
        storedOrder({ id: "a", status: "APPROVED", decidedAt: new Date() }),
      ]);
      const agent = await loginAgent("OWNER");

      const res = await agent.get(BASE_URL);

      expect(res.status).toBe(200);
      expect(res.body.orders).toHaveLength(2);
      expect(res.body.orders[0]).toMatchObject({
        id: "b",
        type: "BOUQUET",
        size: "MEDIUM",
        quantity: 2,
        fulfillmentMethod: "DELIVERY",
        note: "Bele vrtnice. Dostava: Slovenska cesta 1, Ljubljana",
        status: "PENDING",
        user: { firstName: "Ana", lastName: "Novak" },
      });

      expect(prismaMock.flowerOrder.findMany).toHaveBeenCalledTimes(1);
      const args = prismaMock.flowerOrder.findMany.mock.calls[0]![0] as FindManyArgs;
      expect(args.where).toEqual({});
      expect(args.orderBy).toEqual({ createdAt: "desc" });
      expect(args.select).toMatchObject({
        decisionReason: true,
        decidedAt: true,
        user: { select: { firstName: true, lastName: true } },
      });
    });

    it("ne izbere gesla, e-pošte ali userId stranke", async () => {
      const agent = await loginAgent("OWNER");

      await agent.get(BASE_URL);

      const { select } = prismaMock.flowerOrder.findMany.mock.calls[0]![0] as FindManyArgs;
      expect(select).not.toHaveProperty("userId");
      expect(select).not.toHaveProperty("passwordHash");
      expect(select.user).toEqual({ select: { firstName: true, lastName: true } });
    });

    it.each(["PENDING", "APPROVED", "REJECTED"])(
      "filtrira po statusu %s",
      async (status) => {
        const agent = await loginAgent("OWNER");

        const res = await agent.get(BASE_URL).query({ status });

        expect(res.status).toBe(200);
        const args = prismaMock.flowerOrder.findMany.mock.calls[0]![0] as FindManyArgs;
        expect(args.where).toEqual({ status });
      }
    );

    it("prazen status pomeni vsa naročila", async () => {
      const agent = await loginAgent("OWNER");

      const res = await agent.get(`${BASE_URL}?status=`);

      expect(res.status).toBe(200);
      const args = prismaMock.flowerOrder.findMany.mock.calls[0]![0] as FindManyArgs;
      expect(args.where).toEqual({});
    });

    it.each([
      ["neznan status", "?status=DONE"],
      ["male črke", "?status=pending"],
      ["ponovljen parameter", "?status=PENDING&status=APPROVED"],
    ])("zavrne %s z 400", async (_name, query) => {
      const agent = await loginAgent("OWNER");

      const res = await agent.get(`${BASE_URL}${query}`);

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        "Neveljaven status. Dovoljeni so PENDING, APPROVED in REJECTED."
      );
      expect(prismaMock.flowerOrder.findMany).not.toHaveBeenCalled();
    });

    it("vrne prazen seznam, ko naročil ni", async () => {
      const agent = await loginAgent("OWNER");

      const res = await agent.get(BASE_URL);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ orders: [] });
    });

    it("ob napaki baze vrne 500", async () => {
      prismaMock.flowerOrder.findMany.mockRejectedValue(new Error("DB napaka"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      const agent = await loginAgent("OWNER");

      const res = await agent.get(BASE_URL);

      expect(res.status).toBe(500);
      expect(res.body.message).toBe("Pri pridobivanju naročil je prišlo do napake.");
    });
  });

  describe("PATCH /api/owner/flower-orders/:id/decision: uspešna odločitev", () => {
    const url = `${BASE_URL}/${ORDER_ID}/decision`;

    it("potrdi naročilo PENDING in shrani čas odločitve", async () => {
      const agent = await loginAgent("OWNER");
      const before = Date.now();

      const res = await agent.patch(url).send({ decision: "APPROVED" });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Naročilo je potrjeno.");
      expect(res.body.order).toMatchObject({
        id: ORDER_ID,
        status: "APPROVED",
        decisionReason: null,
        user: { firstName: "Ana", lastName: "Novak" },
      });
      expect(res.body.order).not.toHaveProperty("passwordHash");

      expect(prismaMock.flowerOrder.updateMany).toHaveBeenCalledTimes(1);
      const args = lastUpdateManyArgs();
      expect(args.where).toEqual({ id: ORDER_ID, status: "PENDING" });
      expect(args.data.status).toBe("APPROVED");
      expect(args.data.decisionReason).toBeNull();
      expect(args.data.decidedAt).toBeInstanceOf(Date);
      expect((args.data.decidedAt as Date).getTime()).toBeGreaterThanOrEqual(before);
    });

    it("pri potrditvi razloga ne shrani", async () => {
      const agent = await loginAgent("OWNER");

      const res = await agent
        .patch(url)
        .send({ decision: "APPROVED", reason: "Ta razlog se ne shrani." });

      expect(res.status).toBe(200);
      expect(lastUpdateManyArgs().data.decisionReason).toBeNull();
    });

    it("zavrne naročilo z razlogom po trim()", async () => {
      const agent = await loginAgent("OWNER");

      const res = await agent
        .patch(url)
        .send({ decision: "REJECTED", reason: "  Na želeni datum nimamo prostih kapacitet.  " });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Naročilo je zavrnjeno.");
      expect(res.body.order).toMatchObject({
        status: "REJECTED",
        decisionReason: "Na želeni datum nimamo prostih kapacitet.",
      });

      const args = lastUpdateManyArgs();
      expect(args.data.status).toBe("REJECTED");
      expect(args.data.decisionReason).toBe("Na želeni datum nimamo prostih kapacitet.");
      expect(args.data.decidedAt).toBeInstanceOf(Date);
    });

    it.each([
      ["brez razloga", {}],
      ["z razlogom null", { reason: null }],
      ["s praznim razlogom", { reason: "   " }],
    ])("zavrne naročilo %s in shrani razlog null", async (_name, extra) => {
      const agent = await loginAgent("OWNER");

      const res = await agent.patch(url).send({ decision: "REJECTED", ...extra });

      expect(res.status).toBe(200);
      expect(lastUpdateManyArgs().data.decisionReason).toBeNull();
    });

    it("sprejme razlog s točno 500 znaki", async () => {
      const agent = await loginAgent("OWNER");
      const reason = "a".repeat(500);

      const res = await agent.patch(url).send({ decision: "REJECTED", reason });

      expect(res.status).toBe(200);
      expect(lastUpdateManyArgs().data.decisionReason).toBe(reason);
    });

    it("ignorira status, decidedAt in userId iz telesa", async () => {
      const agent = await loginAgent("OWNER");

      const res = await agent.patch(url).send({
        decision: "APPROVED",
        status: "REJECTED",
        decidedAt: new Date(Date.now() - 30 * DAY_MS).toISOString(),
        userId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      });

      expect(res.status).toBe(200);
      const args = lastUpdateManyArgs();
      expect(Object.keys(args.data).sort()).toEqual(["decidedAt", "decisionReason", "status"]);
      expect(args.data.status).toBe("APPROVED");
      expect((args.data.decidedAt as Date).getTime()).toBeGreaterThan(Date.now() - DAY_MS);
      expect(args.where).toEqual({ id: ORDER_ID, status: "PENDING" });
    });
  });

  describe("PATCH /api/owner/flower-orders/:id/decision: validacija", () => {
    const url = `${BASE_URL}/${ORDER_ID}/decision`;
    const DECISION_MESSAGE = "Odločitev mora biti potrditev ali zavrnitev.";
    const REASON_MESSAGE = "Razlog mora biti besedilo z največ 500 znaki.";

    it.each([
      ["manjkajoča odločitev", {}, DECISION_MESSAGE],
      ["odločitev PENDING", { decision: "PENDING" }, DECISION_MESSAGE],
      ["odločitev z malimi črkami", { decision: "approve" }, DECISION_MESSAGE],
      ["odločitev, ki ni niz", { decision: true }, DECISION_MESSAGE],
      ["telo, ki je seznam", ["APPROVED"], "Neveljavni podatki odločitve."],
      ["razlog, ki je število", { decision: "REJECTED", reason: 123 }, REASON_MESSAGE],
      ["razlog, ki je objekt", { decision: "REJECTED", reason: {} }, REASON_MESSAGE],
      ["razlog s 501 znakom", { decision: "REJECTED", reason: "a".repeat(501) }, REASON_MESSAGE],
      ["predolg razlog pri potrditvi", { decision: "APPROVED", reason: "a".repeat(501) }, REASON_MESSAGE],
    ])("zavrne %s z 400 in ne piše v bazo", async (_name, body, message) => {
      const agent = await loginAgent("OWNER");

      const res = await agent.patch(url).send(body);

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(message);
      expect(prismaMock.flowerOrder.updateMany).not.toHaveBeenCalled();
    });
  });

  describe("PATCH /api/owner/flower-orders/:id/decision: neobstoječe in že odločeno naročilo", () => {
    it("vrne 404, če naročilo ne obstaja", async () => {
      prismaMock.flowerOrder.updateMany.mockResolvedValue({ count: 0 });
      prismaMock.flowerOrder.findUnique.mockResolvedValue(null);
      const agent = await loginAgent("OWNER");

      const res = await agent
        .patch(`${BASE_URL}/ne-obstaja/decision`)
        .send({ decision: "APPROVED" });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe("Naročilo ne obstaja.");
    });

    it.each(["APPROVED", "REJECTED"])(
      "vrne 409, če je naročilo že %s, in ga ne spremeni",
      async (status) => {
        prismaMock.flowerOrder.updateMany.mockResolvedValue({ count: 0 });
        prismaMock.flowerOrder.findUnique.mockResolvedValue({ status });
        const agent = await loginAgent("OWNER");

        const res = await agent
          .patch(`${BASE_URL}/${ORDER_ID}/decision`)
          .send({ decision: "REJECTED", reason: "Prepozno." });

        expect(res.status).toBe(409);
        expect(res.body.message).toBe(
          "O naročilu je že bilo odločeno. Odločitve ni mogoče spremeniti."
        );
        // Edino pisanje je pogojen updateMany, ki ni spremenil ničesar
        expect(prismaMock.flowerOrder.updateMany).toHaveBeenCalledTimes(1);
        expect(lastUpdateManyArgs().where).toEqual({ id: ORDER_ID, status: "PENDING" });
        expect(res.body).not.toHaveProperty("order");
      }
    );

    it("ob napaki baze vrne 500", async () => {
      prismaMock.flowerOrder.updateMany.mockRejectedValue(new Error("DB napaka"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      const agent = await loginAgent("OWNER");

      const res = await agent
        .patch(`${BASE_URL}/${ORDER_ID}/decision`)
        .send({ decision: "APPROVED" });

      expect(res.status).toBe(500);
      expect(res.body.message).toBe("Pri shranjevanju odločitve je prišlo do napake.");
    });
  });
});
