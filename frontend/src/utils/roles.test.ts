import { describe, it, expect } from "vitest";
import { canManageOrders } from "./roles";
import type { User, UserRole } from "../types";

function userWithRole(role: UserRole): User {
  return {
    id: "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b",
    firstName: "Ana",
    email: "ana@example.com",
    role,
  };
}

describe("canManageOrders", () => {
  it("dovoli upravljanje naročil lastnici", () => {
    expect(canManageOrders(userWithRole("OWNER"))).toBe(true);
  });

  it.each<UserRole>(["CUSTOMER", "ADMIN"])("ne dovoli upravljanja vlogi %s", (role) => {
    expect(canManageOrders(userWithRole(role))).toBe(false);
  });

  it("ne dovoli upravljanja neprijavljenemu uporabniku", () => {
    expect(canManageOrders(null)).toBe(false);
  });
});
