"use client";

// پنجره‌ی فیلتر ثبت‌ها: هم‌سبک DashFilterModal روتین (گروه و پروژه)
import { LockBodyScroll } from "@/components/LockBodyScroll";
import { SegmentedTabs } from "@/components/SegmentedTabs";
import { tr } from "@/lib/i18n";
import type { TsGroupLite, TsProject } from "@/lib/timesheet/types";

export type TsFilter = { group: string; project: string };
export const TS_FILTER_ALL = "all";
export const TS_FILTER_PERSONAL = "personal";
export const emptyTsFilter = (): TsFilter => ({ group: TS_FILTER_ALL, project: TS_FILTER_ALL });
export const tsFilterActive = (f: TsFilter) => f.group !== TS_FILTER_ALL || f.project !== TS_FILTER_ALL;

function Pick({ value, options, onChange }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  if (options.length <= 3) return <SegmentedTabs active={value} onChange={onChange} options={options} />;
  return (
    <select className="wsearch-newform-name trade-glass-field pill-glass-field" value={value} onChange={(e) => onChange(e.target.value)} style={{ width: "100%", margin: 0 }}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function TsFilterSheet({
  filter, groups, projects, onChange, onClose,
}: {
  filter: TsFilter;
  groups: TsGroupLite[];
  projects: TsProject[];
  onChange: (f: TsFilter) => void;
  onClose: () => void;
}) {
  const groupOpts = [
    { value: TS_FILTER_ALL, label: tr("همه", "All") },
    { value: TS_FILTER_PERSONAL, label: tr("شخصی", "Personal") },
    ...groups.map((g) => ({ value: g.id, label: g.name })),
  ];
  const projList = projects.filter((p) => !p.archived && (filter.group === TS_FILTER_ALL || (filter.group === TS_FILTER_PERSONAL ? p.groupId === null : p.groupId === filter.group)));
  const projOpts = [{ value: TS_FILTER_ALL, label: tr("همه", "All") }, ...projList.map((p) => ({ value: p.id, label: p.name }))];
  return (
    <>
      <LockBodyScroll />
      <div className="modal-overlay open" onClick={onClose} />
      <div className="modal-panel dash-scope open">
        <div className="modal-head">
          <div className="modal-title">{tr("فیلتر ثبت‌ها", "Filter entries")}</div>
          <button className="nav-close" onClick={onClose} aria-label={tr("بستن", "Close")}>×</button>
        </div>
        <div className="modal-body">
          <div className="tm-extra" style={{ marginTop: 0 }}>
            <div className="domain-sub">{tr("گروه", "Group")}</div>
            <Pick value={filter.group} options={groupOpts} onChange={(v) => onChange({ group: v, project: TS_FILTER_ALL })} />
          </div>
          <div className="tm-extra">
            <div className="domain-sub">{tr("پروژه", "Project")}</div>
            <Pick value={projOpts.some((o) => o.value === filter.project) ? filter.project : TS_FILTER_ALL} options={projOpts} onChange={(v) => onChange({ ...filter, project: v })} />
          </div>
          <div className="wsearch-newform-actions">
            <button type="button" className="wsearch-newform-submit" onClick={onClose} aria-label={tr("اعمال تغییرات", "Apply changes")}>
              <svg className="wns-check" viewBox="0 0 24 24" fill="none">
                <path d="M5 13l4 4L19 7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
