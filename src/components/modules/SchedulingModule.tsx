import React, { useEffect, useMemo, useState } from 'react';
import {
  GanttChartSquare,
  Plus,
  Flag,
  AlertTriangle,
  Diamond,
  Building2,
  SlidersHorizontal,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { Activity, ScheduleBaseline } from '../../types/mimar';
import { uid } from '../../data/defaults';
import {
  addDaysIso,
  calculateCpm,
  computeDurationDays,
  diffDays,
  formatIsoDate,
} from '../../engine/cpm';
import { getActivityPhysicalProgress } from '../../engine/calculations';
import {
  EmptyState,
  FormField,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Shared';

type ZoomMode = 'day' | 'week' | 'month';

export function SchedulingModule() {
  const { db, updateDb, notify, navigate, navTarget, clearNavTarget } = useMimar();
  const activeBuildings = useMemo(
    () => (db ? db.buildings.filter((b) => !b.archived) : []),
    [db]
  );

  const [buildingId, setBuildingId] = useState('');
  const [zoom, setZoom] = useState<ZoomMode>('week');
  const [filterMode, setFilterMode] = useState<'all' | 'critical' | 'delayed' | 'milestone'>('all');
  const [showBaseline, setShowBaseline] = useState(true);
  const [baselineModalOpen, setBaselineModalOpen] = useState(false);
  const [baselineName, setBaselineName] = useState('');
  const [editingAct, setEditingAct] = useState<Activity | null>(null);
  const [editForm, setEditForm] = useState({
    plannedStart: '',
    plannedFinish: '',
    actualProgress: '0',
    plannedProgress: '0',
    delayReason: '',
  });

  useEffect(() => {
    if (!buildingId && activeBuildings.length > 0) setBuildingId(activeBuildings[0].id);
  }, [activeBuildings, buildingId]);

  useEffect(() => {
    if (navTarget?.buildingId) {
      setBuildingId(navTarget.buildingId);
      clearNavTarget();
    }
  }, [navTarget, clearNavTarget]);

  if (!db) return null;

  const buildingActivities = useMemo(
    () =>
      db.activities
        .filter((a) => !a.archived && a.buildingId === buildingId)
        .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart)),
    [db.activities, buildingId]
  );

  const buildingBaselines = useMemo(
    () => db.baselines.filter((bl) => bl.buildingId === buildingId),
    [db.baselines, buildingId]
  );
  const activeBaseline = buildingBaselines.find((bl) => bl.isActive) || null;

  const cpmMap = useMemo(
    () => calculateCpm(buildingActivities, db.dependencies, activeBaseline),
    [buildingActivities, db.dependencies, activeBaseline]
  );

  const filteredActivities = useMemo(() => {
    return buildingActivities.filter((a) => {
      const m = cpmMap.get(a.id);
      if (filterMode === 'critical') return m?.isCritical;
      if (filterMode === 'delayed') return m?.isDelayed;
      if (filterMode === 'milestone') return a.type === 'milestone';
      return true;
    });
  }, [buildingActivities, cpmMap, filterMode]);

  const timelineBounds = useMemo(() => {
    if (buildingActivities.length === 0) {
      const today = formatIsoDate(new Date());
      return { start: addDaysIso(today, -5), totalDays: 45 };
    }
    const allDates: string[] = [];
    for (const a of buildingActivities) {
      allDates.push(a.plannedStart, a.plannedFinish);
    }
    if (activeBaseline) {
      for (const s of activeBaseline.snapshots) {
        allDates.push(s.plannedStart, s.plannedFinish);
      }
    }
    const minDate = allDates.reduce((m, d) => (d < m ? d : m), allDates[0]);
    const maxDate = allDates.reduce((m, d) => (d > m ? d : m), allDates[0]);
    const start = addDaysIso(minDate, -4);
    const totalDays = Math.max(30, diffDays(start, maxDate) + 10);
    return { start, totalDays };
  }, [buildingActivities, activeBaseline]);

  const pxPerDay = zoom === 'day' ? 32 : zoom === 'week' ? 14 : 6;
  const chartWidth = timelineBounds.totalDays * pxPerDay;
  const rowHeight = 44;

  const baselineSnapMap = useMemo(() => {
    const map = new Map<string, { start: string; finish: string }>();
    if (activeBaseline) {
      for (const s of activeBaseline.snapshots) {
        map.set(s.activityId, { start: s.plannedStart, finish: s.plannedFinish });
      }
    }
    return map;
  }, [activeBaseline]);

  const todayOffsetPx = diffDays(timelineBounds.start, formatIsoDate(new Date())) * pxPerDay;

  const ticks = useMemo(() => {
    const arr: { offsetDays: number; label: string }[] = [];
    const step = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 30;
    for (let d = 0; d < timelineBounds.totalDays; d += step) {
      arr.push({
        offsetDays: d,
        label: addDaysIso(timelineBounds.start, d).slice(5),
      });
    }
    return arr;
  }, [timelineBounds, zoom]);

  const rowIndexMap = useMemo(() => {
    const m = new Map<string, number>();
    filteredActivities.forEach((a, i) => m.set(a.id, i));
    return m;
  }, [filteredActivities]);

  const handleCreateBaseline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buildingId || !baselineName.trim()) {
      notify('يرجى إدخال اسم خط الأساس (Baseline).', 'warning');
      return;
    }
    const bl: ScheduleBaseline = {
      id: uid('bl'),
      buildingId,
      name: baselineName.trim(),
      notes: '',
      createdAt: new Date().toISOString(),
      isActive: true,
      snapshots: buildingActivities.map((a) => ({
        activityId: a.id,
        plannedStart: a.plannedStart,
        plannedFinish: a.plannedFinish,
        durationDays: a.durationDays,
        plannedCost: a.plannedCost,
        plannedProgress: a.plannedProgress,
      })),
    };
    updateDb((prev) => ({
      ...prev,
      baselines: [
        ...prev.baselines.map((x) => (x.buildingId === buildingId ? { ...x, isActive: false } : x)),
        bl,
      ],
    }));
    setBaselineName('');
    setBaselineModalOpen(false);
    notify(`تم حفظ خط الأساس "${bl.name}" وتفعيله للمقارنة.`, 'success');
  };

  const openQuickEdit = (a: Activity) => {
    setEditingAct(a);
    setEditForm({
      plannedStart: a.plannedStart,
      plannedFinish: a.plannedFinish,
      actualProgress: String(getActivityPhysicalProgress(a)),
      plannedProgress: String(a.plannedProgress),
      delayReason: a.delayReason || '',
    });
  };

  const saveQuickEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAct) return;
    const isMilestone = editingAct.type === 'milestone';
    const finish = isMilestone ? editForm.plannedStart : editForm.plannedFinish;
    if (finish < editForm.plannedStart) {
      notify('تاريخ الانتهاء يجب أن يكون بعد أو يساوي البداية.', 'warning');
      return;
    }
    updateDb((prev) => ({
      ...prev,
      activities: prev.activities.map((x) =>
        x.id === editingAct.id
          ? {
              ...x,
              plannedStart: editForm.plannedStart,
              plannedFinish: finish,
              durationDays: computeDurationDays(editForm.plannedStart, finish, isMilestone),
              plannedProgress: Math.min(100, Math.max(0, Number(editForm.plannedProgress) || 0)),
              actualProgress: Math.min(100, Math.max(0, Number(editForm.actualProgress) || 0)),
              delayReason: editForm.delayReason.trim(),
              updatedAt: new Date().toISOString(),
            }
          : x
      ),
    }));
    setEditingAct(null);
    notify('تم تحديث الجدول الزمني وحساب المسار الحرج CPM.', 'success');
  };

  const criticalCount = Array.from(cpmMap.values()).filter((m) => m.isCritical).length;
  const delayedCount = Array.from(cpmMap.values()).filter((m) => m.isDelayed).length;

  if (activeBuildings.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="الجدول الزمني (Primavera P6 / CPM)" />
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title="لا توجد مباني مسجلة"
          description="أضف مبنى وأنشطة لإنشاء مخطط جانت التفاعلي وحساب المسار الحرج CPM."
          action={
            <PrimaryButton onClick={() => navigate('buildings', { tab: 'new' })}>
              <Plus className="w-4 h-4" />
              إضافة مبنى
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      <PageHeader
        title="الجدول الزمني للمبنى (Primavera P6 / CPM)"
        description="مخطط جانت تفاعلي مع المسار الحرج (Critical Path)، العلاقات المنطقية (FS/SS/FF/SF)، خطوط الأساس (Baselines)، وكشف التأخيرات."
        actions={
          <>
            <SecondaryButton onClick={() => setBaselineModalOpen(true)} disabled={buildingActivities.length === 0}>
              <Flag className="w-4 h-4 text-[#1557b0]" />
              حفظ خط أساس (Baseline)
            </SecondaryButton>
            <PrimaryButton onClick={() => navigate('wbs-activities', { buildingId })}>
              <Plus className="w-4 h-4" />
              إضافة أنشطة / علاقات
            </PrimaryButton>
          </>
        }
      />

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white font-semibold"
            value={buildingId}
            onChange={(e) => setBuildingId(e.target.value)}
          >
            {activeBuildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code ? `${b.code} - ` : ''}
                {b.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {([
              { id: 'all', label: `الكل (${buildingActivities.length})` },
              { id: 'critical', label: `المسار الحرج (${criticalCount})` },
              { id: 'delayed', label: `المتأخر (${delayedCount})` },
              { id: 'milestone', label: 'المعالم' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  filterMode === tab.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {buildingBaselines.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showBaseline}
                onChange={(e) => setShowBaseline(e.target.checked)}
              />
              <span>إظهار خط الأساس ({activeBaseline?.name})</span>
            </label>
          )}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['day', 'week', 'month'] as ZoomMode[]).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                  zoom === z ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                {z === 'day' ? 'يوم' : z === 'week' ? 'أسبوع' : 'شهر'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 px-1">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 bg-[#1557b0] rounded-xs inline-block" /> نشاط مخطط
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 bg-[#15803d] rounded-xs inline-block" /> الإنجاز الفعلي
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 bg-red-600 rounded-xs inline-block" /> مسار حرج / متأخر
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-1.5 bg-slate-400 rounded-xs inline-block" /> خط الأساس (Baseline)
        </span>
        <span className="text-slate-500">· انقر على أي نشاط أو شريط لتعديل التواريخ أو نسبة الإنجاز</span>
      </div>

      {filteredActivities.length === 0 ? (
        <EmptyState
          icon={<GanttChartSquare className="w-6 h-6" />}
          title="لا توجد أنشطة لعرضها في هذا الفلتر"
          description="أضف أنشطة إلى المبنى من قسم الأنشطة والهيكل WBS لبناء الجدول الزمني التفاعلي."
          action={
            <PrimaryButton onClick={() => navigate('wbs-activities', { buildingId })}>
              الذهاب إلى الأنشطة والهيكل WBS
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col lg:flex-row">
          {/* Frozen Data Grid Side */}
          <div className="lg:w-[440px] shrink-0 border-b lg:border-b-0 lg:border-l border-slate-200">
            <div className="h-10 bg-slate-50 border-b border-slate-200 grid grid-cols-12 items-center px-2 text-[11px] font-bold text-slate-700">
              <div className="col-span-5 pr-1">النشاط</div>
              <div className="col-span-2 text-center">المدة</div>
              <div className="col-span-2 text-center">الفعلي</div>
              <div className="col-span-1 text-center" title="Total Float">TF</div>
              <div className="col-span-2 text-center">الفارق</div>
            </div>
            <div className="divide-y divide-slate-100">
              {filteredActivities.map((a) => {
                const m = cpmMap.get(a.id);
                const actualPct = getActivityPhysicalProgress(a);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openQuickEdit(a)}
                    style={{ height: rowHeight }}
                    className="w-full grid grid-cols-12 items-center px-2 text-xs hover:bg-blue-50/40 transition-colors cursor-pointer text-right"
                  >
                    <div className="col-span-5 pr-1 min-w-0">
                      <div className="flex items-center gap-1 font-semibold text-slate-900 truncate">
                        {a.type === 'milestone' && <Diamond className="w-3 h-3 text-[#1557b0] shrink-0" />}
                        {m?.isDelayed && <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" />}
                        <span className="truncate">{a.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {a.activityCode}
                        {a.contractorId && contractorMap.get(a.contractorId)
                          ? ` · ${contractorMap.get(a.contractorId)}`
                          : ''}
                      </div>
                    </div>
                    <div className="col-span-2 text-center font-mono text-[11px] tabular-nums">
                      {a.durationDays}ي
                    </div>
                    <div className="col-span-2 text-center font-mono text-[11px] font-semibold tabular-nums text-[#15803d]">
                      {actualPct}%
                    </div>
                    <div
                      className={`col-span-1 text-center font-mono text-[11px] tabular-nums ${
                        m?.isCritical ? 'text-red-700 font-bold' : 'text-slate-600'
                      }`}
                    >
                      {m?.totalFloat ?? 0}
                    </div>
                    <div className="col-span-2 text-center">
                      {m?.hasCircularError ? (
                        <StatusText label="حلقة" tone="red" />
                      ) : activeBaseline ? (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            (m?.scheduleVarianceDays || 0) > 0
                              ? 'text-red-700 font-semibold'
                              : (m?.scheduleVarianceDays || 0) < 0
                                ? 'text-[#15803d]'
                                : 'text-slate-500'
                          }`}
                        >
                          {(m?.scheduleVarianceDays || 0) > 0
                            ? `+${m?.scheduleVarianceDays}`
                            : m?.scheduleVarianceDays || 0}
                          ي
                        </span>
                      ) : m?.isDelayed ? (
                        <span className="font-mono text-[10px] text-red-700 font-semibold">
                          -{m.delayDays}ي
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Gantt Timeline Side (LTR time axis for engineering clarity) */}
          <div className="flex-1 overflow-x-auto" dir="ltr">
            <div style={{ width: chartWidth, minWidth: '100%' }} className="relative">
              {/* Time Scale Header */}
              <div className="h-10 bg-slate-50 border-b border-slate-200 relative">
                {ticks.map((t) => (
                  <div
                    key={t.offsetDays}
                    style={{ left: t.offsetDays * pxPerDay }}
                    className="absolute top-0 bottom-0 border-l border-slate-200 pl-1.5 flex items-center text-[10px] font-mono text-slate-600 whitespace-nowrap"
                  >
                    {t.label}
                  </div>
                ))}
              </div>

              {/* Rows + SVG Connectors */}
              <div className="relative" style={{ height: filteredActivities.length * rowHeight }}>
                {/* Vertical Grid Lines */}
                {ticks.map((t) => (
                  <div
                    key={t.offsetDays}
                    style={{ left: t.offsetDays * pxPerDay }}
                    className="absolute top-0 bottom-0 border-l border-slate-100 pointer-events-none"
                  />
                ))}

                {/* Today Marker */}
                {todayOffsetPx >= 0 && todayOffsetPx <= chartWidth && (
                  <div
                    style={{ left: todayOffsetPx }}
                    className="absolute top-0 bottom-0 w-px bg-red-500/80 z-20 pointer-events-none"
                  >
                    <div className="bg-red-600 text-white text-[9px] font-mono px-1 rounded-xs -translate-x-1/2 -mt-0.5 whitespace-nowrap">
                      اليوم
                    </div>
                  </div>
                )}

                {/* Dependency Connectors SVG */}
                <svg
                  className="absolute inset-0 pointer-events-none z-10"
                  width={chartWidth}
                  height={filteredActivities.length * rowHeight}
                >
                  <defs>
                    <marker id="depArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
                    </marker>
                  </defs>
                  {db.dependencies.map((dep) => {
                    const pIdx = rowIndexMap.get(dep.predecessorId);
                    const sIdx = rowIndexMap.get(dep.successorId);
                    if (pIdx === undefined || sIdx === undefined) return null;
                    const pAct = filteredActivities[pIdx];
                    const sAct = filteredActivities[sIdx];
                    const pStartX = diffDays(timelineBounds.start, pAct.plannedStart) * pxPerDay;
                    const pEndX =
                      (diffDays(timelineBounds.start, pAct.plannedFinish) + (pAct.type === 'milestone' ? 0 : 1)) * pxPerDay;
                    const sStartX = diffDays(timelineBounds.start, sAct.plannedStart) * pxPerDay;
                    const sEndX =
                      (diffDays(timelineBounds.start, sAct.plannedFinish) + (sAct.type === 'milestone' ? 0 : 1)) * pxPerDay;

                    const x1 = dep.type === 'SS' || dep.type === 'SF' ? pStartX : pEndX;
                    const x2 = dep.type === 'FF' || dep.type === 'SF' ? sEndX : sStartX;
                    const y1 = pIdx * rowHeight + rowHeight / 2;
                    const y2 = sIdx * rowHeight + rowHeight / 2;
                    const midX = x1 + 10;

                    const path = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
                    return (
                      <path
                        key={dep.id}
                        d={path}
                        fill="none"
                        stroke="#64748b"
                        strokeWidth={1.2}
                        markerEnd="url(#depArrow)"
                      />
                    );
                  })}
                </svg>

                {/* Activity Bars */}
                {filteredActivities.map((a, idx) => {
                  const m = cpmMap.get(a.id);
                  const actualPct = getActivityPhysicalProgress(a);
                  const leftPx = diffDays(timelineBounds.start, a.plannedStart) * pxPerDay;
                  const widthPx =
                    a.type === 'milestone'
                      ? 14
                      : Math.max(pxPerDay, (diffDays(a.plannedStart, a.plannedFinish) + 1) * pxPerDay);

                  const base = baselineSnapMap.get(a.id);
                  const baseLeft = base ? diffDays(timelineBounds.start, base.start) * pxPerDay : 0;
                  const baseWidth = base
                    ? Math.max(6, (diffDays(base.start, base.finish) + 1) * pxPerDay)
                    : 0;

                  const barColor = m?.isDelayed
                    ? 'bg-red-600'
                    : m?.isCritical
                      ? 'bg-red-500'
                      : 'bg-[#1557b0]';

                  return (
                    <div
                      key={a.id}
                      style={{ top: idx * rowHeight, height: rowHeight }}
                      className="absolute left-0 right-0 border-b border-slate-100"
                    >
                      {/* Baseline Bar */}
                      {showBaseline && base && (
                        <div
                          style={{ left: baseLeft, width: baseWidth, bottom: 5 }}
                          className="absolute h-1.5 bg-slate-300 rounded-xs z-0"
                          title={`خط الأساس: ${base.start} ← ${base.finish}`}
                        />
                      )}

                      {/* Planned / Actual Bar or Milestone Diamond */}
                      {a.type === 'milestone' ? (
                        <button
                          type="button"
                          onClick={() => openQuickEdit(a)}
                          style={{ left: leftPx - 7, top: 14 }}
                          className={`absolute w-3.5 h-3.5 rotate-45 z-20 cursor-pointer border border-white ${
                            actualPct >= 100 ? 'bg-[#15803d]' : 'bg-[#1557b0]'
                          }`}
                          title={`${a.name} (${a.plannedStart})`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => openQuickEdit(a)}
                          style={{ left: leftPx, width: widthPx, top: 9 }}
                          className={`absolute h-5 rounded-xs overflow-hidden z-20 cursor-pointer hover:brightness-95 transition ${barColor}`}
                          title={`${a.name}\n${a.plannedStart} → ${a.plannedFinish}\nالإنجاز الفعلي: ${actualPct}%`}
                        >
                          <div
                            className="h-full bg-[#15803d]/95"
                            style={{ width: `${actualPct}%` }}
                          />
                          <span className="absolute inset-0 px-1.5 flex items-center text-[10px] font-medium text-white truncate drop-shadow-sm">
                            {a.name}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Baseline Modal */}
      <Modal
        open={baselineModalOpen}
        onClose={() => setBaselineModalOpen(false)}
        title="حفظ خط أساس جديد للجدول الزمني (Baseline)"
        size="sm"
        footer={
          <>
            <SecondaryButton onClick={() => setBaselineModalOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleCreateBaseline}>حفظ وتفعيل</PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleCreateBaseline} className="space-y-4">
          <FormField label="اسم خط الأساس" required hint="مثال: Baseline 01 — المعتمد قبل التنفيذ">
            <input
              className={inputClass}
              value={baselineName}
              onChange={(e) => setBaselineName(e.target.value)}
              placeholder="Baseline 01"
              required
            />
          </FormField>
          <p className="text-xs text-slate-600 leading-relaxed">
            سيتم حفظ لقطة كاملة لتواريخ ومدد وتكاليف جميع الأنشطة الحالية لهذا المبنى ({buildingActivities.length}{' '}
            نشاط) لمقارنة الانحراف الزمني (Schedule Variance) لاحقاً.
          </p>
        </form>
      </Modal>

      {/* Quick Activity Schedule Update Modal */}
      <Modal
        open={Boolean(editingAct)}
        onClose={() => setEditingAct(null)}
        title={`تحديث جدولة النشاط: ${editingAct?.name || ''}`}
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setEditingAct(null)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={saveQuickEdit}>
              <SlidersHorizontal className="w-4 h-4" />
              تحديث وحساب CPM
            </PrimaryButton>
          </>
        }
      >
        {editingAct && (
          <form onSubmit={saveQuickEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="تاريخ البداية المخطط">
                <input
                  type="date"
                  className={inputClass}
                  value={editForm.plannedStart}
                  onChange={(e) => setEditForm({ ...editForm, plannedStart: e.target.value })}
                  required
                />
              </FormField>
              <FormField label="تاريخ الانتهاء المخطط">
                <input
                  type="date"
                  className={inputClass}
                  disabled={editingAct.type === 'milestone'}
                  value={editingAct.type === 'milestone' ? editForm.plannedStart : editForm.plannedFinish}
                  onChange={(e) => setEditForm({ ...editForm, plannedFinish: e.target.value })}
                  required
                />
              </FormField>
              <FormField label="النسبة المخططة %">
                <input
                  type="number"
                  min="0"
                  max="100"
                  className={inputClass}
                  value={editForm.plannedProgress}
                  onChange={(e) => setEditForm({ ...editForm, plannedProgress: e.target.value })}
                />
              </FormField>
              <FormField label="النسبة الفعلية %">
                <input
                  type="number"
                  min="0"
                  max="100"
                  className={inputClass}
                  value={editForm.actualProgress}
                  onChange={(e) => setEditForm({ ...editForm, actualProgress: e.target.value })}
                />
              </FormField>
            </div>
            <FormField label="سبب التأخير (اختياري)">
              <input
                className={inputClass}
                value={editForm.delayReason}
                onChange={(e) => setEditForm({ ...editForm, delayReason: e.target.value })}
              />
            </FormField>
          </form>
        )}
      </Modal>
    </div>
  );
}
