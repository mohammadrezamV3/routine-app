import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma 7: آدرس دیتابیس و seed اینجاست (نه در schema.prisma/package.json).
// فایل .env دیگه خودکار خونده نمی‌شه، پس dotenv بالا لازمه. در Docker/CI
// DATABASE_URL از env میاد و نبودن .env مشکلی نیست.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
