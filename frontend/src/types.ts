// Vrednosti ustrezajo enumu UserRole v backend/prisma/schema.prisma
export type UserRole = "CUSTOMER" | "OWNER" | "ADMIN";

export type User = {
  id: string;
  firstName: string;
  lastName?: string;
  email: string;
  role: UserRole;
};

// Vrednosti ustrezajo enumom v backend/prisma/schema.prisma
export type FlowerOrderType = "BOUQUET" | "ARRANGEMENT";
export type FlowerOrderSize = "SMALL" | "MEDIUM" | "LARGE";
export type FulfillmentMethod = "PICKUP" | "DELIVERY";
export type OrderStatus = "PENDING" | "APPROVED" | "REJECTED";

// Naročilo, kot ga vrne API (GET in POST /api/flower-orders)
export type FlowerOrder = {
  id: string;
  type: FlowerOrderType;
  size: FlowerOrderSize;
  quantity: number;
  fulfillmentMethod: FulfillmentMethod;
  requestedDate: string; // ISO niz, npr. "2026-12-24T00:00:00.000Z"
  note: string | null;
  status: OrderStatus;
  decisionReason: string | null;
  decidedAt: string | null; // ISO niz ali null, dokler o naročilu ni odločeno
  createdAt: string;
};

// Naročilo, kot ga vrne GET /api/owner/flower-orders (z imenom stranke)
export type OwnerFlowerOrder = FlowerOrder & {
  user: { firstName: string; lastName: string };
};

// Odločitev lastnice o naročilu s statusom PENDING
export type FlowerOrderDecision = Exclude<OrderStatus, "PENDING">;

// Telo zahtevka PATCH /api/owner/flower-orders/:id/decision
export type FlowerOrderDecisionInput = {
  decision: FlowerOrderDecision;
  reason?: string | null;
};

// Telo zahtevka POST /api/flower-orders
export type FlowerOrderInput = {
  type: FlowerOrderType;
  size: FlowerOrderSize;
  quantity: number;
  fulfillmentMethod: FulfillmentMethod;
  requestedDate: string; // YYYY-MM-DD
  note: string | null;
};
