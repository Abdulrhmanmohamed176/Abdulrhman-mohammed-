import React, { useMemo, useState } from 'react';
import { CalendarClock, AlertTriangle, Users, Plus } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { addDaysIso, diffDays, formatIsoDate } from '../../engine/cpm';
import { detectContractorOverlaps } from '../../engine/calculations';
import { EmptyState, PageHeader, PrimaryButton, StatusText } from '../ui/Shared';

export function ContractorPlannerModule() {
  const { db, navigate } = useMimar();
  const [onlyConflicts, setOnlyConflicts] = useState(false);

  if (!db) return null;

  const activeContractors = db.contractors.filter((c) => !c.archived);
  const activeActivities = db.activities.filter((a) => !a.archived && a.contractorId);
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const statusMap = new Map(db.settings.contractorStatuses.map((s) => [s.id, s]));
  const today = formatIsoDate(new Date());

  const overlaps = useMemo(() => detectContractorOverlaps(db.activities), [db.activities]);
  const conflictContractorIds = useMemo(
    () => new Set(overlaps.map((o) => o.contractorId)),
    [overlaps]
  );

  const conflictActIds = useMemo(() => {
    const s = new Set<string>();
    for (const o of overlaps) {
      s.add(o.activityA.id);
      s.add(o.activityB.id);
    }
    return s;
  }, [overlaps]);

  const displayedContractors = onlyConflicts
    ? activeContractors.filter((c) => conflictContractorIds.has(c.id))
    : activeContractors;

  const timeline = useMemo(() => {
    if (activeActivities.length === 0) return { start: addDaysIso(today, -3), totalDays: 45 };
    const minD = activeActivities.reduce(
      (m, a) => (a.plannedStart < m ? a.plannedStart : m),
      activeActivities[0].plannedStart
    );
    const maxD = activeActivities.reduce(
      (m, a) => (a.plannedFinish > m ? a.plannedFinish : m),
      activeActivities[0].plannedFinish
    );
    const start = addDaysIso(minD, -3);
    return { start, totalDays: Math.max(40, diffDays(start, maxD) + 10) };
  }, [activeActivities, today]);

  const pxPerDay = 16;
  const chartWidth = timeline.totalDays * pxPerDay;
  const todayPx = diffDays(timeline.start, today) * pxPerDay;

  const ticks = useMemo(() => {
    const arr: { d: number; label: string }[] = [];
    for (let d = 0; d < timeline.totalDays; d += 3) {
      arr.push({ d, label: addDaysIso(timeline.start, d).slice(5) });
    }
    return arr;
  }, [timeline]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="مخطط المقاولين الموحد (Contractor Planner)"
        description="تظهر الأنشطة المسندة لكل مقاول تلقائياً عبر جميع المباني لرصد فترات الانشغال والفراغ وتداخل المواعيد."
      />

      {overlaps.length > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              تم رصد <strong>{overlaps.length}</strong> تداخل/تعارض في مواعيد المقاولين عبر المباني.
            </span>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyConflicts}
              onChange={(e) => setOnlyConflicts(e.target.checked)}
            />
            إظهار المقاولين الذين لديهم تداخل فقط
          </label>
        </div>
      )}

      {displayedContractors.length === 0 ? (
        <EmptyState
          icon={activeContractors.length === 0 ? <Users className="w-6 h-6" /> : <CalendarClock className="w-6 h-6" />}
          title={activeContractors.length === 0 ? 'لا يوجد مقاولون مسجلون' : 'لا توجد تداخلات'}
          description="أضف المقاولين وأسند إليهم أنشطة من قسم الأنشطة والهيكل WBS لتظهر تلقائياً على هذا المخطط."
          action={
            <PrimaryButton onClick={() => navigate('contractors', { tab: 'new' })}>
              <Plus className="w-4 h-4" />
              إضافة مقاول
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col lg:flex-row">
          {/* Contractor Rows Header */}
          <div className="lg:w-[250px] shrink-0 border-b lg:border-b-0 lg:border-l border-slate-200">
            <div className="h-10 bg-slate-50 border-b border-slate-200 px-3 flex items-center text-xs font-bold text-slate-700">
              المقاول / الحالة
            </div>
            <div className="divide-y divide-slate-100">
              {displayedContractors.map((c) => {
                const cActs = activeActivities.filter((a) => a.contractorId === c.id);
                const rowH = Math.max(54, Math.min(cActs.length, 6) * 32 + 16);
                const st = c.statusId ? statusMap.get(c.statusId) : null;
                return (
                  <div
                    key={c.id}
                    style={{ height: rowH }}
                    className="px-3 py-2 flex flex-col justify-center gap-0.5"
                  >
                    <div className="text-sm font-bold text-slate-950 truncate">{c.name}</div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <StatusText label={st?.label || '—'} tone={st?.color || 'slate'} />
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono tabular-nums">{cActs.length} نشاط</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Calendar Bars */}
          <div className="flex-1 overflow-x-auto" dir="ltr">
            <div style={{ width: chartWidth, minWidth: '100%' }} className="relative">
              <div className="h-10 bg-slate-50 border-b border-slate-200 relative">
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
              <div className="relative">
                {todayPx >= 0 && todayPx <= chartWidth && (
                  <div
                    style={{ left: todayPx }}
                    className="absolute top-0 bottom-0 w-px bg-red-500/80 z-20 pointer-events-none"
                  />
                )}
                {displayedContractors.map((c) => {
                  const cActs = activeActivities
                    .filter((a) => a.contractorId === c.id)
                    .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart));
                  const rowH = Math.max(54, Math.min(cActs.length, 6) * 32 + 16);

                  return (
                    <div
                      key={c.id}
                      style={{ height: rowH }}
                      className="relative border-b border-slate-100"
                    >
                      {cActs.length === 0 && (
                        <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                          متاح — لا توجد أنشطة مسندة
                        </div>
                      )}
                      {cActs.map((a, idx) => {
                        const left = diffDays(timeline.start, a.plannedStart) * pxPerDay;
                        const width = Math.max(
                          pxPerDay * 2,
                          (diffDays(a.plannedStart, a.plannedFinish) + 1) * pxPerDay
                        );
                        const isConflict = conflictActIds.has(a.id);
                        const top = 8 + (idx % 6) * 30;
                        const bLabel = buildingMap.get(a.buildingId) || '';
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => navigate('scheduling', { buildingId: a.buildingId, activityId: a.id })}
                            style={{ left, width, top }}
                            className={`absolute h-6 px-2 rounded-xs text-[10px] font-medium text-white flex items-center gap-1 overflow-hidden cursor-pointer z-10 ${
                              isConflict ? 'bg-amber-600 ring-1 ring-red-700' : 'bg-[#1557b0] hover:bg-[#0f3f82]'
                            }`}
                            title={`المقاول: ${c.name}\nالمبنى: ${bLabel}\nالنشاط: ${a.name}\n${a.plannedStart} → ${a.plannedFinish} (${a.durationDays} يوم)${isConflict ? '\nتوجد تداخلات زمنية!' : ''}`}
                          >
                            <span className="truncate">
                              {bLabel ? `[${bLabel}] ` : ''}
                              {a.name} ({a.durationDays}ي)
                            </span>
                          </button>
                        );
                      })}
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
