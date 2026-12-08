import type { User } from "../types";

// Upravljanje naročil je samo za lastnico (spec 002, ADR 0003).
// Služi prikazu v vmesniku. Pravice preverja strežnik.
export function canManageOrders(user: User | null): boolean {
  return user?.role === "OWNER";
}
