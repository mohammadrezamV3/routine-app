import type { PriceAlert } from "@/lib/generated/prisma/client";
import type { AlertCondition, PriceAlertDto } from "./types";

export function alertToDto(a: PriceAlert): PriceAlertDto {
  return {
    id: a.id, symbol: a.symbol, condition: a.condition as AlertCondition, price: a.price, note: a.note,
    once: a.once, active: a.active,
    triggeredAt: a.triggeredAt ? a.triggeredAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
  };
}
