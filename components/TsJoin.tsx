"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/Spinner";
import { SmartLink } from "@/components/SmartLink";
import { TsHead } from "@/components/TsHead";
import { errMsg, useTsAuth } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";

export function TsJoin({ code }: { code: string }) {
  const auth = useTsAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const back = `/timesheet/join/${encodeURIComponent(code)}`;

  async function join() {
    setBusy(true); setErr(null);
    try { const r = await tsApi.joinGroup(code); router.replace(`/timesheet/groups/${r.group.id}`); } catch (e) { setErr(errMsg(e)); setBusy(false); }
  }

  return (
    <>
      <TsHead />
      <section className="ts-card ts-guest">
        <h2 className="ts-h2">{tr("دعوت به یک گروه", "You're invited to a group")}</h2>
        <p className="ts-code ts-num" dir="ltr">{code}</p>
        {auth === "guest" ? (
          <>
            <p>{tr("برای پیوستن اول وارد حسابت بشو.", "Sign in first to join.")}</p>
            <SmartLink href={`/auth/login?callbackUrl=${encodeURIComponent(back)}`} className="btn btn-primary">{tr("ورود به حساب", "Sign in")}</SmartLink>
          </>
        ) : (
          <>
            <p>{tr("با پیوستن، اعضا زمان ثبت‌شده‌ی تو در این گروه رو می‌بینن.", "Members will see the time you track in this group.")}</p>
            <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy || auth === "loading"} onClick={join}>
              {busy ? <Spinner size={16} label={null} /> : null}{tr("پیوستن به گروه", "Join group")}
            </button>
          </>
        )}
        {err && <p className="ts-error" role="alert">{err}</p>}
        <SmartLink href="/timesheet/groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink>
      </section>
    </>
  );
}
