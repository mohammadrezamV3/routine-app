import { describe, expect, it } from "vitest";

// مسیر داخلی Next که lib/requestStore.ts ازش استفاده می‌کنه؛ با ارتقای Next اگه عوض بشه این تست می‌شکنه.
describe("requestStore", () => {
  it("ذخیره‌ی کار درخواست در Next هنوز در مسیر مورد انتظار هست", async () => {
    const mod = await import("next/dist/server/app-render/work-unit-async-storage.external");
    expect(typeof mod.workUnitAsyncStorage.getStore).toBe("function");
  });

  it("بیرون از درخواست هیچ هدر یا کوکی‌ای برنمی‌گردونه", async () => {
    const { syncHeaders, syncCookies } = await import("@/lib/requestStore");
    expect(syncHeaders()).toBeNull();
    expect(syncCookies()).toBeNull();
  });
});
