import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Building2,
  Plus,
  Users,
  AlertTriangle,
  ArrowLeft,
  ClipboardCheck,
  CalendarClock,
  PackageCheck,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import {
  buildWednesdayFollowup,
  calculateMaterialBalances,
  getActivityPhysicalProgress,
  getBuildingProgress,
} from '../../engine/calculations';
import { diffDays, formatIsoDate } from '../../engine/cpm';
import {
  EmptyState,
  PageHeader,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  StatCell,
  StatusText,
} from '../ui/Shared';

export function DashboardModule() {
  const { db, navigate } = useMimar();
  if (!db) return null;

  const today = formatIsoDate(new Date());

  const stats = useMemo(() => {
    const activeBuildings = db.buildings.filter((b) => !b.archived);
    const activeActivities = db.activities.filter((a) => !a.archived);
    const activeContractors = db.contractors.filter((c) => !c.archived);

    let totalWeight = 0;
    let actualSum = 0;
    let plannedSum = 0;
    let inProgressCount = 0;
    const delayedActivities: typeof activeActivities = [];
    const upcomingMilestones: typeof activeActivities = [];

    for (const act of activeActivities) {
      const w = Math.max(1, act.durationDays || 1);
      const actual = getActivityPhysicalProgress(act);
      totalWeight += w;
      actualSum += actual * w;
      plannedSum += (act.plannedProgress || 0) * w;

      if (actual > 0 && actual < 100) inProgressCount++;
      if (actual < 100 && diffDays(today, act.plannedFinish) < 0) {
        delayedActivities.push(act);
      }
      if (act.type === 'milestone' && actual < 100 && diffDays(today, act.plannedFinish) >= -7) {
        upcomingMilestones.push(act);
      }
    }

    const overallActual = totalWeight > 0 ? Math.round((actualSum / totalWeight) * 10) / 10 : 0;
    const overallPlanned = totalWeight > 0 ? Math.round((plannedSum / totalWeight) * 10) / 10 : 0;

    // Contractor status counts based on status code or label
    const statusMap = new Map(db.settings.contractorStatuses.map((s) => [s.id, s]));
    let busyCount = 0;
    let availCount = 0;
    let waitMatCount = 0;
    let suspCount = 0;

    for (const c of activeContractors) {
      const st = c.statusId ? statusMap.get(c.statusId) : null;
      if (st?.code === 'busy') busyCount++;
      else if (st?.code === 'available') availCount++;
      else if (st?.code === 'waiting_materials') waitMatCount++;
      else if (st?.code === 'suspended') suspCount++;
    }

    // Wednesday statement follow-up metrics
    const wednesdayRows = buildWednesdayFollowup(db);
    const requiringPrep = wednesdayRows.filter(
      (r) => (r.workCompleted || r.actualProgressPct > r.latestStatementPct) && r.statementStatus === 'missing'
    );
    const incompleteStatements = wednesdayRows.filter(
      (r) => r.actualProgressPct > 0 && !r.statementReached100
    );

    // Building rows & chart data
    const buildingRows = activeBuildings.map((b) => {
      const prog = getBuildingProgress(db.activities, b.id);
      return {
        building: b,
        name: b.code ? `مبنى ${b.code}` : b.name,
        fullLabel: `${b.code ? b.code + ' - ' : ''}${b.name}`,
        ...prog,
      };
    });

    const materialBalances = calculateMaterialBalances(db, 'all');
    const recentIssues = db.issues
      .filter((i) => !i.archived)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);

    const upcomingImportant = activeActivities
      .filter((a) => getActivityPhysicalProgress(a) < 100 && diffDays(today, a.plannedStart) >= -2)
      .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart))
      .slice(0, 6);

    return {
      activeBuildings,
      activeActivities,
      activeContractors,
      overallActual,
      overallPlanned,
      inProgressCount,
      delayedActivities: delayedActivities.sort((a, b) => a.plannedFinish.localeCompare(b.plannedFinish)),
      upcomingMilestones: upcomingMilestones.sort((a, b) => a.plannedFinish.localeCompare(b.plannedFinish)),
      busyCount,
      availCount,
      waitMatCount,
      suspCount,
      requiringPrep,
      incompleteStatements,
      buildingRows,
      materialBalances,
      recentIssues,
      upcomingImportant,
    };
  }, [db, today]);

  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));

  const hasAnyData = stats.activeBuildings.length > 0 || stats.activeContractors.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`لوحة التحكم — ${db.company.name}`}
        description="ملخص حي ومباشر لجميع المباني السكنية، الجدولة، المقاولين، المستخلصات، والمواد من قاعدة البيانات الفعلية."
        actions={
          <>
            <SecondaryButton onClick={() => navigate('reports')}>تقرير دوري</SecondaryButton>
            <PrimaryButton onClick={() => navigate('buildings', { tab: 'new' })}>
              <Plus className="w-4 h-4" />
              إضافة مبنى
            </PrimaryButton>
          </>
        }
      />

      {!hasAnyData ? (
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title="ملف الشركة جاهز لبدء العمل"
          description="لا توجد مباني أو مقاولون مسجلون بعد. جميع الأرقام والرسوم البيانية في هذه اللوحة تُحتسب فعلياً من بياناتك المدخلة ولا تحتوي على أي إحصاءات وهمية."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <PrimaryButton onClick={() => navigate('buildings', { tab: 'new' })}>
                <Plus className="w-4 h-4" />
                إضافة أول مبنى
              </PrimaryButton>
              <SecondaryButton onClick={() => navigate('contractors', { tab: 'new' })}>
                <Users className="w-4 h-4" />
                إضافة مقاول
              </SecondaryButton>
            </div>
          }
        />
      ) : (
        <>
          {/* Primary KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-3">
            <StatCell
              label="إجمالي المباني النشطة"
              value={stats.activeBuildings.length}
              subtext={`${stats.activeActivities.length} نشاط ومعلَم`}
              tone="blue"
              onClick={() => navigate('buildings')}
            />
            <StatCell
              label="نسبة الإنجاز الفعلي العام"
              value={`${stats.overallActual}%`}
              subtext={`المخطط: ${stats.overallPlanned}%`}
              tone={stats.overallActual >= stats.overallPlanned ? 'green' : 'blue'}
              onClick={() => navigate('master-schedule')}
            />
            <StatCell
              label="أنشطة متأخرة"
              value={stats.delayedActivities.length}
              subtext="تجاوزت تاريخ الانتهاء المخطط"
              tone={stats.delayedActivities.length > 0 ? 'red' : 'green'}
              onClick={() => navigate('master-schedule')}
            />
            <StatCell
              label="أنشطة قيد التنفيذ"
              value={stats.inProgressCount}
              subtext={`مراحل فاصلة قادمة: ${stats.upcomingMilestones.length}`}
              tone="blue"
              onClick={() => navigate('wbs-activities')}
            />
            <StatCell
              label="مستخلصات تتطلب إعداد"
              value={stats.requiringPrep.length}
              subtext={`غير مكتملة 100%: ${stats.incompleteStatements.length}`}
              tone={stats.requiringPrep.length > 0 ? 'amber' : 'green'}
              onClick={() => navigate('wednesday-followup')}
            />
          </div>

          {/* Contractor Status Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCell
              label="مقاولون مشغولون حالياً"
              value={stats.busyCount}
              tone="blue"
              onClick={() => navigate('contractor-planner')}
            />
            <StatCell
              label="مقاولون متاحون"
              value={stats.availCount}
              tone="green"
              onClick={() => navigate('contractors')}
            />
            <StatCell
              label="مقاولون بانتظار مواد"
              value={stats.waitMatCount}
              tone={stats.waitMatCount > 0 ? 'amber' : 'slate'}
              onClick={() => navigate('contractors')}
            />
            <StatCell
              label="مقاولون موقوفون"
              value={stats.suspCount}
              tone={stats.suspCount > 0 ? 'red' : 'slate'}
              onClick={() => navigate('contractors')}
            />
          </div>

          {/* Charts & Building Overview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-md p-5 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-950">مقارنة الإنجاز المخطط مقابل الفعلي للمباني</h2>
                <button
                  type="button"
                  onClick={() => navigate('master-schedule')}
                  className="text-xs font-medium text-[#1557b0] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  عرض الجدول الموحد
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              {stats.buildingRows.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-10">
                  أضف مباني لعرض الرسم البياني.
                </div>
              ) : (
                <div className="h-[280px] w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.buildingRows} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#334155' }} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip
                        formatter={(val: unknown, name: unknown) => [
                          `${val}%`,
                          name === 'planned' ? 'المخطط %' : 'الفعلي %',
                        ]}
                      />
                      <Legend
                        formatter={(val) => (val === 'planned' ? 'النسبة المخططة' : 'النسبة الفعلية')}
                      />
                      <Bar dataKey="planned" name="planned" fill="#1557b0" radius={[3, 3, 0, 0]} maxBarSize={38} />
                      <Bar dataKey="actual" name="actual" fill="#15803d" radius={[3, 3, 0, 0]} maxBarSize={38} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="xl:col-span-5 bg-white border border-slate-200 rounded-md p-5 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-950">نظرة عامة على تقدم المباني</h2>
                <button
                  type="button"
                  onClick={() => navigate('buildings')}
                  className="text-xs font-medium text-[#1557b0] hover:underline cursor-pointer"
                >
                  جميع المباني
                </button>
              </div>
              <div className="divide-y divide-slate-100 overflow-y-auto max-h-[280px]">
                {stats.buildingRows.map((row) => (
                  <button
                    key={row.building.id}
                    type="button"
                    onClick={() => navigate('buildings', { buildingId: row.building.id })}
                    className="w-full py-3 text-right hover:bg-slate-50 px-2 rounded transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">{row.fullLabel}</span>
                      <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                        {row.actual}%
                      </span>
                    </div>
                    <ProgressBar value={row.actual} planned={row.planned} />
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span>مخطط {row.planned}%</span>
                      <span aria-hidden="true">·</span>
                      <span>مكتمل {row.completedCount}/{row.totalCount}</span>
                      {row.delayedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-700 font-medium">متأخر {row.delayedCount}</span>
                        </>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Operational Queues */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Delayed Activities */}
            <div className="bg-white border border-slate-200 rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-700" />
                  <h2 className="text-base font-bold text-slate-950">الأنشطة المتأخرة</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('master-schedule')}
                  className="text-xs font-medium text-[#1557b0] hover:underline cursor-pointer"
                >
                  فتح الجدول الزمني
                </button>
              </div>
              {stats.delayedActivities.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">لا توجد أنشطة متأخرة حالياً.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-xs">
                      <tr>
                        <th className="text-right py-2 px-2.5 font-semibold">النشاط</th>
                        <th className="text-right py-2 px-2.5 font-semibold">المبنى</th>
                        <th className="text-right py-2 px-2.5 font-semibold">الانتهاء المخطط</th>
                        <th className="text-right py-2 px-2.5 font-semibold">الفعلي</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.delayedActivities.slice(0, 6).map((act) => (
                        <tr
                          key={act.id}
                          onClick={() => navigate('scheduling', { buildingId: act.buildingId, activityId: act.id })}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2 px-2.5 font-medium text-slate-900">{act.name}</td>
                          <td className="py-2 px-2.5 text-slate-600 text-xs">
                            {buildingMap.get(act.buildingId) || ''}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-xs text-red-700 tabular-nums" dir="ltr">
                            {act.plannedFinish}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-xs tabular-nums">
                            {getActivityPhysicalProgress(act)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Wednesday Follow-up Preview */}
            <div className="bg-white border border-slate-200 rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#1557b0]" />
                  <h2 className="text-base font-bold text-slate-950">متابعة الأربعاء للمستخلصات</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('wednesday-followup')}
                  className="text-xs font-medium text-[#1557b0] hover:underline cursor-pointer"
                >
                  عرض الشاشة الكاملة
                </button>
              </div>
              {stats.incompleteStatements.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  لا توجد بنود منجزة أو قيد التنفيذ بدون تغطية مستخلصات مكتملة.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-slate-600 text-xs">
                      <tr>
                        <th className="text-right py-2 px-2.5 font-semibold">البند</th>
                        <th className="text-right py-2 px-2.5 font-semibold">المقاول</th>
                        <th className="text-right py-2 px-2.5 font-semibold">الفعلي</th>
                        <th className="text-right py-2 px-2.5 font-semibold">المستخلص</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {stats.incompleteStatements.slice(0, 6).map((row) => (
                        <tr
                          key={row.activityId}
                          onClick={() => navigate('wednesday-followup', { activityId: row.activityId })}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2 px-2.5 font-medium text-slate-900">{row.activityName}</td>
                          <td className="py-2 px-2.5 text-slate-600 text-xs">{row.contractorName}</td>
                          <td className="py-2 px-2.5 font-mono text-xs text-[#15803d] tabular-nums">
                            {row.actualProgressPct}%
                          </td>
                          <td className="py-2 px-2.5 font-mono text-xs text-amber-700 tabular-nums">
                            {row.latestStatementPct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Upcoming Important Activities */}
            <div className="bg-white border border-slate-200 rounded-md p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#1557b0]" />
                  <h2 className="text-base font-bold text-slate-950">الأنشطة والمراحل القادمة</h2>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('wbs-activities')}
                  className="text-xs font-medium text-[#1557b0] hover:underline cursor-pointer"
                >
                  إدارة الأنشطة
                </button>
              </div>
              {stats.upcomingImportant.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">لا توجد أنشطة قادمة مسجلة.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {stats.upcomingImportant.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => navigate('scheduling', { buildingId: act.buildingId, activityId: act.id })}
                      className="w-full py-2.5 px-2 flex items-center justify-between gap-3 text-right hover:bg-slate-50 rounded cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">{act.name}</div>
                        <div className="text-xs text-slate-500">
                          {buildingMap.get(act.buildingId) || ''}
                          {act.contractorId && contractorMap.get(act.contractorId)
                            ? ` · ${contractorMap.get(act.contractorId)}`
                            : ''}
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="font-mono text-xs text-slate-800 tabular-nums" dir="ltr">
                          {act.plannedStart}
                        </div>
                        {act.type === 'milestone' && (
                          <StatusText label="معلم / Milestone" tone="blue" />
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Materials & Recent Issues */}
            <div className="bg-white border border-slate-200 rounded-md p-5 space-y-5">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <PackageCheck className="w-4 h-4 text-[#15803d]" />
                    <h2 className="text-base font-bold text-slate-950">ملخص مخزون المواد</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('materials')}
                    className="text-xs font-medium text-[#1557b0] hover:underline cursor-pointer"
                  >
                    سجل المواد
                  </button>
                </div>
                {stats.materialBalances.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">لم تُسجل حركات توريد مواد بعد.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {stats.materialBalances.slice(0, 4).map((m) => (
                      <div key={m.key} className="py-2 flex items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900">{m.materialName}</span>
                          <span className="text-xs text-slate-500 mr-2">{m.buildingLabel}</span>
                        </div>
                        <span className="font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                          وارد: {m.totalReceived} {m.unitLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-slate-950">أحدث المشاكل والملاحظات</h2>
                  <button
                    type="button"
                    onClick={() => navigate('buildings')}
                    className="text-xs font-medium text-[#1557b0] hover:underline cursor-pointer"
                  >
                    المباني
                  </button>
                </div>
                {stats.recentIssues.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">لا توجد مشاكل أو عوائق مسجلة.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {stats.recentIssues.slice(0, 4).map((iss) => (
                      <div
                        key={iss.id}
                        onClick={() => navigate('buildings', { buildingId: iss.buildingId, tab: 'issues' })}
                        className="py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-slate-50 px-1 rounded"
                      >
                        <span className="font-medium text-slate-900 truncate">{iss.title}</span>
                        <StatusText
                          label={iss.resolved ? 'مغلق' : iss.severity === 'high' ? 'عاجل' : 'مفتوح'}
                          tone={iss.resolved ? 'green' : iss.severity === 'high' ? 'red' : 'amber'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
