import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import {
  getMaxRequestedDate,
  getTodayInLjubljana,
} from "../src/utils/flowerOrderDate.js";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  flowerOrder: { findMany: vi.fn(), create: vi.fn() },
}));

vi.mock("../src/config/prisma.js", () => ({ default: prismaMock }));

// Seje v testih hranimo v pomnilniku namesto v PostgreSQL
vi.mock("connect-pg-simple", async () => {
  const session = await import("express-session");
  return { default: () => session.default.MemoryStore };
});

import app from "../src/server.js";

const USER_ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";
const OTHER_USER_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

// Datumi so relativni na današnji dan v Ljubljani, nikoli fiksni
function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year!, month! - 1, day! + days));
  return result.toISOString().slice(0, 10);
}

const today = getTodayInLjubljana();
const maxDate = getMaxRequestedDate(today);

function validOrder(overrides: Record<string, unknown> = {}) {
  return {
    type: "BOUQUET",
    size: "MEDIUM",
    quantity: 2,
    fulfillmentMethod: "PICKUP",
    requestedDate: addDays(today, 3),
    note: "Bele vrtnice, brez lilij.",
    ...overrides,
  };
}

async function loginAgent() {
  prismaMock.user.findUnique.mockResolvedValueOnce({
    id: USER_ID,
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

type CreateArgs = { data: Record<string, unknown> };

describe("Naročila šopkov", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.flowerOrder.findMany.mockResolvedValue([]);
    // Mock baze vrne shranjeno naročilo, kot bi ga vrnila Prisma
    prismaMock.flowerOrder.create.mockImplementation(({ data }: CreateArgs) =>
      Promise.resolve({
        id: "6f1c2b3a-4d5e-4f60-8a1b-2c3d4e5f6a7b",
        type: data.type,
        size: data.size,
        quantity: data.quantity,
        fulfillmentMethod: data.fulfillmentMethod,
        requestedDate: data.requestedDate,
        note: data.note,
        status: "PENDING",
        createdAt: new Date(),
      })
    );
  });

  describe("brez prijave", () => {
    it("GET vrne 401 in ne bere iz baze", async () => {
      const res = await request(app).get("/api/flower-orders");

      expect(res.status).toBe(401);
      expect(res.body.message).toBe("Za dostop se moraš prijaviti.");
      expect(prismaMock.flowerOrder.findMany).not.toHaveBeenCalled();
    });

    it("POST vrne 401 in naročila ne shrani", async () => {
      const res = await request(app).post("/api/flower-orders").send(validOrder());

      expect(res.status).toBe(401);
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/flower-orders: uspešna oddaja", () => {
    it("shrani veljavno naročilo in vrne 201 s statusom PENDING", async () => {
      const agent = await loginAgent();
      const order = validOrder();

      const res = await agent.post("/api/flower-orders").send(order);

      expect(res.status).toBe(201);
      expect(res.body.message).toBe("Naročilo je bilo uspešno oddano.");
      expect(res.body.order).toMatchObject({
        type: "BOUQUET",
        size: "MEDIUM",
        quantity: 2,
        fulfillmentMethod: "PICKUP",
        requestedDate: `${order.requestedDate}T00:00:00.000Z`,
        note: "Bele vrtnice, brez lilij.",
        status: "PENDING",
      });
      expect(res.body.order).not.toHaveProperty("passwordHash");
      expect(res.body.order).not.toHaveProperty("userId");

      expect(prismaMock.flowerOrder.create).toHaveBeenCalledTimes(1);
      const args = prismaMock.flowerOrder.create.mock.calls[0]![0] as CreateArgs;
      expect(args.data).toEqual({
        type: "BOUQUET",
        size: "MEDIUM",
        quantity: 2,
        fulfillmentMethod: "PICKUP",
        requestedDate: new Date(`${order.requestedDate}T00:00:00.000Z`),
        note: "Bele vrtnice, brez lilij.",
        userId: USER_ID,
      });
    });

    it("ignorira status, userId in druga dodatna polja iz telesa", async () => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(
        validOrder({
          status: "APPROVED",
          userId: OTHER_USER_ID,
          decisionReason: "Potrjeno",
          id: "ponarejen-id",
        })
      );

      expect(res.status).toBe(201);
      const args = prismaMock.flowerOrder.create.mock.calls[0]![0] as CreateArgs;
      expect(args.data.userId).toBe(USER_ID);
      expect(args.data).not.toHaveProperty("status");
      expect(args.data).not.toHaveProperty("decisionReason");
      expect(args.data).not.toHaveProperty("id");
      expect(res.body.order.status).toBe("PENDING");
    });
  });

  describe("POST /api/flower-orders: želeni datum", () => {
    it("sprejme današnji datum (spodnja meja)", async () => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ requestedDate: today }));

      expect(res.status).toBe(201);
    });

    it("sprejme isti dan naslednjega meseca (zgornja meja)", async () => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ requestedDate: maxDate }));

      expect(res.status).toBe(201);
    });

    it.each([
      ["včerajšnji datum", () => addDays(today, -1)],
      ["dan po zgornji meji", () => addDays(maxDate, 1)],
    ])("zavrne %s", async (_label, getDate) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ requestedDate: getDate() }));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(
        "Želeni datum mora biti med danes in istim dnem naslednjega meseca."
      );
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });

    it.each([
      ["neobstoječ datum", "2026-02-30"],
      ["besedilo", "jutri"],
      ["napačna oblika", "7. 12. 2026"],
      ["število", 20261207],
      ["manjkajoč datum", undefined],
    ])("zavrne neveljaven datum: %s", async (_label, requestedDate) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ requestedDate }));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Vnesi veljaven želeni datum.");
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/flower-orders: količina", () => {
    it.each([1, 50])("sprejme mejno količino %d", async (quantity) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ quantity }));

      expect(res.status).toBe(201);
      expect(res.body.order.quantity).toBe(quantity);
    });

    it.each([
      ["0", 0],
      ["51", 51],
      ["-1", -1],
      ["1.5", 1.5],
      ['niz "2"', "2"],
      ["null", null],
      ["manjkajoča količina", undefined],
    ])("zavrne količino: %s", async (_label, quantity) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ quantity }));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Količina mora biti celo število od 1 do 50.");
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/flower-orders: vrsta, velikost in način izvedbe", () => {
    it.each([
      ["type", "ROSE", "Izberi vrsto izdelka (šopek ali aranžma)."],
      ["type", undefined, "Izberi vrsto izdelka (šopek ali aranžma)."],
      ["type", "bouquet", "Izberi vrsto izdelka (šopek ali aranžma)."],
      ["size", "XL", "Izberi velikost (majhna, srednja ali velika)."],
      ["size", undefined, "Izberi velikost (majhna, srednja ali velika)."],
      ["fulfillmentMethod", "COURIER", "Izberi način izvedbe (prevzem ali dostava)."],
      ["fulfillmentMethod", undefined, "Izberi način izvedbe (prevzem ali dostava)."],
    ])("zavrne %s = %j", async (field, value, message) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ [field]: value }));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(message);
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });

    it.each([
      ["ARRANGEMENT", "LARGE", "DELIVERY"],
      ["BOUQUET", "SMALL", "PICKUP"],
    ])("sprejme kombinacijo %s, %s, %s", async (type, size, fulfillmentMethod) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ type, size, fulfillmentMethod }));

      expect(res.status).toBe(201);
    });

    it("zavrne telo, ki ni objekt", async () => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send([validOrder()]);

      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Neveljavni podatki naročila.");
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/flower-orders: opomba", () => {
    const noteMessage = "Opomba mora biti besedilo z največ 500 znaki.";

    it("sprejme opombo s točno 500 znaki", async () => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ note: "a".repeat(500) }));

      expect(res.status).toBe(201);
    });

    it("zavrne opombo s 501 znakom", async () => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ note: "a".repeat(501) }));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(noteMessage);
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });

    it.each([123, true, { besedilo: "a" }])("zavrne opombo, ki ni niz: %j", async (note) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ note }));

      expect(res.status).toBe(400);
      expect(res.body.message).toBe(noteMessage);
      expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled();
    });

    it.each([
      ["prazen niz", ""],
      ["samo presledki", "   "],
      ["null", null],
    ])("opombo (%s) shrani kot null", async (_label, note) => {
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder({ note }));

      expect(res.status).toBe(201);
      const args = prismaMock.flowerOrder.create.mock.calls[0]![0] as CreateArgs;
      expect(args.data.note).toBeNull();
    });

    it("odstrani presledke na začetku in koncu opombe", async () => {
      const agent = await loginAgent();

      await agent.post("/api/flower-orders").send(validOrder({ note: "  rdeče vrtnice  " }));

      const args = prismaMock.flowerOrder.create.mock.calls[0]![0] as CreateArgs;
      expect(args.data.note).toBe("rdeče vrtnice");
    });

    it("sprejme dostavo brez opombe (opomba ostane neobvezna)", async () => {
      const agent = await loginAgent();
      const order = validOrder({ fulfillmentMethod: "DELIVERY" });
      delete (order as Record<string, unknown>).note;

      const res = await agent.post("/api/flower-orders").send(order);

      expect(res.status).toBe(201);
      const args = prismaMock.flowerOrder.create.mock.calls[0]![0] as CreateArgs;
      expect(args.data.note).toBeNull();
    });
  });

  describe("GET /api/flower-orders", () => {
    it("vrne 200 in naročila prijavljenega uporabnika, od najnovejšega", async () => {
      const storedOrders = [
        {
          id: "b",
          type: "ARRANGEMENT",
          size: "LARGE",
          quantity: 1,
          fulfillmentMethod: "DELIVERY",
          requestedDate: new Date(`${addDays(today, 5)}T00:00:00.000Z`),
          note: null,
          status: "PENDING",
          createdAt: new Date(),
        },
        {
          id: "a",
          type: "BOUQUET",
          size: "SMALL",
          quantity: 3,
          fulfillmentMethod: "PICKUP",
          requestedDate: new Date(`${addDays(today, 2)}T00:00:00.000Z`),
          note: "Za rojstni dan",
          status: "APPROVED",
          createdAt: new Date(Date.now() - 86400000),
        },
      ];
      prismaMock.flowerOrder.findMany.mockResolvedValue(storedOrders);
      const agent = await loginAgent();

      const res = await agent.get("/api/flower-orders");

      expect(res.status).toBe(200);
      expect(res.body.orders).toHaveLength(2);
      expect(res.body.orders[0]).toMatchObject({ id: "b", type: "ARRANGEMENT", status: "PENDING" });
      expect(res.body.orders[0]).not.toHaveProperty("passwordHash");

      expect(prismaMock.flowerOrder.findMany).toHaveBeenCalledTimes(1);
      const args = prismaMock.flowerOrder.findMany.mock.calls[0]![0];
      expect(args.where).toEqual({ userId: USER_ID });
      expect(args.orderBy).toEqual({ createdAt: "desc" });
      expect(args.select).not.toHaveProperty("userId");
    });

    it("vrne status, razlog zavrnitve in čas odločitve", async () => {
      const decidedAt = new Date(Date.now() - 3600000);
      prismaMock.flowerOrder.findMany.mockResolvedValue([
        {
          id: "c",
          type: "BOUQUET",
          size: "SMALL",
          quantity: 1,
          fulfillmentMethod: "PICKUP",
          requestedDate: new Date(Date.now() + 2 * 86400000),
          note: null,
          status: "REJECTED",
          decisionReason: "Na želeni datum nimamo prostih kapacitet.",
          decidedAt,
          createdAt: new Date(Date.now() - 86400000),
        },
      ]);
      const agent = await loginAgent();

      const res = await agent.get("/api/flower-orders");

      expect(res.status).toBe(200);
      expect(res.body.orders[0]).toMatchObject({
        status: "REJECTED",
        decisionReason: "Na želeni datum nimamo prostih kapacitet.",
        decidedAt: decidedAt.toISOString(),
      });
      const args = prismaMock.flowerOrder.findMany.mock.calls[0]![0];
      expect(args.select).toMatchObject({ decisionReason: true, decidedAt: true });
    });

    it("vrne prazen seznam, ko uporabnik nima naročil", async () => {
      const agent = await loginAgent();

      const res = await agent.get("/api/flower-orders");

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ orders: [] });
    });
  });

  describe("napaka baze", () => {
    it("POST vrne 500, če shranjevanje ne uspe", async () => {
      prismaMock.flowerOrder.create.mockRejectedValue(new Error("DB napaka"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      const agent = await loginAgent();

      const res = await agent.post("/api/flower-orders").send(validOrder());

      expect(res.status).toBe(500);
      expect(res.body.message).toBe("Pri oddaji naročila je prišlo do napake.");
    });

    it("GET vrne 500, če branje ne uspe", async () => {
      prismaMock.flowerOrder.findMany.mockRejectedValue(new Error("DB napaka"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      const agent = await loginAgent();

      const res = await agent.get("/api/flower-orders");

      expect(res.status).toBe(500);
      expect(res.body.message).toBe("Pri pridobivanju naročil je prišlo do napake.");
    });
  });
});
