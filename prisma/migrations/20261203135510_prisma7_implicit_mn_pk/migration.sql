-- Prisma 6/7: جدول‌های رابطه‌ی m-n ضمنی کلید اصلی (A,B) می‌گیرن به‌جای ایندکس یکتا.
-- ایندکس یکتای قبلی روی همون (A,B) بود، پس ردیف تکراری ممکن نیست و ADD PRIMARY KEY روی داده‌ی موجود امنه.
-- AlterTable
ALTER TABLE "_TradeAccountTags" ADD CONSTRAINT "_TradeAccountTags_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_TradeAccountTags_AB_unique";

-- AlterTable
ALTER TABLE "_TradeEntryTags" ADD CONSTRAINT "_TradeEntryTags_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_TradeEntryTags_AB_unique";

-- AlterTable
ALTER TABLE "_TradeNoteTags" ADD CONSTRAINT "_TradeNoteTags_AB_pkey" PRIMARY KEY ("A", "B");

-- DropIndex
DROP INDEX "_TradeNoteTags_AB_unique";
