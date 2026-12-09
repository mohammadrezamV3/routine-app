# ─── مرحله ۱: نصب dependencies ───────────────────────────────────────────
FROM node:24-alpine AS deps
WORKDIR /app
# موتورهای Prisma به libssl نیاز دارن — node:24-alpine خامْ فاقدشه؛ بدونش
# schema/query engine با خطای غیر-JSON ("Could not parse schema engine
# response") روی musl کرش می‌کنه.
RUN apk add --no-cache openssl
COPY package.json package-lock.json* ./
# cache دانلودهای npm روی cache mount بیلدکیت می‌ماند (داخل لایه‌ی ایمیج نیست)
# پس با تغییر package-lock دوباره همه‌چیز از اینترنت نمی‌آید.
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund

# ─── مرحله ۲: build ───────────────────────────────────────────────────────
FROM node:24-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# متغیرهای NEXT_PUBLIC_* توی کدِ سمتِ کلاینت همین لحظه‌ی build جایگزین می‌شن
# (نه در runtime) — ولی .env توی .dockerignoreست (عمداً، چون رمزهای دیتابیس
# هم توشه) پس هیچ‌وقت وارد این stage نمی‌شه. باید صریح از docker-compose (که
# خودش .env رو برای همین ${...}ها می‌خونه) به‌عنوان build arg بیاد.
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ENV NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY
# دامنه‌ی پایه‌ی زیردامنه‌های بخش‌ها (docs/sections.md) — خالی = زیردامنه‌ها خاموش
ARG NEXT_PUBLIC_SECTION_BASE_DOMAIN
ENV NEXT_PUBLIC_SECTION_BASE_DOMAIN=$NEXT_PUBLIC_SECTION_BASE_DOMAIN
# Prisma Client (نسخه 7، تولید در lib/generated/prisma و خارج از git) باید قبل
# از build ساخته بشه وگرنه import هاش fail می‌شن. موتور Rust دیگه نیست و
# generate چیزی دانلود نمی‌کنه، ولی موتور migrate (schema-engine) موقع نصب
# پکیج prisma از binaries.prisma.sh میاد؛ همون retry رو نگه داشتیم تا اگه
# اتصال قطع شد build نیفته. اگه اون دامنه در دسترس نبود PRISMA_ENGINES_MIRROR
# رو در .env بذار. prisma.config.ts (آدرس دیتابیس و seed) با COPY . . میاد.
ARG PRISMA_ENGINES_MIRROR
ENV CHECKPOINT_DISABLE=1
RUN --mount=type=cache,target=/root/.cache/prisma \
    [ -n "$PRISMA_ENGINES_MIRROR" ] || unset PRISMA_ENGINES_MIRROR; \
    for i in 1 2 3 4 5 6; do \
      npx prisma generate && exit 0; \
      echo "prisma generate failed (attempt $i), retrying in $((i * 10))s..."; \
      sleep $((i * 10)); \
    done; exit 1
# ─── مرحله‌ی migrator: ایمیج کانتینر migrate/seed ─────────────────────────
# فقط Prisma CLI و tsx و مایگریشن‌ها لازمه، نه خروجی next build. قبلا migrate
# از استیج builder ساخته می‌شد و بیلدکیت دو `next build` هم‌زمان اجرا می‌کرد
# (یکی برای app و یکی برای migrate) که روی VPS کم‌رم با «signal: killed» (OOM)
# می‌افتاد. حالا migrate همین‌جا تموم می‌شه و next build فقط یک بار اجرا می‌شه.
FROM builder AS migrator

# ─── مرحله‌ی next build ──────────────────────────────────────────────────
FROM builder AS web
# سقف heap نود برای next build (مگابایت). روی سرور کم‌رم می‌شه از .env با
# NEXT_BUILD_MAX_OLD_SPACE کمش کرد؛ خالی = پیش‌فرض نود.
ARG NEXT_BUILD_MAX_OLD_SPACE
# cache وبپک نکست بین buildها می‌ماند (build سریع‌تر) ولی توی لایه‌ی ایمیج نمی‌افتد
RUN --mount=type=cache,target=/app/.next/cache \
    if [ -n "$NEXT_BUILD_MAX_OLD_SPACE" ]; then export NODE_OPTIONS="--max-old-space-size=$NEXT_BUILD_MAX_OLD_SPACE"; fi; \
    npm run build

# ─── مرحله ۳: ایمیج نهایی اجرا (سبک، بدون devDependencies) ───────────────
FROM node:24-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

# خروجی standalone نکست: فقط فایل‌های لازمِ اجرا، نه کل node_modules
COPY --from=web /app/public ./public
COPY --from=web --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=web --chown=nextjs:nodejs /app/.next/static ./.next/static
# پوشه‌ی prisma (مایگریشن‌ها). کلاینت Prisma 7 داخل باندل سرور و ردیابی
# standalone میاد (node_modules/@prisma/client/runtime)، پس .prisma و کل
# @prisma دیگه کپی نمی‌شن. migrate/seed از کانتینر `migrate` (استیج migrator) اجرا می‌شه.
COPY --from=web /app/prisma ./prisma
# ورودیِ کلاستر (فورکِ چند worker از همین server.js) — جزوِ خروجیِ standalone
# نکست نیست چون هیچ فایلی importش نمی‌کنه، پس جدا کپی می‌شه.
COPY --from=web /app/cluster.js ./cluster.js

# کش runtime نکست (بهینه‌ساز تصویر و ISR) در .next/cache می‌نویسد. این پوشه
# ولوم نام‌دار next_cache است (docker-compose.yml) تا روی لایه‌ی کانتینر
# بی‌نهایت رشد نکند و با ری‌ساخت کانتینر هم گم نشود. مالکیت باید قبل از
# اولین mount به nextjs داده شود (داکر مالکیت ایمیج را به ولوم تازه کپی می‌کند).
RUN mkdir -p /app/.next/cache && chown -R nextjs:nodejs /app/.next/cache

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "cluster.js"]
