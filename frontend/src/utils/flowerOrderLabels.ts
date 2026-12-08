import type { FlowerOrderSize, FlowerOrderType, FulfillmentMethod, OrderStatus } from "../types";

// Slovenske oznake enum vrednosti naročil šopkov

export const TYPE_LABELS: Record<FlowerOrderType, string> = {
  BOUQUET: "Šopek",
  ARRANGEMENT: "Aranžma",
};

export const SIZE_LABELS: Record<FlowerOrderSize, string> = {
  SMALL: "Majhna",
  MEDIUM: "Srednja",
  LARGE: "Velika",
};

export const FULFILLMENT_LABELS: Record<FulfillmentMethod, string> = {
  PICKUP: "Prevzem",
  DELIVERY: "Dostava",
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "V obdelavi",
  APPROVED: "Potrjeno",
  REJECTED: "Zavrnjeno",
};
