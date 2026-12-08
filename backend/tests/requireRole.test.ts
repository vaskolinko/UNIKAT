import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Request, Response, NextFunction } from "express";
import type { UserRole } from "@prisma/client";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
}));

vi.mock("../src/config/prisma.js", () => ({ default: prismaMock }));

import { requireRole } from "../src/middleware/authMiddleware.js";

const USER_ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";

type FakeResponse = Response & {
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
};

function fakeRequest(userId?: string): Request {
  return { session: userId ? { userId } : {} } as unknown as Request;
}

function fakeResponse(): FakeResponse {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res as unknown as FakeResponse;
}

async function runMiddleware(allowedRoles: UserRole[], userId?: string) {
  const req = fakeRequest(userId);
  const res = fakeResponse();
  const next = vi.fn() as unknown as NextFunction & ReturnType<typeof vi.fn>;

  await requireRole(...allowedRoles)(req, res, next);

  return { res, next };
}

describe("requireRole", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("brez prijave vrne 401 in ne bere iz baze", async () => {
    const { res, next } = await runMiddleware(["OWNER"]);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ message: "Za dostop se moraš prijaviti." });
    expect(next).not.toHaveBeenCalled();
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("vrne 401, če uporabnik iz seje ne obstaja več", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const { res, next } = await runMiddleware(["OWNER"], USER_ID);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("vlogo prebere iz baze za uporabnika iz seje, brez gesla", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, role: "OWNER" });

    await runMiddleware(["OWNER"], USER_ID);

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: USER_ID },
      select: { id: true, role: true },
    });
  });

  it.each<UserRole>(["CUSTOMER", "ADMIN"])(
    "vlogi %s pri requireRole(OWNER) vrne 403",
    async (role) => {
      prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, role });

      const { res, next } = await runMiddleware(["OWNER"], USER_ID);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ message: "Za to dejanje nimaš pravic." });
      expect(next).not.toHaveBeenCalled();
    }
  );

  it("vlogo OWNER pri requireRole(OWNER) spusti naprej", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, role: "OWNER" });

    const { res, next } = await runMiddleware(["OWNER"], USER_ID);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });

  it.each<UserRole>(["OWNER", "ADMIN"])(
    "requireRole(OWNER, ADMIN) spusti vlogo %s",
    async (role) => {
      prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, role });

      const { res, next } = await runMiddleware(["OWNER", "ADMIN"], USER_ID);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    }
  );

  it("requireRole(ADMIN) zavrne vlogo OWNER", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID, role: "OWNER" });

    const { res, next } = await runMiddleware(["ADMIN"], USER_ID);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("ob napaki baze vrne 500", async () => {
    prismaMock.user.findUnique.mockRejectedValue(new Error("DB napaka"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { res, next } = await runMiddleware(["OWNER"], USER_ID);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      message: "Pri preverjanju pravic je prišlo do napake.",
    });
    expect(next).not.toHaveBeenCalled();
  });
});
