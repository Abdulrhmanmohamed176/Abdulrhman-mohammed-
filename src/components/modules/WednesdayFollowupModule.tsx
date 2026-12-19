import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Save, Plus, History } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { buildWednesdayFollowup, getLatestWednesdayIso } from '../../engine/calculations';
import { uid } from '../../data/defaults';
import {
  EmptyState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
} from '../ui/Shared';

export function WednesdayFollowupModule() {
  const { db, updateDb, notify, navigate } = useMimar();
  const [filterMode, setFilterMode] = useState<'pending' | 'completed_unbilled' | 'all'>('pending');
  const [viewingSnapshotId, setViewingSnapshotId] = useState<string | null>(null);

  if (!db) return null;

  const liveEntries = useMemo(() => buildWednesdayFollowup(db), [db]);

  const activeSnapshot = viewingSnapshotId
    ? db.weeklySnapshots.find((s) => s.id === viewingSnapshotId) || null
    : null;

  const sourceEntries = activeSnapshot ? activeSnapshot.entries : liveEntries;

  const displayed = useMemo(() => {
    return sourceEntries.filter((e) => {
      if (filterMode === 'pending') return !e.statementReached100;
      if (filterMode === 'completed_unbilled') return e.workCompleted && !e.statementReached100;
      return true;
    });
  }, [sourceEntries, filterMode]);

  const handleSaveSnapshot = () => {
    const wedDate = getLatestWednesdayIso();
    const snap = {
      id: uid('wsnap'),
      wednesdayDate: wedDate,
      recordedAt: new Date().toISOString(),
      notes: '',
      entries: liveEntries,
    };
    updateDb((prev) => ({
      ...prev,
      weeklySnapshots: [snap, ...prev.weeklySnapshots],
    }));
    notify(`تم حفظ سجل متابعة الأربعاء التاريخي بتاريخ ${wedDate}.`, 'success');
  };

  const statusLabel = (s: string) => {
    if (s === 'missing') return { label: 'بدون مستخلص', tone: 'red' as const };
    if (s === 'draft') return { label: 'مسودة', tone: 'amber' as const };
    if (s === 'partial') return { label: 'غير مكتمل', tone: 'amber' as const };
    if (s === 'prepared') return { label: 'جاهز ولم يُطبع', tone: 'blue' as const };
    return { label: 'مكتمل ومطبوع', tone: 'green' as const };
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="متابعة الأربعاء للمستخلصات"
        description="اليوم المعتمد للمتابعة الأسبوعية — يرصد الأعمال المكتملة أو الجزئية التي لم تصل مستخلصاتها إلى 100% بعد (الإنجاز الفعلي منفصل عن نسبة المستخلص)."
        actions={
          <PrimaryButton onClick={handleSaveSnapshot} disabled={liveEntries.length === 0}>
            <Save className="w-4 h-4" />
            حفظ سجل هذا الأربعاء
          </PrimaryButton>
        }
      />

      {/* Mode / History Selector */}
      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {([
            { id: 'pending', label: 'تحتاج مستخلص / غير مكتملة' },
            { id: 'completed_unbilled', label: 'منجزة 100% بدون مستخلص 100%' },
            { id: 'all', label: 'جميع البنود' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                filterMode === tab.id ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500" />
          <select
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            value={viewingSnapshotId || ''}
            onChange={(e) => setViewingSnapshotId(e.target.value || null)}
          >
            <option value="">العرض المباشر الحالي</option>
            {db.weeklySnapshots.map((sn) => (
              <option key={sn.id} value={sn.id}>
                سجل أربعاء تاريخي: {sn.wednesdayDate}
              </option>
            ))}
          </select>
        </div>
      </div>

      {displayed.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="w-6 h-6" />}
          title="لا توجد بنود معلقة في هذا التصنيف"
          description="عند تنفيذ أنشطة أو إسنادها لمقاولين ستظهر هنا تلقائياً لمقارنة نسبة الإنجاز الفعلي مع آخر نسبة مسجلة في المستخلصات."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-right py-2.5 px-3 font-semibold">المبنى</th>
                  <th className="text-right py-2.5 px-3 font-semibold">المقاول</th>
                  <th className="text-right py-2.5 px-3 font-semibold">النشاط / البند</th>
                  <th className="text-center py-2.5 px-3 font-semibold">الإنجاز الفعلي</th>
                  <th className="text-center py-2.5 px-3 font-semibold">آخر نسبة مستخلص</th>
                  <th className="text-center py-2.5 px-3 font-semibold">الفجوة</th>
                  <th className="text-center py-2.5 px-3 font-semibold">العمل مكتمل؟</th>
                  <th className="text-center py-2.5 px-3 font-semibold">المستخلص 100%؟</th>
                  <th className="text-right py-2.5 px-3 font-semibold">حالة الإعداد</th>
                  {!activeSnapshot && <th className="text-right py-2.5 px-3 font-semibold">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayed.map((row) => {
                  const st = statusLabel(row.statementStatus);
                  const gap = Math.round((row.actualProgressPct - row.latestStatementPct) * 10) / 10;
                  return (
                    <tr key={row.activityId} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {row.buildingLabel}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-800 whitespace-nowrap">
                        {row.contractorName}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-950">{row.activityName}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-bold text-[#15803d] tabular-nums">
                        {row.actualProgressPct}%
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-bold text-[#1557b0] tabular-nums">
                        {row.latestStatementPct}%
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-mono text-xs font-semibold tabular-nums ${
                          gap > 0 ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        {gap > 0 ? `+${gap}%` : `${gap}%`}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs">
                        {row.workCompleted ? (
                          <StatusText label="نعم" tone="green" />
                        ) : (
                          <span className="text-slate-500">لا</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs">
                        {row.statementReached100 ? (
                          <StatusText label="نعم" tone="green" />
                        ) : (
                          <StatusText label="لا" tone="amber" />
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusText label={st.label} tone={st.tone} />
                      </td>
                      {!activeSnapshot && (
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <SecondaryButton
                            className="py-1 px-2.5 text-xs"
                            onClick={() =>
                              navigate('statements', {
                                activityId: row.activityId,
                                buildingId: row.buildingId,
                                contractorId: row.contractorId || undefined,
                              })
                            }
                          >
                            <Plus className="w-3.5 h-3.5" />
                            إعداد مستخلص
                          </SecondaryButton>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
