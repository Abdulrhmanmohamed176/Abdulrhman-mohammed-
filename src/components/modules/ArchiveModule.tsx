import React, { useState } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { EmptyState, PageHeader, SecondaryButton } from '../ui/Shared';

type ArchiveCategory = 'buildings' | 'activities' | 'contractors' | 'statements' | 'materials' | 'rates';

export function ArchiveModule() {
  const { db, updateDb, notify } = useMimar();
  const [tab, setTab] = useState<ArchiveCategory>('buildings');

  if (!db) return null;

  const archivedBuildings = db.buildings.filter((x) => x.archived);
  const archivedActivities = db.activities.filter((x) => x.archived);
  const archivedContractors = db.contractors.filter((x) => x.archived);
  const archivedStatements = db.statements.filter((x) => x.archived);
  const archivedMaterials = db.materialReceipts.filter((x) => x.archived);
  const archivedRates = db.consumptionRates.filter((x) => x.archived);

  const tabs: { id: ArchiveCategory; label: string; count: number }[] = [
    { id: 'buildings', label: 'المباني', count: archivedBuildings.length },
    { id: 'activities', label: 'الأنشطة', count: archivedActivities.length },
    { id: 'contractors', label: 'المقاولون', count: archivedContractors.length },
    { id: 'statements', label: 'المستخلصات', count: archivedStatements.length },
    { id: 'materials', label: 'المواد الواردة', count: archivedMaterials.length },
    { id: 'rates', label: 'معاملات الاستهلاك', count: archivedRates.length },
  ];

  const restoreItem = (category: ArchiveCategory, id: string, label: string) => {
    updateDb((prev) => {
      if (category === 'buildings') {
        return { ...prev, buildings: prev.buildings.map((x) => (x.id === id ? { ...x, archived: false } : x)) };
      }
      if (category === 'activities') {
        return { ...prev, activities: prev.activities.map((x) => (x.id === id ? { ...x, archived: false } : x)) };
      }
      if (category === 'contractors') {
        return { ...prev, contractors: prev.contractors.map((x) => (x.id === id ? { ...x, archived: false } : x)) };
      }
      if (category === 'statements') {
        return { ...prev, statements: prev.statements.map((x) => (x.id === id ? { ...x, archived: false } : x)) };
      }
      if (category === 'materials') {
        return {
          ...prev,
          materialReceipts: prev.materialReceipts.map((x) => (x.id === id ? { ...x, archived: false } : x)),
        };
      }
      return {
        ...prev,
        consumptionRates: prev.consumptionRates.map((x) => (x.id === id ? { ...x, archived: false } : x)),
      };
    });
    notify(`تمت استعادة "${label}" من الأرشيف بنجاح.`, 'success');
  };

  const rows: { id: string; title: string; meta: string }[] = (() => {
    if (tab === 'buildings') {
      return archivedBuildings.map((b) => ({
        id: b.id,
        title: `${b.code ? b.code + ' - ' : ''}${b.name}`,
        meta: b.archivedAt ? new Date(b.archivedAt).toLocaleDateString('ar-EG') : '',
      }));
    }
    if (tab === 'activities') {
      return archivedActivities.map((a) => ({
        id: a.id,
        title: `${a.activityCode} — ${a.name}`,
        meta: a.archivedAt ? new Date(a.archivedAt).toLocaleDateString('ar-EG') : '',
      }));
    }
    if (tab === 'contractors') {
      return archivedContractors.map((c) => ({
        id: c.id,
        title: c.name,
        meta: c.archivedAt ? new Date(c.archivedAt).toLocaleDateString('ar-EG') : '',
      }));
    }
    if (tab === 'statements') {
      return archivedStatements.map((s) => ({
        id: s.id,
        title: `${s.statementNumber} — ${s.name}`,
        meta: s.statementDate,
      }));
    }
    if (tab === 'materials') {
      return archivedMaterials.map((m) => ({
        id: m.id,
        title: `${m.materialName} (${m.quantityReceived})`,
        meta: m.dateReceived,
      }));
    }
    return archivedRates.map((r) => ({
      id: r.id,
      title: `${r.activityLabel} — ${r.materialName}`,
      meta: `${r.consumptionPerUnit} ${r.materialUnitLabel}/${r.activityUnitLabel}`,
    }));
  })();

  return (
    <div className="space-y-5">
      <PageHeader
        title="إدارة الأرشيف"
        description="تحتفظ السجلات المؤرشفة بكافة علاقاتها التاريخية وتبقى ظاهرة في المستخلصات والتقارير القديمة مع استبعادها من قوائم الاختيار النشطة."
      />

      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'border-[#1557b0] text-[#1557b0]'
                : 'border-transparent text-slate-600 hover:text-slate-950'
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Archive className="w-6 h-6" />}
          title="لا توجد سجلات مؤرشفة في هذا القسم"
          description="عند أرشفة أي سجل للحفاظ على التاريخ الهندسي سيظهر هنا مع إمكانية الاستعادة في أي وقت."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
          {rows.map((r) => (
            <div key={r.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50">
              <div>
                <div className="font-semibold text-sm text-slate-900">{r.title}</div>
                {r.meta && <div className="text-xs text-slate-500 font-mono mt-0.5">{r.meta}</div>}
              </div>
              <SecondaryButton onClick={() => restoreItem(tab, r.id, r.title)}>
                <RotateCcw className="w-4 h-4 text-[#15803d]" />
                استعادة
              </SecondaryButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
