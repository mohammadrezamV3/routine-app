"use client";

// پنل اطلاعات گروه کنار گفت‌وگو (فقط دسکتاپ): نشان، نام، بیو، مشغول‌ها، اعضا، سنجاق‌ها و لینک‌ها.
import { Pin, Settings, Users, X } from "lucide-react";
import "@/components/ts-groups.css";
import { SmartLink } from "@/components/SmartLink";
import { TsGroupAvatar } from "@/components/TsGroupAvatar";
import { colorOf } from "@/components/TsChatParts";
import { colorVar, initialOf } from "@/components/tsShared";
import { faNum } from "@/lib/jalali";
import { tr } from "@/lib/i18n";
import type { TsChatMessage, TsGroupDetail } from "@/lib/timesheet/types";

export function TsChatPanel({ id, group, pinned, overlay, onJump, onClose }: {
  id: string;
  group: TsGroupDetail | null;
  pinned: TsChatMessage[];
  /** درازکشوی روی چت (عرض کم) */
  overlay: boolean;
  onJump: (mid: string) => void;
  onClose: () => void;
}) {
  const busy = (group?.members ?? []).filter((m) => m.running);
  return (
    <aside className={`tsc-side${overlay ? " is-overlay" : ""}`} aria-label={tr("اطلاعات گروه", "Group info")}>
      <div className="tsc-side-bar">
        <b>{tr("اطلاعات گروه", "Group info")}</b>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label={tr("بستن", "Close")}><X size={18} aria-hidden /></button>
      </div>

      {group ? (
        <>
          <div className="tsc-side-head">
            <TsGroupAvatar name={group.name} color={group.color} icon={group.icon} photoUrl={group.photoUrl} size={88} />
            <h2>{group.name}</h2>
            <span>{tr(`${faNum(group.memberCount)} عضو`, `${group.memberCount} members`)}</span>
            {group.bio && <p className="tsc-side-bio">{group.bio}</p>}
          </div>

          {busy.length > 0 && (
            <section className="tsc-side-sec">
              <h3>{tr("الان مشغول", "Busy now")}</h3>
              <ul>
                {busy.map((m) => (
                  <li key={m.userId} className="tsc-side-row">
                    <span className="ts-avatar is-round" style={{ ["--c" as string]: colorVar(colorOf(m.userId)) }} aria-hidden>{initialOf(m.name)}<i className="ts-onl" /></span>
                    <span className="tsc-side-t"><b>{m.name}</b><small>{m.running?.title}</small></span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="tsc-side-sec">
            <h3><Users size={14} aria-hidden />{tr("اعضا", "Members")}</h3>
            <ul>
              {group.members.map((m) => (
                <li key={m.userId} className="tsc-side-row">
                  <span className="ts-avatar is-round" style={{ ["--c" as string]: colorVar(colorOf(m.userId)) }} aria-hidden>{initialOf(m.name)}</span>
                  <span className="tsc-side-t">
                    <b>{m.name}{m.isMe ? tr(" (تو)", " (you)") : ""}</b>
                    {m.role !== "MEMBER" && <small>{m.role === "OWNER" ? tr("مالک", "Owner") : tr("مدیر", "Admin")}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : <div className="tsc-side-head" />}

      {pinned.length > 0 && (
        <section className="tsc-side-sec">
          <h3><Pin size={14} aria-hidden />{tr("سنجاق‌شده‌ها", "Pinned")}</h3>
          <ul>
            {pinned.map((p) => (
              <li key={p.id}>
                <button type="button" className="btn btn-ghost tsc-side-pin" onClick={() => onJump(p.id)}>
                  <b>{p.userName}</b>
                  <span>{p.kind === "VOICE" ? tr("پیام صوتی", "Voice message") : (p.text || "").replace(/\s+/g, " ")}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="tsc-side-links">
        <SmartLink href={`/timesheet/groups/${id}`} className="btn btn-outline">{tr("صفحه‌ی گروه", "Group page")}</SmartLink>
        {group?.canManage && (
          <SmartLink href={`/timesheet/groups/${id}/settings`} className="btn btn-ghost"><Settings size={16} aria-hidden />{tr("تنظیمات گروه", "Group settings")}</SmartLink>
        )}
      </div>
    </aside>
  );
}
