// قرارداد مشترک بخش تایم‌شیت (روتین). همه‌ی بخش‌ها (API، صفحه‌ها، گزارش، نومو) فقط از همین شکل‌ها استفاده می‌کنن.
// روزها همیشه رشته‌ی YYYY-MM-DD به وقت کاربر، دقیقه‌ی روز = دقیقه از نیمه‌شب (0..1440)، زمان‌های لحظه‌ای ISO.

export type TsPriority = 0 | 1 | 2; // 0 کم، 1 متوسط، 2 زیاد
export type TsStatus = "TODO" | "DOING" | "DONE" | "MISSED";
export type TsEntryKind = "WORK" | "FOCUS" | "BREAK";
export type TsEntrySource = "TIMER" | "MANUAL" | "POMODORO";

/** کلیدهای رنگ ثابت (هر کدوم در CSS یک توکن `--ts-c-<key>` برای هر دو تم دارن) */
export const TS_COLORS = ["violet", "blue", "cyan", "teal", "green", "lime", "amber", "orange", "rose", "pink", "slate"] as const;
export type TsColor = (typeof TS_COLORS)[number];

/** قانون تکرار روی قالب تسک */
export type TsRecurrence =
  | { kind: "daily"; every: number } // هر N روز
  | { kind: "weekly"; days: number[] } // 0=شنبه .. 6=جمعه
  | { kind: "monthly"; dayOfMonth: number }; // روز ماه جلالی 1..31

export interface TsCategory { id: string; name: string; color: TsColor; icon: string | null; archived: boolean; sortOrder: number }
export interface TsProject { id: string; name: string; color: TsColor; archived: boolean }

export interface TsTask {
  id: string;
  title: string;
  notes: string | null;
  priority: TsPriority;
  status: TsStatus;
  day: string | null;
  startMin: number | null;
  endMin: number | null;
  estimateMin: number | null;
  deadline: string | null; // ISO
  categoryId: string | null;
  projectId: string | null;
  habitId: string | null;
  isTemplate: boolean;
  recurrence: TsRecurrence | null;
  parentId: string | null;
  big3: boolean;
  sortOrder: number;
  missedReason: string | null;
  carriedFromDay: string | null;
  completedAt: string | null;
  trackedMin: number; // مجموع زمان ثبت‌شده‌ی وصل به این تسک (کار + تمرکز)
}

export interface TsHabit {
  id: string;
  name: string;
  goal: string | null;
  icon: string | null;
  color: TsColor;
  targetPerWeek: number;
  days: number[]; // خالی = هر روز
  categoryId: string | null;
  archived: boolean;
  sortOrder: number;
  createdAt: string;
}
export interface TsHabitStats {
  habitId: string;
  streak: number; // زنجیره‌ی روزهای برنامه‌دار انجام‌شده تا امروز (امروز اگه انجام شده)
  best: number;
  successRate30: number; // 0..100 روی روزهای برنامه‌دار 30 روز اخیر
  weekDone: number; // انجام‌های هفته‌ی جاری (شنبه تا جمعه)
  doneDays: string[]; // 120 روز اخیر
}

export interface TsTimeEntry {
  id: string;
  kind: TsEntryKind;
  source: TsEntrySource;
  startedAt: string;
  endedAt: string | null; // null = در حال اجرا
  day: string;
  categoryId: string | null;
  projectId: string | null;
  taskId: string | null;
  note: string | null;
  plannedMin: number | null;
  completed: boolean;
  productive: boolean;
}

export interface TsWorkBreak { id: string; startedAt: string; endedAt: string | null }
export interface TsWorkDay {
  id: string;
  day: string;
  clockIn: string | null;
  clockOut: string | null;
  note: string | null;
  manual: boolean;
  breaks: TsWorkBreak[];
  // محاسبه‌شده سمت سرور (lib/timesheet/work.ts)
  grossMin: number;
  breakMin: number;
  netMin: number;
  overtimeMin: number; // net - standardDayMin (فقط مثبت)
  projectMin: Record<string, number>; // projectId -> دقیقه (از TsTimeEntry کار)
}

export interface TsDayReview {
  day: string;
  mood: number | null; // 1..5
  energy: number | null;
  focus: number | null;
  rating: number | null;
  positives: string | null;
  negatives: string | null;
  note: string | null;
}

export interface TsSettings {
  standardDayMin: number; // پیش‌فرض 480
  workDays: number[]; // پیش‌فرض [0,1,2,3,4] (شنبه تا چهارشنبه)
  pomodoro: { focusMin: number; breakMin: number; longBreakMin: number; longEvery: number }; // 25/5/15/4
  dayStartMin: number; // شروع نمای تایم‌لاین، پیش‌فرض 360
  dayEndMin: number; // پیش‌فرض 1440
  remindPlanTomorrow: boolean;
}

/** GET /api/timesheet/day?day=YYYY-MM-DD — همه‌ی چیزی که صفحه‌ی امروز لازم داره، با یک درخواست */
export interface TsDayPayload {
  day: string;
  today: string;
  settings: TsSettings;
  categories: TsCategory[];
  projects: TsProject[];
  tasks: TsTask[]; // تسک‌های همین روز (نمونه‌های تکراری ساخته‌شده) + بی‌روز سررسیدنزدیک
  overdue: TsTask[]; // انجام‌نشده‌های روزهای قبل که هنوز منتقل نشدن
  habits: TsHabit[];
  habitDone: string[]; // habitIdهای انجام‌شده‌ی همین روز
  habitStats: TsHabitStats[];
  entries: TsTimeEntry[]; // سوابق زمان همین روز
  running: TsTimeEntry | null; // تایمر در حال اجرا (هر روزی)
  workDay: TsWorkDay | null;
  review: TsDayReview | null;
  // برنامه‌های روتین هفتگی همون روز (از lib/storage قرارداد روتین)، فقط خواندنی برای تایم‌لاین
  routineBlocks: { id: string; title: string; startMin: number | null; endMin: number | null; done: boolean }[];
}

export type TsRange = "day" | "week" | "month";
/** GET /api/timesheet/report?range=week&anchor=YYYY-MM-DD */
export interface TsReport {
  range: TsRange;
  from: string;
  to: string;
  days: string[];
  tasks: { planned: number; done: number; missed: number; completionRate: number; byDay: { day: string; planned: number; done: number }[] };
  estimateVsActual: { taskId: string; title: string; estimateMin: number; actualMin: number }[]; // بیشترین اختلاف اول
  habits: { habitId: string; name: string; color: TsColor; rate: number; streak: number }[];
  time: { totalMin: number; productiveMin: number; unproductiveMin: number; byCategory: { id: string | null; name: string; color: TsColor; min: number }[]; byDay: { day: string; min: number }[]; topActivities: { label: string; min: number }[] };
  focus: { sessions: number; completed: number; totalMin: number; byHour: number[] /* 24 */; peakHours: number[] };
  work: { plannedMin: number; netMin: number; overtimeMin: number; byDay: { day: string; netMin: number }[]; byProject: { id: string; name: string; color: TsColor; min: number }[] };
  adherence: number; // 0..100 پایبندی به برنامه (تسک‌های زمان‌دار انجام‌شده در بازه‌شون / کل)
  mood: { day: string; mood: number | null; energy: number | null; focus: number | null }[];
  productivityTrend: { day: string; score: number }[]; // 0..100
  previous: { completionRate: number; focusMin: number; netWorkMin: number; adherence: number } | null; // دوره‌ی قبل برای مقایسه
  insights: TsInsight[]; // موتور قطعی بدون AI (lib/timesheet/insights.ts)
}

export type TsInsightKind =
  | "peak_hours" | "unrealistic_plan" | "failing_habit" | "lost_time" | "time_sink"
  | "overtime" | "trend_up" | "trend_down" | "adherence" | "carry_over";
export interface TsInsight { kind: TsInsightKind; tone: "good" | "warn" | "info"; title: string; body: string; value?: number }

/** POST /api/timesheet/ai  { range, anchor, ask?: "analyze" | "plan_tomorrow" } */
export interface TsAiResponse {
  summary: string;
  suggestions: string[];
  plan?: { title: string; startMin: number; endMin: number; priority: TsPriority }[]; // فقط plan_tomorrow؛ کاربر با یک دکمه اضافه می‌کنه
}
