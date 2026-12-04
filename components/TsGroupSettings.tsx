"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Archive, Camera, Check, ChevronRight, Copy, FolderKanban, KeyRound, LogOut, Pencil, Plus, RefreshCw, Share2, UserMinus, Users } from "lucide-react";
import { SmartLink } from "@/components/SmartLink";
import { Spinner } from "@/components/Spinner";
import { TsBox } from "@/components/TsBox";
import { TsGroupAvatar, GROUP_ICON_MAP } from "@/components/TsGroupAvatar";
import { TsHead } from "@/components/TsHead";
import { TsSheet } from "@/components/TsSheet";
import "@/components/ts-groups.css";
import { ColorSwatches, TsGuestPrompt, colorVar, errMsg, initialOf, roleLabel, useTsAuth } from "@/components/tsShared";
import { tr } from "@/lib/i18n";
import { tsApi } from "@/lib/timesheet/client";
import { compressGroupPhoto } from "@/lib/timesheet/compressPhoto";
import { TS_COLORS, TS_GROUP_BIO_MAX, TS_GROUP_ICONS, TS_NAME_MAX, type TsColor, type TsGroupDetail, type TsGroupIcon, type TsGroupMember, type TsProject } from "@/lib/timesheet/types";

const TsProjectSheet = dynamic(() => import("@/components/TsProjectSheet").then((m) => m.TsProjectSheet), { ssr: false });
const ICON_LABELS: Record<TsGroupIcon, [string, string]> = {
  users: ["تیم", "Team"], briefcase: ["کار", "Work"], code: ["کد", "Code"], palette: ["طراحی", "Design"], book: ["کتاب", "Book"], rocket: ["موشک", "Rocket"],
  music: ["موسیقی", "Music"], camera: ["دوربین", "Camera"], heart: ["قلب", "Heart"], coffee: ["قهوه", "Coffee"], dumbbell: ["ورزش", "Gym"], leaf: ["برگ", "Leaf"],
};
const iconLabel = (k: TsGroupIcon) => tr(ICON_LABELS[k][0], ICON_LABELS[k][1]);

export function TsGroupSettings({ id }: { id: string }) {
  const auth = useTsAuth();
  if (auth === "loading") return <><TsHead /><div className="ts-skel" /></>;
  if (auth === "guest") return <><TsHead /><TsGuestPrompt back={`/timesheet/groups/${id}/settings`} /></>;
  return <Page id={id} />;
}

function Page({ id }: { id: string }) {
  const [g, setG] = useState<TsGroupDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { tsApi.group(id).then((r) => { setG(r.group); setError(null); }).catch((e) => setError(errMsg(e))); }, [id]);
  useEffect(() => { load(); }, [load]);

  if (error) return <><TsHead /><p className="ts-error" role="alert">{error}</p><SmartLink href="/timesheet#groups" className="btn btn-ghost">{tr("گروه‌های من", "My groups")}</SmartLink></>;
  if (!g) return <><TsHead /><div className="ts-skel" /></>;
  return (
    <>
      <TsHead />
      <div className="tgs-bar m-rise">
        <SmartLink href={`/timesheet/groups/${g.id}`} className="btn btn-ghost btn-icon ts-back" aria-label={tr("برگشت به گروه", "Back to group")}><ChevronRight size={18} className="dir-flip" aria-hidden /></SmartLink>
        <h2 className="tgs-title">{tr("تنظیمات گروه", "Group settings")}</h2>
      </div>
      <div className="tgs-grid">
        {g.canManage ? <ProfileBox g={g} onChange={setG} /> : <InfoBox g={g} />}
        <div className="ts-col m-stagger">
          {g.canManage && <ProjectsBox g={g} reload={load} />}
          <MembersBox g={g} reload={load} />
          {g.canManage && g.inviteCode && <InviteBox g={g} onChange={setG} />}
          <DangerBox g={g} />
        </div>
      </div>
    </>
  );
}

// عضو عادی: فقط اطلاعات گروه
function InfoBox({ g }: { g: TsGroupDetail }) {
  return (
    <TsBox className="tgs-profile m-rise" icon={<Users />} title={tr("درباره‌ی گروه", "About the group")}>
      <div className="tgs-photo">
        <TsGroupAvatar name={g.name} color={g.color} icon={g.icon} photoUrl={g.photoUrl} size={88} />
        <div className="tgs-info">
          <h3 className="ts-h2">{g.name}</h3>
          {g.bio && <p className="tgh-bio">{g.bio}</p>}
        </div>
      </div>
    </TsBox>
  );
}

// ───────────────────────── پروفایل: نام، عکس، آیکون، رنگ، توضیح
function ProfileBox({ g, onChange }: { g: TsGroupDetail; onChange: (g: TsGroupDetail) => void }) {
  const [name, setName] = useState(g.name);
  const [color, setColor] = useState<TsColor>(g.color);
  const [icon, setIcon] = useState<TsGroupIcon | null>(g.icon ?? null);
  const [bio, setBio] = useState(g.bio ?? "");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const dirty = name.trim() !== g.name || color !== g.color || icon !== (g.icon ?? null) || bio.trim() !== (g.bio ?? "");

  async function save() {
    if (!name.trim()) { setErr(tr("اسم گروه رو بنویس", "Enter a group name")); return; }
    setBusy(true); setErr(null);
    try {
      const r = await tsApi.updateGroup(g.id, { name: name.trim(), color, icon, bio: bio.trim() || null });
      onChange(r.group); setSaved(true); window.setTimeout(() => setSaved(false), 1600);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }
  async function pick(f: File | undefined) {
    if (!f) return;
    setPhotoBusy(true); setErr(null);
    try { const blob = await compressGroupPhoto(f); onChange(await tsApi.uploadGroupPhoto(g.id, blob)); } catch (e) { setErr(errMsg(e)); }
    setPhotoBusy(false);
    if (file.current) file.current.value = "";
  }
  async function dropPhoto() {
    setPhotoBusy(true); setErr(null);
    try { onChange((await tsApi.removeGroupPhoto(g.id)).group); } catch (e) { setErr(errMsg(e)); }
    setPhotoBusy(false);
  }

  return (
    <TsBox className="tgs-profile m-rise" icon={<Users />} title={tr("پروفایل گروه", "Group profile")}>
      <div className="tgs-photo">
        <TsGroupAvatar name={name || g.name} color={color} icon={icon} photoUrl={g.photoUrl} size={88} />
        <div className="tgs-photo-acts">
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
          <button type="button" className={`btn btn-outline btn-sm${photoBusy ? " is-loading" : ""}`} disabled={photoBusy} onClick={() => file.current?.click()}>
            {photoBusy ? <Spinner size={14} label={null} /> : <Camera size={15} aria-hidden />}{g.photoUrl ? tr("تغییر عکس", "Change photo") : tr("آپلود عکس", "Upload photo")}
          </button>
          {g.photoUrl && <button type="button" className="btn btn-ghost btn-sm" disabled={photoBusy} onClick={dropPhoto}>{tr("حذف عکس", "Remove photo")}</button>}
        </div>
      </div>

      <div className="ts-field">
        <label htmlFor="tgs-name">{tr("اسم گروه", "Group name")}</label>
        <input id="tgs-name" className="wsearch-newform-name" value={name} maxLength={TS_NAME_MAX} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="ts-field">
        <label htmlFor="tgs-bio">{tr("توضیح", "Description")}</label>
        <textarea id="tgs-bio" className="wsearch-newform-name" rows={2} maxLength={TS_GROUP_BIO_MAX} value={bio} onChange={(e) => setBio(e.target.value)} />
      </div>
      <div className="ts-field">
        <div className="tgs-iconhead">
          <span className="ts-label">{tr("آیکون", "Icon")}</span>
          <button type="button" className={`btn btn-sm ${icon === null ? "btn-tonal" : "btn-ghost"}`} aria-pressed={icon === null} onClick={() => setIcon(null)}>{tr("حرف اول اسم", "First letter")}</button>
        </div>
        <div className="tgs-icons" role="group" aria-label={tr("آیکون", "Icon")}>
          {TS_GROUP_ICONS.map((k) => {
            const I = GROUP_ICON_MAP[k];
            return (
              <button key={k} type="button" className={`btn btn-icon ${icon === k ? "btn-tonal" : "btn-outline"}`} aria-pressed={icon === k} aria-label={iconLabel(k)} onClick={() => setIcon(k)}>
                <I size={18} aria-hidden />
              </button>
            );
          })}
        </div>
      </div>
      <div className="ts-field">
        <span className="ts-label">{tr("رنگ", "Color")}</span>
        <ColorSwatches value={color} onChange={setColor} colors={TS_COLORS} />
      </div>
      {err && <p className="ts-error" role="alert">{err}</p>}
      <div className="tgs-save">
        <button type="button" className={`btn btn-primary${busy ? " is-loading" : ""}`} disabled={busy || !dirty} onClick={save}>
          {busy ? <Spinner size={16} label={null} /> : saved ? <Check size={16} aria-hidden /> : null}{saved ? tr("ذخیره شد", "Saved") : tr("ذخیره", "Save")}
        </button>
      </div>
    </TsBox>
  );
}

// ───────────────────────── پروژه‌های گروه
function ProjectsBox({ g, reload }: { g: TsGroupDetail; reload: () => void }) {
  const [sheet, setSheet] = useState<{ project: TsProject | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const projects = g.projects.filter((p) => !p.archived);
  async function archive(p: TsProject) {
    setBusyId(p.id); setErr(null);
    try { await tsApi.updateProject(p.id, { archived: true }); reload(); } catch (e) { setErr(errMsg(e)); }
    setBusyId(null);
  }
  return (
    <>
      <TsBox
        className="tgs-projects"
        icon={<FolderKanban />}
        title={tr("پروژه‌ها", "Projects")}
        action={<button type="button" className="btn btn-outline btn-sm" onClick={() => setSheet({ project: null })}><Plus size={15} aria-hidden />{tr("پروژه", "Project")}</button>}
      >
        {projects.length === 0 ? <p className="ts-hint">{tr("هنوز پروژه‌ای نیست.", "No projects yet.")}</p> : (
          <ul className="tg-plist">
            {projects.map((p) => (
              <li key={p.id}>
                <i className="ts-dot" style={{ ["--c" as string]: colorVar(p.color) }} aria-hidden />
                <span className="tg-pmain"><span className="ts-row-title">{p.name}</span></span>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("تغییر نام", "Rename")} onClick={() => setSheet({ project: p })}><Pencil size={15} aria-hidden /></button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("بایگانی", "Archive")} disabled={busyId === p.id} onClick={() => archive(p)}><Archive size={15} aria-hidden /></button>
              </li>
            ))}
          </ul>
        )}
        {err && <p className="ts-error" role="alert">{err}</p>}
      </TsBox>
      {sheet && <TsProjectSheet groupId={g.id} project={sheet.project} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); reload(); }} />}
    </>
  );
}

// ───────────────────────── اعضا
function MembersBox({ g, reload }: { g: TsGroupDetail; reload: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [rm, setRm] = useState<TsGroupMember | null>(null);
  const isOwner = g.role === "OWNER";
  const touch = (m: TsGroupMember) => g.canManage && !m.isMe && m.role !== "OWNER" && (isOwner || m.role === "MEMBER");

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key); setErr(null);
    try { await fn(); reload(); } catch (e) { setErr(errMsg(e)); }
    setBusy(null);
  }
  return (
    <>
      <TsBox className="tgs-members" icon={<Users />} title={tr("اعضا", "Members")}>
        <ul className="tgs-mlist">
          {g.members.map((m) => (
            <li key={m.userId}>
              <span className="ts-avatar is-round" style={{ ["--c" as string]: colorVar(g.color) }} aria-hidden>{initialOf(m.name)}</span>
              <span className="tg-pmain">
                <span className="ts-row-title">{m.name}{m.isMe ? ` (${tr("تو", "you")})` : ""}</span>
                <span className="ts-row-sub">{roleLabel(m.role)}</span>
              </span>
              {touch(m) && (
                <>
                  {isOwner && (
                    <button type="button" className={`btn btn-outline btn-sm${busy === m.userId ? " is-loading" : ""}`} disabled={busy !== null} onClick={() => run(m.userId, () => tsApi.setMemberRole(g.id, m.userId, m.role === "ADMIN" ? "MEMBER" : "ADMIN"))}>
                      {m.role === "ADMIN" ? tr("عضو عادی", "Make member") : tr("مدیر کن", "Make admin")}
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={tr("حذف از گروه", "Remove from group")} disabled={busy !== null} onClick={() => setRm(m)}><UserMinus size={16} aria-hidden /></button>
                </>
              )}
            </li>
          ))}
        </ul>
        {err && <p className="ts-error" role="alert">{err}</p>}
      </TsBox>
      {rm && (
        <Confirm
          title={tr("حذف از گروه", "Remove from group")}
          text={tr(`${rm.name} از گروه حذف بشه؟`, `Remove ${rm.name} from the group?`)}
          action={tr("حذف", "Remove")}
          onClose={() => setRm(null)}
          onConfirm={async () => { const m = rm; setRm(null); await run(m.userId, () => tsApi.removeMember(g.id, m.userId)); }}
        />
      )}
    </>
  );
}

// ───────────────────────── کد دعوت
function InviteBox({ g, onChange }: { g: TsGroupDetail; onChange: (g: TsGroupDetail) => void }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const code = g.inviteCode ?? "";
  const url = () => `${window.location.origin}/timesheet/join/${code}`;
  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable */ }
  }
  async function share() {
    if (typeof navigator.share === "function") { try { await navigator.share({ title: g.name, url: url() }); } catch { /* cancelled */ } return; }
    try { await navigator.clipboard.writeText(url()); setShared(true); window.setTimeout(() => setShared(false), 1500); } catch { /* clipboard unavailable */ }
  }
  async function fresh() {
    setBusy(true); setErr(null);
    try { onChange((await tsApi.updateGroup(g.id, { regenerateCode: true })).group); } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  }
  return (
    <TsBox className="tgs-invite" icon={<KeyRound />} title={tr("کد دعوت", "Invite code")}>
      <div className="tgs-codebox">
        <span aria-hidden="true" />
        <span className="tgs-code ts-num" dir="ltr">{code}</span>
        <button type="button" className="btn btn-ghost btn-icon btn-sm tgs-copy" aria-label={tr("کپی کد", "Copy code")} title={tr("کپی کد", "Copy code")} onClick={copy}>
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        </button>
      </div>
      <div className="tgs-invite-acts">
        <button type="button" className={`btn btn-outline btn-sm${busy ? " is-loading" : ""}`} disabled={busy} onClick={fresh}>
          {busy ? <Spinner size={14} label={null} /> : <RefreshCw size={15} aria-hidden />}{tr("کد جدید", "New code")}
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={share}>
          {shared ? <Check size={15} aria-hidden /> : <Share2 size={15} aria-hidden />}{shared ? tr("کپی شد", "Copied") : tr("اشتراک‌گذاری", "Share")}
        </button>
      </div>
      {err && <p className="ts-error" role="alert">{err}</p>}
    </TsBox>
  );
}

// ───────────────────────── حذف یا ترک
function DangerBox({ g }: { g: TsGroupDetail }) {
  const router = useRouter();
  const isOwner = g.role === "OWNER";
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setAsk(false); setErr(null);
    try { await tsApi.leaveOrDeleteGroup(g.id); router.replace("/timesheet#groups"); } catch (e) { setErr(errMsg(e)); }
  }
  return (
    <TsBox className="tgs-danger">
      <button type="button" className="btn btn-danger" onClick={() => setAsk(true)}>
        {isOwner ? <Archive size={16} aria-hidden /> : <LogOut size={16} aria-hidden />}{isOwner ? tr("بایگانی گروه", "Archive group") : tr("ترک گروه", "Leave group")}
      </button>
      {err && <p className="ts-error" role="alert">{err}</p>}
      {ask && (
        <Confirm
          title={isOwner ? tr("بایگانی گروه", "Archive group") : tr("ترک گروه", "Leave group")}
          text={isOwner ? tr("گروه بایگانی می‌شه و دیگه کسی بهش دسترسی نداره. مطمئنی؟", "The group will be archived and nobody can open it. Sure?") : tr("ثبت‌های قبلی‌ات تو گروه می‌مونه. بری؟", "Your past entries stay in the group. Leave?")}
          action={isOwner ? tr("بایگانی", "Archive") : tr("ترک", "Leave")}
          onClose={() => setAsk(false)}
          onConfirm={go}
        />
      )}
    </TsBox>
  );
}

function Confirm({ title, text, action, onClose, onConfirm }: { title: string; text: string; action: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <TsSheet
      onClose={onClose}
      title={title}
      icon={<AlertTriangle size={16} />}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{tr("انصراف", "Cancel")}</button>
          <span className="ts-spacer" />
          <button type="button" className="btn btn-danger" onClick={onConfirm}>{action}</button>
        </>
      }
    >
      <p className="tgs-confirm">{text}</p>
    </TsSheet>
  );
}
