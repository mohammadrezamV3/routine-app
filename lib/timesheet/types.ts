// قرارداد داده‌ی تایم‌شیت (نسخه‌ی تازه): بک‌اند (app/api/timesheet/**) و رابط
// (components/Ts*.tsx) هر دو فقط از همین فایل شکل داده رو می‌گیرن.
// زمان‌ها همیشه ISO کامل (UTC)؛ day = YYYY-MM-DD به timezone کاربر؛ دقیقه عدد صحیح.

export type TsRole = "OWNER" | "ADMIN" | "MEMBER";
export type TsSource = "TIMER" | "MANUAL";

/** پالت ثابت رنگ گروه/پروژه (کلید؛ رنگ واقعی در CSS با --ts-c-<key>) */
export const TS_COLORS = ["green", "blue", "orange", "pink", "purple", "teal", "red", "gray"] as const;
export type TsColor = (typeof TS_COLORS)[number];

export const TS_TITLE_MAX = 120;
export const TS_NOTE_MAX = 500;
export const TS_NAME_MAX = 60;
/** سقف عضو هر گروه و گروه‌های هر کاربر */
export const TS_GROUP_MEMBER_MAX = 50;
export const TS_GROUPS_PER_USER_MAX = 20;
/** سقف طول یک ثبت (دستی یا تایمر فراموش‌شده) */
export const TS_ENTRY_MAX_MIN = 24 * 60;
/** هدف روزانه (دقیقه): پیش‌فرض‌های انتخاب سریع؛ حد واقعی در NUMBER_LIMITS.tsDailyGoalMin */
export const TS_GOAL_PRESETS = [60, 120, 240, 360, 480] as const;
/** بیشترین بازه‌ی گزارش/خروجی */
export const TS_REPORT_MAX_DAYS = 366;

export type TsProject = {
  id: string;
  name: string;
  color: TsColor;
  /** null = پروژه‌ی شخصی */
  groupId: string | null;
  archived: boolean;
};

export type TsEntry = {
  id: string;
  title: string;
  note: string | null;
  groupId: string | null;
  groupName: string | null;
  projectId: string | null;
  projectName: string | null;
  projectColor: TsColor | null;
  /** شناسه‌ی برنامه‌ی روتین (CustomOccurrence.id) اگه از روتین شروع شده */
  routineKey: string | null;
  /** اسم برنامه‌ی روتین در لحظه‌ی ثبت (snapshot) */
  routineTitle: string | null;
  source: TsSource;
  startedAt: string;
  /** null = تایمر در حال اجرا */
  endedAt: string | null;
  day: string;
  /** مدت تا endedAt یا (برای در حال اجرا) تا لحظه‌ی ساخت پاسخ */
  minutes: number;
  /** فقط در نماهای گروه: صاحب ثبت */
  userId?: string;
  userName?: string;
};

/** آیکون‌های قابل انتخاب گروه (کلید = اسم آیکون lucide در فهرست ثابت سمت کلاینت) */
export const TS_GROUP_ICONS = ["users", "briefcase", "code", "palette", "book", "rocket", "music", "camera", "heart", "coffee", "dumbbell", "leaf"] as const;
export type TsGroupIcon = (typeof TS_GROUP_ICONS)[number];
export const TS_GROUP_BIO_MAX = 160;
/** عکس گروه: سقف حجم بعد از فشرده‌سازی سمت کلاینت */
export const TS_GROUP_PHOTO_MAX_BYTES = 300 * 1024;

export type TsGroupLite = {
  id: string; name: string; color: TsColor;
  /** آیکون انتخابی یا null */
  icon?: TsGroupIcon | null;
  /** آدرس عکس گروه (GET، فقط عضو) یا null */
  photoUrl?: string | null;
};

export type TsGroupSummary = TsGroupLite & {
  role: TsRole;
  memberCount: number;
  /** جمع دقیقه‌ی ثبت‌های گروه در هفته‌ی جاری (شنبه تا جمعه) */
  weekMinutes: number;
  /** تعداد اعضایی که الان تایمرشون روی همین گروه روشنه */
  liveCount: number;
  /** پیام‌های خوانده‌نشده‌ی گفت‌وگوی تیم برای من (اختیاری برای کش آفلاین قدیمی) */
  unreadCount?: number;
};

export type TsGroupMember = {
  userId: string;
  name: string;
  avatar: string | null;
  role: TsRole;
  /** دقیقه‌ی ثبت‌شده در همین گروه این هفته */
  weekMinutes: number;
  /** تایمر روشن *روی همین گروه* (تایمر شخصی هیچ‌وقت دیده نمی‌شه) */
  running: { title: string; startedAt: string } | null;
  lastEntryAt: string | null;
  isMe: boolean;
};

export type TsGroupDetail = TsGroupSummary & {
  members: TsGroupMember[];
  projects: TsProject[];
  /** OWNER یا ADMIN */
  canManage: boolean;
  /** فقط برای canManage؛ بقیه null */
  inviteCode: string | null;
  bio?: string | null;
};

/** GET /api/timesheet/groups/[id]/members/[userId] — فقط ثبت‌های همین گروه در هفته‌ی جاری (ثبت شخصی هیچ‌وقت) */
export type TsMemberDetail = {
  userId: string;
  name: string;
  avatar: string | null;
  role: TsRole;
  isMe: boolean;
  weekMinutes: number;
  /** تعداد روزهای هفته که ثبت داشته */
  activeDays: number;
  running: { title: string; startedAt: string } | null;
  entries: TsEntry[];
};

/** GET /api/timesheet/today?day= */
export type TsToday = {
  day: string;
  running: TsEntry | null;
  entries: TsEntry[];
  totalMinutes: number;
  /** دقیقه‌ی امروز هر برنامه‌ی روتین (کلید = routineKey) */
  byRoutine: Record<string, number>;
  groups: TsGroupLite[];
  /** پروژه‌های شخصی + پروژه‌های گروه‌هایی که عضوشه (غیرآرشیو) */
  projects: TsProject[];
  /** دسترسی نوشتن (ماژول TASKS)؛ false = فقط خواندن + پیام خرید */
  canWrite: boolean;
  /** هدف روزانه‌ی خود کاربر (دقیقه)؛ null = هدفی نذاشته. پیشرفت = totalMinutes / goalMinutes */
  goalMinutes: number | null;
  /** جمع دقیقه‌ی هفته‌ی جاری (شنبه تا امروز، تایمر روشن تا لحظه‌ی پاسخ) — حلقه‌ی «این هفته» */
  weekMinutes?: number;
};

export type TsReportScope = "me" | "group";
export type TsRangeKind = "week" | "month" | "custom";

export type TsBucket = { key: string; name: string; color: TsColor | null; minutes: number };

/** GET /api/timesheet/report?scope=&groupId=&from=&to= */
export type TsReport = {
  scope: TsReportScope;
  groupId: string | null;
  groupName: string | null;
  from: string;
  to: string;
  days: { day: string; minutes: number }[];
  totalMinutes: number;
  /** میانگین روی روزهای بازه تا امروز */
  avgPerDayMinutes: number;
  /** جمع بازه‌ی هم‌طول قبلی */
  prevTotalMinutes: number;
  /** درصد تغییر؛ null وقتی قبلی صفره */
  changePct: number | null;
  entryCount: number;
  byProject: TsBucket[];
  /** فقط scope=me (ثبت‌های از روتین) */
  byRoutine: TsBucket[];
  /** فقط scope=me: شخصی (key="personal") + هر گروه */
  byGroup: TsBucket[];
  /** فقط scope=group: هر عضو، با ریز پروژه (کلید projectId یا "none") */
  byMember: { userId: string; name: string; avatar?: string | null; minutes: number; byProject: Record<string, number> }[];
  /** آخرین ثبت‌ها (حداکثر 200، جدیدترین اول) */
  entries: TsEntry[];
  /** فقط scope=me: هدف روزانه‌ی کاربر (null = ندارد) */
  goalMinutes: number | null;
  /** فقط scope=me و با هدف: تعداد روزهای بازه (تا امروز) که جمعشون >= هدف بود */
  goalDaysMet: number;
  /** خروجی مستقیم گوگل پیکربندی شده؟ وگرنه دکمه‌های گوگل فایل دانلودی می‌دن */
  googleExport: boolean;
};

export type TsExportFormat = "xlsx" | "docx" | "csv";
export type TsGoogleTarget = "doc" | "sheet";

// ─── بدنه‌ی درخواست‌ها ───────────────────────────────────────────────

export type TsTimerStartBody = {
  title: string;
  groupId?: string | null;
  projectId?: string | null;
  routineKey?: string | null;
  routineTitle?: string | null;
};

export type TsEntryCreateBody = TsTimerStartBody & {
  note?: string | null;
  startedAt: string;
  endedAt: string;
};

export type TsEntryPatchBody = Partial<TsEntryCreateBody>;

export type TsProjectBody = { name: string; color: TsColor; groupId?: string | null };
export type TsGroupBody = { name: string; color: TsColor; bio?: string | null; icon?: TsGroupIcon | null };

/** PUT /api/timesheet/goal — minutes: null = حذف هدف */
export type TsGoalBody = { minutes: number | null };

// ─── گفت‌وگوی تیم (پیام متنی + پیام صوتی) ─────────────────────────────
// فقط اعضای همون گروه می‌بینن؛ خواندن آزاد برای عضو، فرستادن با ماژول TASKS.
// صدا در Postgres (نه دیسک)؛ سقف زمان/حجم از useVoiceRecorder (60 ثانیه، 1MB).

export const TS_CHAT_TEXT_MAX = 1000;
export const TS_CHAT_PAGE = 50;
/** صدای پیام‌های قدیمی‌تر از این پاک می‌شه (خود پیام با برچسب «صدا منقضی شد» می‌مونه) */
export const TS_CHAT_VOICE_KEEP_DAYS = 90;

export type TsChatKind = "TEXT" | "VOICE";

export type TsChatMessage = {
  id: string;
  kind: TsChatKind;
  userId: string;
  userName: string;
  avatar: string | null;
  isMe: boolean;
  /** TEXT: متن؛ VOICE: null */
  text: string | null;
  /** VOICE: آدرس پخش (GET، فقط عضو) یا null اگه صدا منقضی/حذف شده */
  audioUrl: string | null;
  durationSec: number | null;
  createdAt: string;
  /** حذف‌شده: متن و صدا null و این true */
  deleted: boolean;
  /** فرستنده یا مدیر گروه می‌تونه حذف کنه */
  canDelete: boolean;
  /** فقط فرستنده و فقط پیام متنی */
  canEdit?: boolean;
  editedAt?: string | null;
  pinnedAt?: string | null;
  /** پیش‌نمایش پیامی که بهش جواب داده شده */
  replyTo?: { id: string; userName: string; kind: TsChatKind; text: string | null; deleted: boolean } | null;
};

/** پس‌زمینه‌ی گفت‌وگو: پریست قدیمی ("default"، "dots"، ...) یا سفارشی `w1:<hex6>:<hex6>:<pattern>` (lib/timesheet/chatWallpaper.ts) */
export const TS_CHAT_BACKGROUNDS = ["default", "dots", "waves", "aurora", "grid", "plain"] as const;
export type TsChatBackground = string;

/** GET /api/timesheet/groups/[id]/messages?after=<id>|before=<id> — جدیدترین آخر */
export type TsChatPage = {
  messages: TsChatMessage[];
  /** پیام‌های قدیمی‌تر از اولین پیام این صفحه هست */
  hasMore: boolean;
  /** فرستادن مجازه (ماژول TASKS) */
  canPost: boolean;
  /** پیام‌های سنجاق‌شده (جدیدترین اول، حداکثر 5) — فقط در صفحه‌ی آخر (بدون after/before) */
  pinned?: TsChatMessage[];
  /** پس‌زمینه‌ی انتخابی همین عضو */
  background?: TsChatBackground;
};
