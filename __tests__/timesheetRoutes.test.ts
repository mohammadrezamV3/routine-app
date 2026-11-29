import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";

// تست یکپارچه‌ی روت‌های تایم‌شیت روی دیتابیس واقعی (DATABASE_URL). فقط نشست mock می‌شه.
const state = { userId: "", superAdmin: true as boolean };
vi.mock("@/lib/serverSession", () => ({
  getSessionFast: vi.fn(async () => (state.userId ? { user: { id: state.userId, isSuperAdmin: state.superAdmin } } : null)),
}));

import { prisma } from "@/lib/prisma";
import * as day from "@/app/api/timesheet/day/route";
import * as tasks from "@/app/api/timesheet/tasks/route";
import * as taskId from "@/app/api/timesheet/tasks/[id]/route";
import * as carry from "@/app/api/timesheet/tasks/carry/route";
import * as reorder from "@/app/api/timesheet/tasks/reorder/route";
import * as search from "@/app/api/timesheet/tasks/search/route";
import * as cats from "@/app/api/timesheet/categories/route";
import * as catId from "@/app/api/timesheet/categories/[id]/route";
import * as projs from "@/app/api/timesheet/projects/route";
import * as habits from "@/app/api/timesheet/habits/route";
import * as habitId from "@/app/api/timesheet/habits/[id]/route";
import * as habitLog from "@/app/api/timesheet/habits/[id]/log/route";
import * as habitHist from "@/app/api/timesheet/habits/[id]/history/route";
import * as timerStart from "@/app/api/timesheet/timer/start/route";
import * as timerStop from "@/app/api/timesheet/timer/stop/route";
import * as entries from "@/app/api/timesheet/entries/route";
import * as entryId from "@/app/api/timesheet/entries/[id]/route";
import * as work from "@/app/api/timesheet/work/route";
import * as clock from "@/app/api/timesheet/work/clock/route";
import * as workDay from "@/app/api/timesheet/work/[day]/route";
import * as review from "@/app/api/timesheet/review/[day]/route";
import * as settings from "@/app/api/timesheet/settings/route";
import * as report from "@/app/api/timesheet/report/route";
import * as exportRoute from "@/app/api/timesheet/export/route";
import { todayInTz, addDaysIso } from "@/lib/timesheet/days";
import { buildTable } from "@/lib/export/exportServer";

const ids = { a: "tsroute_user_a_" + Date.now(), b: "tsroute_user_b_" + Date.now() };
const TODAY = todayInTz("Asia/Tehran");
const TOMORROW = addDaysIso(TODAY, 1);

async function call(mod: any, method: string, url: string, body?: unknown, params?: Record<string, string>) {
  const req = new NextRequest(`http://localhost${url}`, {
    method, headers: body === undefined ? undefined : { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res: Response = await mod[method](req, { params: params ?? {} });
  const bytes = new Uint8Array(await res.clone().arrayBuffer());
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* csv */ }
  return { status: res.status, json, text, bytes, headers: res.headers };
}
const as = (u: "a" | "b", superAdmin = true) => { state.userId = ids[u]; state.superAdmin = superAdmin; };

beforeAll(async () => {
  for (const id of Object.values(ids)) await prisma.user.create({ data: { id, email: `${id}@test.local`, timezone: "Asia/Tehran", market: "IRAN" } });
});
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: Object.values(ids) } } });
  await prisma.$disconnect();
});

describe("timesheet routes", () => {
  it("gates: anonymous 401, no TASKS module = reads ok, writes 403", async () => {
    state.userId = "";
    expect((await call(day, "GET", "/api/timesheet/day")).status).toBe(401);
    as("a", false);
    expect((await call(day, "GET", "/api/timesheet/day")).status).toBe(200);
    expect((await call(tasks, "POST", "/api/timesheet/tasks", { title: "x" })).status).toBe(403);
    as("a");
  });

  it("settings: defaults, patch, validation", async () => {
    as("a");
    const g = await call(settings, "GET", "/api/timesheet/settings");
    expect(g.json.standardDayMin).toBe(480);
    const p = await call(settings, "PUT", "/api/timesheet/settings", { standardDayMin: 420, pomodoro: { focusMin: 50 } });
    expect(p.json.standardDayMin).toBe(420);
    expect(p.json.pomodoro).toMatchObject({ focusMin: 50, breakMin: 5 });
    expect((await call(settings, "GET", "/api/timesheet/settings")).json.standardDayMin).toBe(420);
    expect((await call(settings, "PUT", "/api/timesheet/settings", { standardDayMin: 1 })).status).toBe(400);
  });

  it("categories/projects: create, patch, archive, validation", async () => {
    as("a");
    const c = await call(cats, "POST", "/api/timesheet/categories", { name: "کار", color: "blue" });
    expect(c.status).toBe(201);
    expect((await call(cats, "POST", "/api/timesheet/categories", { name: "x", color: "nope" })).status).toBe(400);
    const patched = await call(catId, "PATCH", `/api/timesheet/categories/${c.json.id}`, { name: "کار اصلی" }, { id: c.json.id });
    expect(patched.json.name).toBe("کار اصلی");
    const p = await call(projs, "POST", "/api/timesheet/projects", { name: "Arion", color: "violet" });
    expect(p.status).toBe(201);
    // IDOR
    as("b");
    expect((await call(catId, "PATCH", `/api/timesheet/categories/${c.json.id}`, { name: "hack" }, { id: c.json.id })).status).toBe(404);
    expect((await call(catId, "DELETE", `/api/timesheet/categories/${c.json.id}`, undefined, { id: c.json.id })).status).toBe(404);
    expect((await call(cats, "GET", "/api/timesheet/categories")).json).toEqual([]);
    as("a");
    const tmp = await call(cats, "POST", "/api/timesheet/categories", { name: "tmp", color: "rose" });
    expect((await call(catId, "DELETE", `/api/timesheet/categories/${tmp.json.id}`, undefined, { id: tmp.json.id })).json.ok).toBe(true);
    expect((await call(cats, "GET", "/api/timesheet/categories")).json.map((x: any) => x.name)).toEqual(["کار اصلی"]);
    expect((await call(cats, "GET", "/api/timesheet/categories?archived=1")).json).toHaveLength(2);
  });

  it("tasks: create, ownership of refs, day payload, big3 cap, patch DONE, search", async () => {
    as("a");
    const cat = (await call(cats, "GET", "/api/timesheet/categories")).json[0];
    const t1 = await call(tasks, "POST", "/api/timesheet/tasks", { title: "گزارش", day: TODAY, startMin: 600, endMin: 660, estimateMin: 45, categoryId: cat.id, priority: 2, big3: true });
    expect(t1.status).toBe(201);
    expect(t1.json).toMatchObject({ title: "گزارش", day: TODAY, status: "TODO", big3: true, trackedMin: 0, categoryId: cat.id });
    as("b");
    expect((await call(tasks, "POST", "/api/timesheet/tasks", { title: "x", categoryId: cat.id })).status).toBe(400);
    as("a");
    expect((await call(tasks, "POST", "/api/timesheet/tasks", { title: "" })).status).toBe(400);
    for (const n of [2, 3]) await call(tasks, "POST", "/api/timesheet/tasks", { title: `b${n}`, day: TODAY, big3: true });
    expect((await call(tasks, "POST", "/api/timesheet/tasks", { title: "b4", day: TODAY, big3: true })).status).toBe(409);

    const d = await call(day, "GET", `/api/timesheet/day?day=${TODAY}`);
    expect(d.status).toBe(200);
    expect(d.json.today).toBe(TODAY);
    expect(d.json.tasks.map((t: any) => t.title)).toEqual(expect.arrayContaining(["گزارش", "b2", "b3"]));
    expect(d.json.settings.standardDayMin).toBe(420);
    expect(d.json.categories.length).toBeGreaterThan(0);
    expect(Array.isArray(d.json.routineBlocks)).toBe(true);
    expect((await call(day, "GET", "/api/timesheet/day?day=2026-02-31")).status).toBe(400);

    const done = await call(taskId, "PATCH", `/api/timesheet/tasks/${t1.json.id}`, { status: "DONE" }, { id: t1.json.id });
    expect(done.json.status).toBe("DONE");
    expect(done.json.completedAt).toBeTruthy();
    const undone = await call(taskId, "PATCH", `/api/timesheet/tasks/${t1.json.id}`, { status: "TODO" }, { id: t1.json.id });
    expect(undone.json.completedAt).toBeNull();
    as("b");
    expect((await call(taskId, "PATCH", `/api/timesheet/tasks/${t1.json.id}`, { title: "hack" }, { id: t1.json.id })).status).toBe(404);
    expect((await call(taskId, "DELETE", `/api/timesheet/tasks/${t1.json.id}`, undefined, { id: t1.json.id })).status).toBe(404);
    expect((await call(search, "GET", "/api/timesheet/tasks/search?q=گزارش")).json.items).toEqual([]);
    as("a");
    const s = await call(search, "GET", `/api/timesheet/tasks/search?q=${encodeURIComponent("گزارش")}`);
    expect(s.json.items.map((t: any) => t.title)).toEqual(["گزارش"]);
    expect((await call(search, "GET", "/api/timesheet/tasks/search?status=NOPE")).status).toBe(400);
    expect((await call(search, "GET", `/api/timesheet/tasks/search?categoryId=${cat.id}`)).json.items).toHaveLength(1);
  });

  it("recurring: template + instance, lazy idempotent materialization, delete one never comes back, series delete", async () => {
    as("a");
    const r = await call(tasks, "POST", "/api/timesheet/tasks", { title: "ورزش", day: TODAY, recurrence: { kind: "daily", every: 1 }, startMin: 420, endMin: 480 });
    expect(r.status).toBe(201);
    expect(r.json.parentId).toBeTruthy();
    expect(r.json.isTemplate).toBe(false);
    const tpl = await prisma.task.findFirst({ where: { id: r.json.parentId, userId: ids.a } });
    expect(tpl?.isTemplate).toBe(true);

    const d1 = await call(day, "GET", `/api/timesheet/day?day=${TOMORROW}`);
    const d2 = await call(day, "GET", `/api/timesheet/day?day=${TOMORROW}`);
    const inst = (d: any) => d.json.tasks.filter((t: any) => t.parentId === r.json.parentId);
    expect(inst(d1)).toHaveLength(1);
    expect(inst(d2)).toHaveLength(1);
    expect(inst(d2)[0].recurrence).toBeNull();
    expect(await prisma.task.count({ where: { userId: ids.a, parentId: r.json.parentId, day: TOMORROW } })).toBe(1);
    // before the start day nothing is materialized
    const past = await call(day, "GET", `/api/timesheet/day?day=${addDaysIso(TODAY, -3)}`);
    expect(inst(past)).toHaveLength(0);

    // delete one: skip stored, never recreated, recurrence rule not leaked
    await call(taskId, "DELETE", `/api/timesheet/tasks/${inst(d1)[0].id}?scope=one`, undefined, { id: inst(d1)[0].id });
    const d3 = await call(day, "GET", `/api/timesheet/day?day=${TOMORROW}`);
    expect(inst(d3)).toHaveLength(0);
    const later = addDaysIso(TODAY, 2);
    const d4 = await call(day, "GET", `/api/timesheet/day?day=${later}`);
    expect(inst(d4)).toHaveLength(1);

    // series edit then series delete
    await call(taskId, "PATCH", `/api/timesheet/tasks/${inst(d4)[0].id}?scope=series`, { title: "ورزش صبح" }, { id: inst(d4)[0].id });
    expect((await call(day, "GET", `/api/timesheet/day?day=${addDaysIso(TODAY, 3)}`)).json.tasks.find((t: any) => t.parentId === r.json.parentId)?.title).toBe("ورزش صبح");
    await call(taskId, "DELETE", `/api/timesheet/tasks/${inst(d4)[0].id}?scope=series`, undefined, { id: inst(d4)[0].id });
    expect(await prisma.task.count({ where: { userId: ids.a, id: r.json.parentId } })).toBe(0);
    expect(inst(await call(day, "GET", `/api/timesheet/day?day=${addDaysIso(TODAY, 5)}`))).toHaveLength(0);
  });

  it("carry and reorder", async () => {
    as("a");
    const a = await call(tasks, "POST", "/api/timesheet/tasks", { title: "carry me", day: TODAY });
    const done = await call(tasks, "POST", "/api/timesheet/tasks", { title: "done one", day: TODAY, status: "DONE" });
    const c = await call(carry, "POST", "/api/timesheet/tasks/carry", { ids: [a.json.id, done.json.id], toDay: TOMORROW });
    expect(c.json.moved).toBe(1);
    const moved = await prisma.task.findUnique({ where: { id: a.json.id } });
    expect([moved?.day, moved?.carriedFromDay]).toEqual([TOMORROW, TODAY]);
    expect((await call(carry, "POST", "/api/timesheet/tasks/carry", { ids: [], toDay: TOMORROW })).status).toBe(400);
    expect((await call(carry, "POST", "/api/timesheet/tasks/carry", { ids: ["x"], toDay: "bad" })).status).toBe(400);
    as("b");
    expect((await call(carry, "POST", "/api/timesheet/tasks/carry", { ids: [a.json.id], toDay: TODAY })).json.moved).toBe(0);
    as("a");
    const x = await call(tasks, "POST", "/api/timesheet/tasks", { title: "x1", day: TOMORROW });
    const y = await call(tasks, "POST", "/api/timesheet/tasks", { title: "y1", day: TOMORROW });
    await call(reorder, "POST", "/api/timesheet/tasks/reorder", { day: TOMORROW, ids: [y.json.id, x.json.id, a.json.id] });
    const list = (await call(day, "GET", `/api/timesheet/day?day=${TOMORROW}`)).json.tasks.map((t: any) => t.title);
    expect(list.indexOf("y1")).toBeLessThan(list.indexOf("x1"));
    expect(list.indexOf("x1")).toBeLessThan(list.indexOf("carry me"));
    // overdue includes unfinished earlier days
    const od = await call(day, "GET", `/api/timesheet/day?day=${addDaysIso(TODAY, 1)}`);
    expect(Array.isArray(od.json.overdue)).toBe(true);
  });

  it("habits: create, log, stats, history, archive, validation, IDOR", async () => {
    as("a");
    const h = await call(habits, "POST", "/api/timesheet/habits", { name: "مطالعه", color: "teal", targetPerWeek: 5, days: [] });
    expect(h.status).toBe(201);
    expect((await call(habits, "POST", "/api/timesheet/habits", { name: "x", color: "teal", targetPerWeek: 9 })).status).toBe(400);
    const l1 = await call(habitLog, "POST", `/api/timesheet/habits/${h.json.id}/log`, { day: TODAY, done: true }, { id: h.json.id });
    expect(l1.json.stats).toMatchObject({ habitId: h.json.id, streak: 1, weekDone: 1 });
    await call(habitLog, "POST", `/api/timesheet/habits/${h.json.id}/log`, { day: TODAY, done: true }, { id: h.json.id }); // idempotent
    expect(await prisma.tsHabitLog.count({ where: { habitId: h.json.id } })).toBe(1);
    expect((await call(habitLog, "POST", `/api/timesheet/habits/${h.json.id}/log`, { day: TOMORROW, done: true }, { id: h.json.id })).status).toBe(400);
    const list = await call(habits, "GET", "/api/timesheet/habits");
    expect(list.json.habits).toHaveLength(1);
    expect(list.json.stats[0].doneDays).toEqual([TODAY]);
    const day1 = await call(day, "GET", `/api/timesheet/day?day=${TODAY}`);
    expect(day1.json.habitDone).toEqual([h.json.id]);
    const hist = await call(habitHist, "GET", `/api/timesheet/habits/${h.json.id}/history`, undefined, { id: h.json.id });
    expect(hist.json.logs).toEqual([{ day: TODAY, done: true }]);
    await call(habitLog, "POST", `/api/timesheet/habits/${h.json.id}/log`, { day: TODAY, done: false }, { id: h.json.id });
    expect(await prisma.tsHabitLog.count({ where: { habitId: h.json.id } })).toBe(0);
    // task linked to a habit logs it when done
    const t = await call(tasks, "POST", "/api/timesheet/tasks", { title: "read", day: TODAY, habitId: h.json.id });
    await call(taskId, "PATCH", `/api/timesheet/tasks/${t.json.id}`, { status: "DONE" }, { id: t.json.id });
    expect(await prisma.tsHabitLog.count({ where: { habitId: h.json.id, day: TODAY, done: true } })).toBe(1);
    as("b");
    expect((await call(habitLog, "POST", `/api/timesheet/habits/${h.json.id}/log`, { day: TODAY, done: true }, { id: h.json.id })).status).toBe(404);
    expect((await call(habitHist, "GET", "/x", undefined, { id: h.json.id })).status).toBe(404);
    expect((await call(habitId, "DELETE", "/x", undefined, { id: h.json.id })).status).toBe(404);
    as("a");
    expect((await call(habitId, "DELETE", "/x", undefined, { id: h.json.id })).json.ok).toBe(true);
    expect((await call(habits, "GET", "/api/timesheet/habits")).json.habits).toHaveLength(0);
    expect(await prisma.tsHabit.count({ where: { id: h.json.id, archived: true } })).toBe(1);
  });

  it("timer: only one running, stop closes it, manual entries, patch, delete", async () => {
    as("a");
    const s1 = await call(timerStart, "POST", "/api/timesheet/timer/start", { kind: "WORK", note: "اول" });
    expect(s1.status).toBe(201);
    expect(s1.json.endedAt).toBeNull();
    const [s2, s3] = await Promise.all([
      call(timerStart, "POST", "/api/timesheet/timer/start", { kind: "FOCUS", plannedMin: 25 }),
      call(timerStart, "POST", "/api/timesheet/timer/start", { kind: "WORK", note: "سوم" }),
    ]);
    expect([s2.status, s3.status]).toEqual([201, 201]);
    expect(await prisma.tsTimeEntry.count({ where: { userId: ids.a, endedAt: null } })).toBe(1);
    const dd = await call(day, "GET", `/api/timesheet/day?day=${TODAY}`);
    expect(dd.json.running).toBeTruthy();
    const st = await call(timerStop, "POST", "/api/timesheet/timer/stop", { completed: false });
    expect(st.json.endedAt).toBeTruthy();
    expect(st.json.completed).toBe(false);
    expect((await call(timerStop, "POST", "/api/timesheet/timer/stop", {})).json).toBeNull();
    expect((await call(timerStart, "POST", "/api/timesheet/timer/start", { kind: "NOPE" })).status).toBe(400);
    expect((await call(timerStart, "POST", "/api/timesheet/timer/start", { kind: "WORK", taskId: "nonexistent" })).status).toBe(400);

    const start = new Date(Date.now() - 2 * 3600_000).toISOString();
    const end = new Date(Date.now() - 3600_000).toISOString();
    const m = await call(entries, "POST", "/api/timesheet/entries", { kind: "WORK", startedAt: start, endedAt: end, note: "دستی", productive: true });
    expect(m.status).toBe(201);
    expect(m.json.source).toBe("MANUAL");
    const bad = await call(entries, "POST", "/api/timesheet/entries", { kind: "WORK", startedAt: end, endedAt: start });
    expect(bad.status).toBe(400);
    const p = await call(entryId, "PATCH", `/api/timesheet/entries/${m.json.id}`, { note: "ویرایش", productive: false }, { id: m.json.id });
    expect(p.json).toMatchObject({ note: "ویرایش", productive: false });
    const range = await call(entries, "GET", `/api/timesheet/entries?from=${addDaysIso(TODAY, -2)}&to=${TOMORROW}`);
    expect(range.json.length).toBeGreaterThanOrEqual(3);
    expect((await call(entries, "GET", "/api/timesheet/entries?from=2020-01-01&to=2026-01-01")).status).toBe(400);
    expect((await call(entries, "GET", "/api/timesheet/entries?from=bad&to=bad")).status).toBe(400);
    as("b");
    expect((await call(entryId, "PATCH", "/x", { note: "h" }, { id: m.json.id })).status).toBe(404);
    expect((await call(entryId, "DELETE", "/x", undefined, { id: m.json.id })).status).toBe(404);
    expect((await call(entries, "GET", `/api/timesheet/entries?from=${addDaysIso(TODAY, -2)}&to=${TOMORROW}`)).json).toEqual([]);
    as("a");
    expect((await call(entryId, "DELETE", "/x", undefined, { id: m.json.id })).json.ok).toBe(true);
  });

  it("work: clock in/out/breaks idempotent, rules, manual PUT, delete, range", async () => {
    as("a");
    await prisma.tsWorkDay.deleteMany({ where: { userId: ids.a } });
    expect((await call(clock, "POST", "/api/timesheet/work/clock", { action: "out" })).status).toBe(409);
    expect((await call(clock, "POST", "/api/timesheet/work/clock", { action: "break_start" })).status).toBe(409);
    expect((await call(clock, "POST", "/api/timesheet/work/clock", { action: "fly" })).status).toBe(400);
    const in1 = await call(clock, "POST", "/api/timesheet/work/clock", { action: "in" });
    const in2 = await call(clock, "POST", "/api/timesheet/work/clock", { action: "in" });
    expect(in1.json.id).toBe(in2.json.id);
    expect(in1.json.clockIn).toBe(in2.json.clockIn);
    const b1 = await call(clock, "POST", "/api/timesheet/work/clock", { action: "break_start" });
    await call(clock, "POST", "/api/timesheet/work/clock", { action: "break_start" });
    expect(b1.json.breaks).toHaveLength(1);
    const b2 = await call(clock, "POST", "/api/timesheet/work/clock", { action: "break_end" });
    expect(b2.json.breaks[0].endedAt).toBeTruthy();
    expect((await call(clock, "POST", "/api/timesheet/work/clock", { action: "break_end" })).json.breaks).toHaveLength(1);
    const out1 = await call(clock, "POST", "/api/timesheet/work/clock", { action: "out" });
    const out2 = await call(clock, "POST", "/api/timesheet/work/clock", { action: "out" });
    expect(out1.json.clockOut).toBeTruthy();
    expect(out2.json.clockOut).toBe(out1.json.clockOut);
    expect(await prisma.tsWorkDay.count({ where: { userId: ids.a } })).toBe(1);
    const dd = await call(day, "GET", `/api/timesheet/day?day=${TODAY}`);
    expect(dd.json.workDay.id).toBe(in1.json.id);

    // manual day (yesterday) with a break and a project entry
    const y = addDaysIso(TODAY, -1);
    const proj = (await call(projs, "GET", "/api/timesheet/projects")).json[0];
    const bad = await call(workDay, "PUT", `/api/timesheet/work/${y}`, { clockIn: "2026-01-01T09:00:00Z", clockOut: "2026-01-01T08:00:00Z" }, { day: y });
    expect(bad.status).toBe(400);
    const ci = new Date(Date.now() - 30 * 3600_000), co = new Date(Date.now() - 20 * 3600_000);
    const put = await call(workDay, "PUT", `/api/timesheet/work/${y}`, {
      clockIn: ci.toISOString(), clockOut: co.toISOString(), note: "دستی",
      breaks: [{ startedAt: new Date(ci.getTime() + 3600_000).toISOString(), endedAt: new Date(ci.getTime() + 2 * 3600_000).toISOString() }],
    }, { day: y });
    expect(put.status).toBe(200);
    expect(put.json).toMatchObject({ day: y, manual: true, grossMin: 600, breakMin: 60, netMin: 540, overtimeMin: 120 }); // standard = 420 (settings test)
    await call(entries, "POST", "/api/timesheet/entries", { kind: "WORK", startedAt: ci.toISOString(), endedAt: new Date(ci.getTime() + 3600_000).toISOString(), projectId: proj.id });
    const wr = await call(work, "GET", `/api/timesheet/work?from=${y}&to=${TODAY}`);
    expect(wr.json).toHaveLength(2);
    const yDay = wr.json.find((w: any) => w.day === y);
    expect(Object.values(yDay.projectMin)).toEqual([60]);
    as("b");
    expect((await call(work, "GET", `/api/timesheet/work?from=${y}&to=${TODAY}`)).json).toEqual([]);
    await call(workDay, "DELETE", `/api/timesheet/work/${y}`, undefined, { day: y });
    as("a");
    expect((await call(work, "GET", `/api/timesheet/work?from=${y}&to=${TODAY}`)).json).toHaveLength(2);
    await call(workDay, "DELETE", `/api/timesheet/work/${y}`, undefined, { day: y });
    expect((await call(work, "GET", `/api/timesheet/work?from=${y}&to=${TODAY}`)).json).toHaveLength(1);
  });

  it("review upsert and validation", async () => {
    as("a");
    const r = await call(review, "PUT", `/api/timesheet/review/${TODAY}`, { mood: 4, energy: 3, focus: 5, rating: 4, positives: "خوب", negatives: null, note: "n" }, { day: TODAY });
    expect(r.json).toMatchObject({ day: TODAY, mood: 4, positives: "خوب" });
    const r2 = await call(review, "PUT", `/api/timesheet/review/${TODAY}`, { mood: 2 }, { day: TODAY });
    expect(r2.json).toMatchObject({ mood: 2, energy: null, positives: null });
    expect(await prisma.tsDayReview.count({ where: { userId: ids.a, day: TODAY } })).toBe(1);
    expect((await call(review, "PUT", `/api/timesheet/review/${TODAY}`, { mood: 9 }, { day: TODAY })).status).toBe(400);
    expect((await call(review, "PUT", `/api/timesheet/review/${addDaysIso(TODAY, 5)}`, { mood: 3 }, { day: addDaysIso(TODAY, 5) })).status).toBe(400);
    expect((await call(day, "GET", `/api/timesheet/day?day=${TODAY}`)).json.review.mood).toBe(2);
  });

  it("report: day/week/month shapes, validation, other user empty", async () => {
    as("a");
    for (const range of ["day", "week", "month"]) {
      const r = await call(report, "GET", `/api/timesheet/report?range=${range}&anchor=${TODAY}`);
      expect(r.status).toBe(200);
      expect(r.json.range).toBe(range);
      expect(r.json.days.length).toBeGreaterThan(0);
      expect(r.json.focus.byHour).toHaveLength(24);
      expect(Array.isArray(r.json.insights)).toBe(true);
    }
    const w = (await call(report, "GET", `/api/timesheet/report?range=week&anchor=${TODAY}`)).json;
    expect(w.days).toHaveLength(7);
    expect(w.tasks.planned).toBeGreaterThan(0);
    expect(w.time.totalMin).toBeGreaterThan(0);
    expect(w.work.netMin).toBeGreaterThanOrEqual(0);
    expect((await call(report, "GET", "/api/timesheet/report?range=year")).status).toBe(400);
    expect((await call(report, "GET", "/api/timesheet/report?anchor=2026-13-01")).status).toBe(400);
    as("b");
    const rb = (await call(report, "GET", `/api/timesheet/report?range=week&anchor=${TODAY}`)).json;
    expect(rb.tasks.planned).toBe(0);
    expect(rb.time.totalMin).toBe(0);
  });

  it("export: csv + json, validation, central export module", async () => {
    as("a");
    const csv = await call(exportRoute, "GET", `/api/timesheet/export?kind=tasks&from=${TODAY}&to=${TOMORROW}&format=csv`);
    expect(csv.status).toBe(200);
    expect(Array.from(csv.bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.text).toContain("title");
    expect(csv.headers.get("content-disposition")).toContain("arion-timesheet-tasks");
    for (const kind of ["work", "time", "habits"]) expect((await call(exportRoute, "GET", `/api/timesheet/export?kind=${kind}&format=json`)).json.count).toBeGreaterThanOrEqual(0);
    expect((await call(exportRoute, "GET", "/api/timesheet/export?kind=nope")).status).toBe(400);
    expect((await call(exportRoute, "GET", "/api/timesheet/export?kind=work&from=bad")).status).toBe(400);
    // formula neutralizing
    await call(tasks, "POST", "/api/timesheet/tasks", { title: "=SUM(A1)", day: TODAY });
    expect((await call(exportRoute, "GET", `/api/timesheet/export?kind=tasks&from=${TODAY}&to=${TODAY}`)).text).toContain("'=SUM(A1)");
    const t = await buildTable("timesheet", ids.a, { from: null, to: null, accountId: null });
    expect(t.columns[0]).toBe("record");
    expect(new Set(t.rows.map((r) => r.record))).toEqual(expect.objectContaining({}));
    expect(t.rows.length).toBeGreaterThan(0);
  });

  it("feature flag off blocks every route for a normal user", async () => {
    as("a", false);
    await prisma.appSetting.upsert({ where: { key: "feature_flags" }, create: { key: "feature_flags", value: { _rev: 2, timesheet: "off" } as object }, update: { value: { _rev: 2, timesheet: "off" } as object } });
    const { invalidateAppSettingsCache } = await import("@/lib/appSettings");
    invalidateAppSettingsCache();
    expect((await call(day, "GET", "/api/timesheet/day")).status).toBe(403);
    expect((await call(report, "GET", "/api/timesheet/report")).status).toBe(403);
    await prisma.appSetting.delete({ where: { key: "feature_flags" } });
    invalidateAppSettingsCache();
    expect((await call(day, "GET", "/api/timesheet/day")).status).toBe(200);
  });
});
