import React, { useMemo, useState } from 'react';
import { CalendarRange, Building2, Plus } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { addDaysIso, diffDays, formatIsoDate } from '../../engine/cpm';
import { getActivityPhysicalProgress, getBuildingProgress } from '../../engine/calculations';
import { EmptyState, PageHeader, PrimaryButton } from '../ui/Shared';

export function MasterScheduleModule() {
  const { db, navigate } = useMimar();
  const [buildingFilter, setBuildingFilter] = useState<'all' | string>('all');
  const [onlyDelayed, setOnlyDelayed] = useState(false);

  if (!db) return null;

  const activeBuildings = db.buildings.filter((b) => !b.archived);
  const today = formatIsoDate(new Date());

  const rows = useMemo(() => {
    const out: Array<
      | { kind: 'building'; id: string; label: string; start: string; finish: string; progress: number; delayed: number }
      | { kind: 'activity'; id: string; buildingId: string; label: string; contractor: string; start: string; finish: string; progress: number; isDelayed: boolean; isMilestone: boolean }
    > = [];

    const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));

    for (const b of activeBuildings) {
      if (buildingFilter !== 'all' && b.id !== buildingFilter) continue;
      const acts = db.activities
        .filter((a) => !a.archived && a.buildingId === b.id)
        .filter((a) => {
          if (!onlyDelayed) return true;
          return getActivityPhysicalProgress(a) < 100 && diffDays(today, a.plannedFinish) < 0;
        })
        .sort((a, b2) => a.plannedStart.localeCompare(b2.plannedStart));

      if (acts.length === 0) continue;

      const prog = getBuildingProgress(db.activities, b.id);
      const bStart = acts.reduce((m, a) => (a.plannedStart < m ? a.plannedStart : m), acts[0].plannedStart);
      const bFinish = acts.reduce((m, a) => (a.plannedFinish > m ? a.plannedFinish : m), acts[0].plannedFinish);

      out.push({
        kind: 'building',
        id: b.id,
        label: `${b.code ? b.code + ' - ' : ''}${b.name}`,
        start: bStart,
        finish: bFinish,
        progress: prog.actual,
        delayed: prog.delayedCount,
      });

      for (const a of acts) {
        const p = getActivityPhysicalProgress(a);
        out.push({
          kind: 'activity',
          id: a.id,
          buildingId: b.id,
          label: a.name,
          contractor: a.contractorId ? contractorMap.get(a.contractorId) || '' : '',
          start: a.plannedStart,
          finish: a.plannedFinish,
          progress: p,
          isDelayed: p < 100 && diffDays(today, a.plannedFinish) < 0,
          isMilestone: a.type === 'milestone',
        });
      }
    }
    return out;
  }, [db.activities, db.contractors, activeBuildings, buildingFilter, onlyDelayed, today]);

  const timeline = useMemo(() => {
    if (rows.length === 0) return { start: addDaysIso(today, -5), totalDays: 60 };
    const minD = rows.reduce((m, r) => (r.start < m ? r.start : m), rows[0].start);
    const maxD = rows.reduce((m, r) => (r.finish > m ? r.finish : m), rows[0].finish);
    const start = addDaysIso(minD, -4);
    return { start, totalDays: Math.max(40, diffDays(start, maxD) + 10) };
  }, [rows, today]);

  const pxPerDay = 10;
  const chartWidth = timeline.totalDays * pxPerDay;
  const rowH = 38;
  const todayPx = diffDays(timeline.start, today) * pxPerDay;

  const ticks = useMemo(() => {
    const arr: { d: number; label: string }[] = [];
    for (let d = 0; d < timeline.totalDays; d += 7) {
      arr.push({ d, label: addDaysIso(timeline.start, d).slice(5) });
    }
    return arr;
  }, [timeline]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="الجدول الزمني العام الموحد (Master Schedule)"
        description="عرض موحد لجميع جداول المباني السكنية في مخطط جانت واحد لمتابعة التزامن والتأخيرات على مستوى المكتب الهندسي."
      />

      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            value={buildingFilter}
            onChange={(e) => setBuildingFilter(e.target.value)}
          >
            <option value="all">جميع المباني ({activeBuildings.length})</option>
            {activeBuildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code ? `${b.code} - ` : ''}
                {b.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyDelayed}
              onChange={(e) => setOnlyDelayed(e.target.checked)}
            />
            عرض الأنشطة المتأخرة فقط
          </label>
        </div>
        <div className="text-xs text-slate-500">
          انقر على أي مبنى أو نشاط للانتقال مباشرة إلى جدوله الزمني التفصيلي
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={activeBuildings.length === 0 ? <Building2 className="w-6 h-6" /> : <CalendarRange className="w-6 h-6" />}
          title="لا توجد جداول زمنية للعرض"
          description="أضف مباني وأنشطة ليتم دمجها تلقائياً في الجدول العام الموحد."
          action={
            <PrimaryButton onClick={() => navigate(activeBuildings.length === 0 ? 'buildings' : 'wbs-activities')}>
              <Plus className="w-4 h-4" />
              {activeBuildings.length === 0 ? 'إضافة مبنى' : 'إضافة أنشطة'}
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col lg:flex-row">
          <div className="lg:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-l border-slate-200">
            <div className="h-9 bg-slate-50 border-b border-slate-200 px-3 flex items-center text-xs font-bold text-slate-700">
              المبنى / النشاط
            </div>
            <div className="divide-y divide-slate-100">
              {rows.map((r) => (
                <button
                  key={`${r.kind}-${r.id}`}
                  type="button"
                  style={{ height: rowH }}
                  onClick={() =>
                    navigate('scheduling', {
                      buildingId: r.kind === 'building' ? r.id : r.buildingId,
                      activityId: r.kind === 'activity' ? r.id : undefined,
                    })
                  }
                  className={`w-full px-3 flex items-center justify-between gap-2 text-right text-xs cursor-pointer hover:bg-blue-50/40 ${
                    r.kind === 'building' ? 'bg-slate-50/90 font-bold text-slate-950' : 'pr-6 text-slate-800'
                  }`}
                >
                  <span className="truncate">{r.label}</span>
                  <span className="font-mono text-[11px] tabular-nums shrink-0 text-[#15803d]">
                    {r.progress}%
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-x-auto" dir="ltr">
            <div style={{ width: chartWidth, minWidth: '100%' }} className="relative">
              <div className="h-9 bg-slate-50 border-b border-slate-200 relative">
                {ticks.map((t) => (
                  <div
                    key={t.d}
                    style={{ left: t.d * pxPerDay }}
                    className="absolute top-0 bottom-0 border-l border-slate-200 pl-1 flex items-center text-[10px] font-mono text-slate-500"
                  >
                    {t.label}
                  </div>
                ))}
              </div>
              <div className="relative" style={{ height: rows.length * rowH }}>
                {todayPx >= 0 && todayPx <= chartWidth && (
                  <div
                    style={{ left: todayPx }}
                    className="absolute top-0 bottom-0 w-px bg-red-500/80 z-20 pointer-events-none"
                  />
                )}
                {rows.map((r, i) => {
                  const left = diffDays(timeline.start, r.start) * pxPerDay;
                  const width = Math.max(8, (diffDays(r.start, r.finish) + 1) * pxPerDay);
                  return (
                    <div
                      key={`${r.kind}-${r.id}`}
                      style={{ top: i * rowH, height: rowH }}
                      className={`absolute left-0 right-0 border-b border-slate-100 ${
                        r.kind === 'building' ? 'bg-slate-50/50' : ''
                      }`}
                    >
                      {r.kind === 'building' ? (
                        <div
                          style={{ left, width, top: 13 }}
                          className="absolute h-2.5 bg-slate-800 rounded-xs overflow-hidden"
                          title={`${r.label}: ${r.start} → ${r.finish} (${r.progress}%)`}
                        >
                          <div className="h-full bg-[#15803d]" style={{ width: `${r.progress}%` }} />
                        </div>
                      ) : r.isMilestone ? (
                        <div
                          style={{ left: left - 5, top: 13 }}
                          className={`absolute w-3 h-3 rotate-45 ${
                            r.progress >= 100 ? 'bg-[#15803d]' : 'bg-[#1557b0]'
                          }`}
                          title={`${r.label} (${r.start})`}
                        />
                      ) : (
                        <div
                          style={{ left, width, top: 10 }}
                          className={`absolute h-4.5 rounded-xs overflow-hidden ${
                            r.isDelayed ? 'bg-red-600' : 'bg-[#1557b0]'
                          }`}
                          title={`${r.label}\n${r.start} → ${r.finish}\n${r.progress}%`}
                        >
                          <div className="h-full bg-[#15803d]" style={{ width: `${r.progress}%` }} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
