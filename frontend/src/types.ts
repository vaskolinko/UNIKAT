export type User = {
  id: string;
  firstName: string;
  lastName?: string;
  email: string;
  role: string;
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
  createdAt: string;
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
