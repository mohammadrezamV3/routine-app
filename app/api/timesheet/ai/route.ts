import { NextRequest, NextResponse } from "next/server";
import { AiFeatureKey } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { tr, isEn } from "@/lib/i18n";
import { withGuard } from "@/lib/requestGuard";
import { callAiChat, parseJsonResponse, recordAiUsage } from "@/lib/aiClient";
import { checkAndConsumeAiQuota } from "@/lib/aiQuota";
import { logError } from "@/lib/errorLog";
import { isRange } from "@/lib/timesheet/days";
import { buildReportFor } from "@/lib/timesheet/reportServer";
import { buildAiInput, parseAiOutput, systemPrompt } from "@/lib/timesheet/aiPrompt";
import { aiCtx, badRequest, dayParam, err, jsonBody, loadSettings } from "@/lib/timesheet/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** سقف روزانه (24 ساعت اخیر) فراخوانی موفق نومو تایم‌شیت برای هر کاربر؛ مالک نامحدوده */
export const TS_AI_DAILY_LIMIT = 20;

// POST /api/timesheet/ai { range, anchor, ask } → TsAiResponse
async function handlePOST(req: NextRequest) {
  const g = await aiCtx();
  if (!g.ok) return g.response;
  const { userId, isSuperAdmin } = g.ctx;
  const b = await jsonBody<{ range?: unknown; anchor?: unknown; ask?: unknown }>(req);
  if (!b.ok) return b.response;
  const range = b.body.range ?? "week";
  const ask = b.body.ask ?? "analyze";
  if (!isRange(range) || (ask !== "analyze" && ask !== "plan_tomorrow")) return badRequest(tr("درخواست نامعتبر است", "Invalid request"));
  const anchor = dayParam(typeof b.body.anchor === "string" ? b.body.anchor : null, g.ctx.today);
  if (!anchor) return badRequest(tr("تاریخ نامعتبر است (قالب درست: YYYY-MM-DD)", "Invalid date (format: YYYY-MM-DD)"));
  if (!process.env.ARVAN_AI_BASE_URL || !process.env.ARVAN_AI_API_KEY) return err(503, "نومو الان در دسترس نیست", "Nomo is not available right now");

  if (!isSuperAdmin) {
    const used = await prisma.aiUsageRecord.count({ where: { userId, feature: AiFeatureKey.CORRELATION_INSIGHT, success: true, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
    if (used >= TS_AI_DAILY_LIMIT) {
      return err(429, `سهمیه‌ی امروز نومو (${TS_AI_DAILY_LIMIT} بار) تموم شد. فردا دوباره امتحان کن.`, `Today's Nomo quota (${TS_AI_DAILY_LIMIT} uses) is used up. Try again tomorrow.`, { quotaExhausted: true });
    }
  }
  const quota = await checkAndConsumeAiQuota(userId, isSuperAdmin, AiFeatureKey.CORRELATION_INSIGHT);
  if (!quota.ok) return NextResponse.json({ error: quota.error, code: quota.code }, { status: 429 });

  // plan_tomorrow: ورودی = هفته‌ی منتهی به امروز تا الگوی واقعی رو ببینه (نه روز بدون داده)
  const [report, settings] = await Promise.all([buildReportFor(g.ctx, ask === "plan_tomorrow" ? "week" : range, ask === "plan_tomorrow" ? g.ctx.today : anchor), loadSettings(userId)]);
  try {
    const input = buildAiInput(report, settings, ask);
    const { text, usage, durationMs } = await callAiChat(systemPrompt(ask, isEn()), JSON.stringify(input), ask === "plan_tomorrow" ? 900 : 700, undefined, undefined, 0.5);
    recordAiUsage(userId, AiFeatureKey.CORRELATION_INSIGHT, usage, durationMs, true);
    let json: unknown = null;
    try { json = parseJsonResponse(text); } catch { json = null; }
    const out = parseAiOutput(json, ask, settings);
    if (!out) {
      await quota.release();
      return err(502, "جواب نومو قابل‌استفاده نبود؛ دوباره امتحان کن", "Nomo's answer was not usable; try again");
    }
    return NextResponse.json(out);
  } catch (e: any) {
    await quota.release();
    logError("ai-gateway", `نومو تایم‌شیت شکست خورد: ${e?.message || e}`, { context: { feature: "TIMESHEET_AI" } });
    return err(503, "الان نتونستم به نومو وصل بشم. کمی بعد دوباره امتحان کن.", "I could not reach Nomo right now. Try again in a moment.");
  }
}
export const POST = withGuard({ policy: "ai", scope: "ts-ai", gate: "ai" }, handlePOST);
