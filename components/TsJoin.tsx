"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Check, Eye, LogIn, UsersRound } from "lucide-react";
import { TsBox } from "@/components/TsBox";
import "@/components/ts-groups.css";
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
      <TsBox className="tj-box m-rise" icon={<UsersRound />} title={tr("دعوت به گروه", "Group invite")}>
        <div className="tj-body">
          <span className="tj-ico" aria-hidden="true"><UsersRound /></span>
          <h2 className="tj-title">{tr("به یک گروه دعوت شدی", "You're invited to a group")}</h2>
          <p className="tj-code ts-num" dir="ltr">{code}</p>
          {auth === "guest" ? (
            <>
              <p className="tj-note"><LogIn size={16} aria-hidden />{tr("برای پیوستن اول وارد حسابت بشو.", "Sign in first to join.")}</p>
              <SmartLink href={`/auth/login?callbackUrl=${encodeURIComponent(back)}`} className="btn btn-primary btn-lg tj-cta">{tr("ورود به حساب", "Sign in")}</SmartLink>
            </>
          ) : (
            <>
              <p className="tj-note"><Eye size={16} aria-hidden />{tr("با پیوستن، اعضا زمان ثبت‌شده‌ی تو در این گروه رو می‌بینن.", "Members will see the time you track in this group.")}</p>
              <button type="button" className={`btn btn-primary btn-lg tj-cta${busy ? " is-loading" : ""}`} disabled={busy || auth === "loading"} onClick={join}>
                {busy ? <Spinner size={16} label={null} /> : <Check size={18} aria-hidden />}{tr("پیوستن به گروه", "Join group")}
              </button>
            </>
          )}
          {err && <p className="ts-error tj-err" role="alert"><AlertCircle size={16} aria-hidden />{err}</p>}
          <SmartLink href="/timesheet/groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink>
        </div>
      </TsBox>
    </>
  );
}
