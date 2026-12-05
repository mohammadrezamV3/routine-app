import { tr } from "@/lib/i18n";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { Market } from "@/lib/generated/prisma/client";
import { provisionTrialAccess } from "@/lib/trialAccess";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { isValidIranPhone, isValidPersianName, isValidUsername, validatePassword, clampText } from "@/lib/validate";
import { withGuard } from "@/lib/requestGuard";

// ثبت‌نام با نام + شماره موبایل + یوزرنیم + رمز انجام می‌شه — این چهارتا
// الزامی‌ان. بعد از این، ورود هم با یوزرنیم و هم با شماره موبایل ممکنه.
async function handlePOST(req: NextRequest) {
  // حداکثر ۵ تلاش ثبت‌نام در ۱۰ دقیقه به‌ازای هر IP — جلوگیری از ساخت
  // انبوه حساب یا سوءاستفاده خودکار از این فرم.
  const ip = getClientIp(req.headers);
  if (!(await checkRateLimit(`signup:${ip}`, 5, 10 * 60 * 1000))) {
    return NextResponse.json({ error: tr("تعداد تلاش‌ها بیش از حد مجازه — چند دقیقه دیگه دوباره امتحان کن", "Too many attempts — try again in a few minutes") }, { status: 429 });
  }

  const body = await req.json();
  const { phone, username, password, name, lastName, birthDate } = body as {
    phone: string;
    username: string;
    password: string;
    name: string;
    lastName: string;
    // دیگه توی فرم ثبت‌نام پرسیده نمی‌شه — کاربر بعدا از /account خودش وارد
    // می‌کنه؛ ولی فیلد رو کاملا حذف نمی‌کنیم تا اگه کلاینت دیگه‌ای (یا
    // نسخه‌ی قدیمی) فرستادش، هنوز معتبرسنجی و ذخیره بشه.
    birthDate?: string;
  };

  if (!phone || !username || !password || !name || !lastName) {
    return NextResponse.json({ error: tr("نام، نام‌خانوادگی، شماره موبایل، یوزرنیم و رمز عبور الزامی است", "Name, last name, mobile number, username and password are required") }, { status: 400 });
  }
  // نام/نام‌خانوادگی فقط فارسی — بررسی سمت کلاینت قابل دور زدن است
  if (!isValidPersianName(name) || !isValidPersianName(lastName)) {
    return NextResponse.json({ error: tr("نام و نام‌خانوادگی باید فقط با حروف فارسی نوشته شود", "Name and last name must contain Persian letters only") }, { status: 400 });
  }
  if (!isValidIranPhone(phone)) {
    return NextResponse.json({ error: tr("شماره موبایل معتبر نیست (فرمت: 09xxxxxxxxx)", "Invalid mobile number (format: 09xxxxxxxxx)") }, { status: 400 });
  }
  if (!isValidUsername(username)) {
    return NextResponse.json({ error: tr("یوزرنیم باید 3 تا 20 کاراکتر و فقط شامل حروف انگلیسی/عدد/آندرلاین باشه", "Username must be 3 to 20 characters and contain only English letters, digits or underscores") }, { status: 400 });
  }
  const passwordError = await validatePassword(password, [username, name, lastName, phone]);
  if (passwordError) {
    return NextResponse.json({ error: passwordError }, { status: 400 });
  }
  let dob: Date | null = null;
  if (birthDate) {
    dob = new Date(birthDate);
    const ageYears = (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (isNaN(dob.getTime()) || ageYears < 10 || ageYears > 100) {
      return NextResponse.json({ error: tr("تاریخ تولد معتبر نیست", "Invalid birth date") }, { status: 400 });
    }
  }

  // شماره موبایل باید قبلا با کد پیامکی تایید شده باشه (app/api/auth/signup/otp) —
  // فقط سمت کلاینت چک‌کردن کافی نیست، چون کلاینت قابل دور زدنه. تاییدیه‌ی
  // مصرف‌نشده‌ای که هنوز منقضی نشده لازمه (پنجره‌ی ۱۰ دقیقه‌ای همون OTP).
  const verifiedOtp = await prisma.signupOtp.findFirst({
    where: { phone, verifiedAt: { not: null }, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!verifiedOtp) {
    return NextResponse.json({ error: tr("شماره موبایل هنوز تایید نشده — دوباره از اول امتحان کن", "Mobile number not verified yet — start again from the beginning") }, { status: 400 });
  }

  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone }, { username }] },
  });
  if (existing) {
    // پیام عمدا کلیه (نه «شماره موبایل تکراریه» / «یوزرنیم تکراریه» جدا) تا
    // مهاجم نتونه با امتحان‌کردن شماره‌های مختلف بفهمه کدوم شماره ثبت‌نام شده.
    return NextResponse.json({ error: tr("امکان ثبت‌نام با این اطلاعات وجود ندارد", "Sign-up is not possible with these details") }, { status: 409 });
  }

  await prisma.signupOtp.update({ where: { id: verifiedOtp.id }, data: { usedAt: new Date() } });

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      phone,
      username,
      name: clampText(name.trim(), 80),
      lastName: clampText(lastName.trim(), 80),
      birthDate: dob,
      passwordHash,
      // این اپ فقط بازار ایران دارد (نسخه‌ی بین‌المللی طبق درخواست صریح حذف شد)
      market: Market.IRAN,
      locale: "fa",
    },
  });

  // پایه‌ها همیشه رایگان + دوره آزمایشی ۷ روزه‌ی بدنسازی/کالری/ترید (lib/trialAccess.ts — همون
  // تابعی که ورود اول با گوگل هم صدا می‌زنه)
  await provisionTrialAccess(user.id);

  // کد رفرال شخصی کاربر — از همون لحظه ثبت‌نام آماده است
  await prisma.referralCode.create({
    data: {
      userId: user.id,
      code: (user.id.slice(0, 6) + Math.random().toString(36).slice(2, 6)).toUpperCase(),
    },
  });

  return NextResponse.json({ ok: true, userId: user.id });
}

export const POST = withGuard({ policy: "auth", scope: "signup" }, handlePOST);
