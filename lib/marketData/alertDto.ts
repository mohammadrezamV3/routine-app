import type { PriceAlert } from "@/lib/generated/prisma/client";
import type { AlertCondition, PriceAlertDto } from "./types";

/** فیلدهای اضافه‌ی هشدار روی خط (برای PRICE همه null/false) */
export type LineAlertDtoFields = {
  kind: "PRICE" | "LINE";
  p1Time: number | null; p1Price: number | null; p2Time: number | null; p2Price: number | null;
  extendLeft: boolean; extendRight: boolean; drawingId: string | null;
};
export type AlertDto = PriceAlertDto & LineAlertDtoFields;

export function alertToDto(a: PriceAlert): AlertDto {
  return {
    kind: a.kind === "LINE" ? "LINE" : "PRICE",
    p1Time: a.p1Time, p1Price: a.p1Price, p2Time: a.p2Time, p2Price: a.p2Price,
    extendLeft: a.extendLeft, extendRight: a.extendRight, drawingId: a.drawingId,
    id: a.id, symbol: a.symbol, condition: a.condition as AlertCondition, price: a.price, note: a.note,
    once: a.once, active: a.active,
    triggeredAt: a.triggeredAt ? a.triggeredAt.toISOString() : null,
    createdAt: a.createdAt.toISOString(),
  };
}
