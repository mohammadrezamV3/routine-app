-- ترکیب پلن‌ها بر اساس بخش (درخواست صاحب محصول):
--   پلن ترید (trade): فقط ترید؛ هیچ ماژول روتین/خواب/کارها یا ورزش.
--   پلن بدنسازی (exercise): ورزش و کالری، و از بخش روتین فقط خواب.
--   اسم پلن basic از «روتین من» به «پلن روتین».
-- هم‌راستا با prisma/seed.ts. ModuleAccess کاربران دست نمی‌خوره: هر دسترسی که قبلا با این پلن‌ها
-- گرفته شده تا انقضای خودش می‌مونه و کوتاه یا حذف نمی‌شه.
-- idempotent: اجرای دوباره اثری ندارد.

DELETE FROM "PlanModule"
WHERE "planId" IN (SELECT "id" FROM "Plan" WHERE "key" = 'trade')
  AND "module" IN ('ROUTINE', 'TASKS', 'SLEEP', 'EXERCISE', 'CALORIE', 'ROADMAP');

DELETE FROM "PlanModule"
WHERE "planId" IN (SELECT "id" FROM "Plan" WHERE "key" = 'exercise')
  AND "module" IN ('ROUTINE', 'TASKS', 'ROADMAP');

UPDATE "Plan" SET "nameFa" = 'پلن روتین', "nameEn" = 'Routine Plan' WHERE "key" = 'basic';
