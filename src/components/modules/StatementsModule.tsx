import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Printer,
  Download,
  Eye,
  Edit3,
  Archive,
  Trash2,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import {
  ContractorStatement,
  StatementItem,
  StatementPrepStatus,
} from '../../types/mimar';
import { APP_LOGO_PATH, todayIso, uid } from '../../data/defaults';
import { formatCurrency, getActivityPhysicalProgress } from '../../engine/calculations';
import { exportStatementExcel } from '../../engine/excelExport';
import {
  EmptyState,
  FormField,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  StatusText,
  SuccessButton,
} from '../ui/Shared';

export function StatementsModule() {
  const { db, updateDb, notify, requestConfirm, navTarget, clearNavTarget } = useMimar();
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContractorStatement | null>(null);
  const [previewStmt, setPreviewStmt] = useState<ContractorStatement | null>(null);

  const [form, setForm] = useState({
    statementNumber: '',
    name: '',
    contractorId: '',
    buildingId: '',
    supervisingEngineer: '',
    statementDate: todayIso(),
    periodStart: todayIso(),
    periodEnd: todayIso(),
    scopeType: 'building' as ContractorStatement['scopeType'],
    prepStatus: 'draft' as StatementPrepStatus,
    notes: '',
    items: [] as StatementItem[],
  });

  useEffect(() => {
    if (!navTarget || !db) return;
    if (navTarget.buildingId) setBuildingFilter(navTarget.buildingId);
    if (navTarget.tab === 'new' || navTarget.activityId) {
      const act = navTarget.activityId
        ? db.activities.find((a) => a.id === navTarget.activityId)
        : null;
      const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));
      const nextNum = `ST-${String(db.statements.length + 1).padStart(3, '0')}`;
      setEditing(null);
      setForm({
        statementNumber: nextNum,
        name: act ? `مستخلص بند: ${act.name}` : `مستخلص جديد ${nextNum}`,
        contractorId: act?.contractorId || navTarget.contractorId || db.contractors.find((c) => !c.archived)?.id || '',
        buildingId: act?.buildingId || navTarget.buildingId || '',
        supervisingEngineer: db.company.supervisingEngineerDefault || '',
        statementDate: todayIso(),
        periodStart: act?.plannedStart || todayIso(),
        periodEnd: todayIso(),
        scopeType: act ? 'activity' : 'building',
        prepStatus: 'draft',
        notes: '',
        items: act
          ? [
              {
                id: uid('sitem'),
                activityId: act.id,
                itemName: act.name,
                itemDescription: act.description || '',
                quantity: act.executedQuantity,
                unitLabel: act.unitId ? unitMap.get(act.unitId) || '' : '',
                unitPrice: act.unitRate,
                totalCost:
                  act.executedQuantity !== null && act.unitRate !== null
                    ? Math.round(act.executedQuantity * act.unitRate * 100) / 100
                    : null,
                completionPercentage: getActivityPhysicalProgress(act),
                notes: '',
              },
            ]
          : [],
      });
      setFormOpen(true);
    }
    clearNavTarget();
  }, [navTarget, clearNavTarget, db]);

  if (!db) return null;

  const activeContractors = db.contractors.filter((c) => !c.archived);
  const activeBuildings = db.buildings.filter((b) => !b.archived);
  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.statements
      .filter((s) => !s.archived)
      .filter((s) => buildingFilter === 'all' || s.buildingId === buildingFilter)
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.statementNumber.toLowerCase().includes(q) ||
          (contractorMap.get(s.contractorId) || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.statementDate.localeCompare(a.statementDate));
  }, [db.statements, search, buildingFilter, contractorMap]);

  const openCreate = () => {
    const nextNum = `ST-${String(db.statements.length + 1).padStart(3, '0')}`;
    setEditing(null);
    setForm({
      statementNumber: nextNum,
      name: `مستخلص رقم ${nextNum}`,
      contractorId: activeContractors[0]?.id || '',
      buildingId: activeBuildings[0]?.id || '',
      supervisingEngineer: db.company.supervisingEngineerDefault || '',
      statementDate: todayIso(),
      periodStart: todayIso(),
      periodEnd: todayIso(),
      scopeType: 'building',
      prepStatus: 'draft',
      notes: '',
      items: [],
    });
    setFormOpen(true);
  };

  const openEdit = (s: ContractorStatement) => {
    setEditing(s);
    setForm({
      statementNumber: s.statementNumber,
      name: s.name,
      contractorId: s.contractorId,
      buildingId: s.buildingId || '',
      supervisingEngineer: s.supervisingEngineer,
      statementDate: s.statementDate,
      periodStart: s.periodStart,
      periodEnd: s.periodEnd,
      scopeType: s.scopeType,
      prepStatus: s.prepStatus,
      notes: s.notes,
      items: s.items.map((it) => ({ ...it })),
    });
    setFormOpen(true);
  };

  const addBlankItem = () => {
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: uid('sitem'),
          activityId: null,
          itemName: '',
          itemDescription: '',
          quantity: null,
          unitLabel: db.settings.units[0]?.label || '',
          unitPrice: null,
          totalCost: null,
          completionPercentage: 0,
          notes: '',
        },
      ],
    }));
  };

  const addFromActivity = (activityId: string) => {
    const act = db.activities.find((a) => a.id === activityId);
    if (!act) return;
    const qty = act.executedQuantity;
    const rate = act.unitRate;
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: uid('sitem'),
          activityId: act.id,
          itemName: act.name,
          itemDescription: act.description || '',
          quantity: qty,
          unitLabel: act.unitId ? unitMap.get(act.unitId) || '' : '',
          unitPrice: rate,
          totalCost: qty !== null && rate !== null ? Math.round(qty * rate * 100) / 100 : null,
          completionPercentage: getActivityPhysicalProgress(act),
          notes: '',
        },
      ],
    }));
  };

  const updateItemField = (
    idx: number,
    patch: Partial<StatementItem>
  ) => {
    setForm((prev) => {
      const next = prev.items.map((it, i) => {
        if (i !== idx) return it;
        const merged = { ...it, ...patch };
        if (merged.quantity !== null && merged.unitPrice !== null) {
          merged.totalCost = Math.round(merged.quantity * merged.unitPrice * 100) / 100;
        } else {
          merged.totalCost = null;
        }
        return merged;
      });
      return { ...prev, items: next };
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.contractorId) {
      notify('يرجى اختيار المقاول.', 'warning');
      return;
    }
    if (!form.name.trim()) {
      notify('يرجى إدخال اسم المستخلص.', 'warning');
      return;
    }
    const now = new Date().toISOString();
    const record: ContractorStatement = {
      id: editing ? editing.id : uid('stmt'),
      statementNumber: form.statementNumber.trim() || `ST-${db.statements.length + 1}`,
      name: form.name.trim(),
      contractorId: form.contractorId,
      buildingId: form.buildingId || null,
      supervisingEngineer: form.supervisingEngineer.trim(),
      statementDate: form.statementDate,
      periodStart: form.periodStart,
      periodEnd: form.periodEnd,
      scopeType: form.scopeType,
      prepStatus: form.prepStatus,
      printedAt: editing ? editing.printedAt : null,
      printCount: editing ? editing.printCount : 0,
      items: form.items,
      notes: form.notes.trim(),
      createdAt: editing ? editing.createdAt : now,
      updatedAt: now,
      archived: false,
    };

    updateDb((prev) => ({
      ...prev,
      statements: editing
        ? prev.statements.map((s) => (s.id === record.id ? record : s))
        : [record, ...prev.statements],
    }));
    setFormOpen(false);
    notify('تم حفظ المستخلص بنجاح. النسب والكميات محفوظة كسجل تاريخي مستقل.', 'success');
  };

  const markAsPrinted = (s: ContractorStatement) => {
    updateDb((prev) => ({
      ...prev,
      statements: prev.statements.map((x) =>
        x.id === s.id
          ? {
              ...x,
              prepStatus: 'printed',
              printedAt: new Date().toISOString(),
              printCount: (x.printCount || 0) + 1,
              updatedAt: new Date().toISOString(),
            }
          : x
      ),
    }));
    if (previewStmt && previewStmt.id === s.id) {
      setPreviewStmt({
        ...s,
        prepStatus: 'printed',
        printedAt: new Date().toISOString(),
        printCount: (s.printCount || 0) + 1,
      });
    }
    notify('تم تسجيل حالة المستخلص كـ "مطبوع" رسمياً.', 'success');
  };

  const handleArchive = (s: ContractorStatement) => {
    requestConfirm({
      title: `أرشفة المستخلص "${s.name}"`,
      message: 'سيبقى المستخلص محفوظاً في الأرشيف للرجوع التاريخي.',
      confirmLabel: 'أرشفة',
      variant: 'danger',
      onConfirm: () => {
        updateDb((prev) => ({
          ...prev,
          statements: prev.statements.map((x) =>
            x.id === s.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
          ),
        }));
        notify('تم نقل المستخلص إلى الأرشيف.', 'info');
      },
    });
  };

  // Official Statement Preview (IMPORTANT: Opening preview does NOT mark statement as printed!)
  if (previewStmt) {
    const pricedTotal = previewStmt.items.reduce((acc, it) => acc + (it.totalCost || 0), 0);
    const hasAnyPrice = previewStmt.items.some((it) => it.unitPrice !== null);
    const bLabel = previewStmt.buildingId ? buildingMap.get(previewStmt.buildingId) || '' : 'متعدد المباني';

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
          <div className="flex items-center gap-3">
            <SecondaryButton onClick={() => setPreviewStmt(null)}>
              <ArrowRight className="w-4 h-4" />
              رجوع للقائمة
            </SecondaryButton>
            <div className="text-xs text-slate-600">
              معاينة المستخلص لا تغير حالته إلى "مطبوع" تلقائياً — اضغط زر التسجيل أو الطباعة عند الإتمام.
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <SecondaryButton onClick={() => exportStatementExcel(db, previewStmt)}>
              <Download className="w-4 h-4" />
              Excel
            </SecondaryButton>
            {previewStmt.prepStatus !== 'printed' && (
              <SuccessButton onClick={() => markAsPrinted(previewStmt)}>
                <CheckCircle2 className="w-4 h-4" />
                تسجيل كمطبوع رسمياً
              </SuccessButton>
            )}
            <PrimaryButton onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              طباعة / تصدير PDF
            </PrimaryButton>
          </div>
        </div>

        {/* Printable A4 Arabic RTL Sheet */}
        <div className="print-container bg-white border border-slate-300 rounded-md p-8 max-w-4xl mx-auto space-y-6">
          <div className="flex items-start justify-between gap-4 pb-5 border-b-2 border-slate-900">
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-slate-950">{db.company.name}</h1>
              <div className="text-base font-bold text-[#1557b0]">{previewStmt.name}</div>
              <div className="text-xs text-slate-600 font-mono">
                رقم المستخلص: {previewStmt.statementNumber}
              </div>
            </div>
            <img
              src={db.company.logoDataUrl || APP_LOGO_PATH}
              alt={db.company.name}
              className="w-20 h-20 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm bg-slate-50 p-4 rounded border border-slate-200">
            <div>
              <div className="text-xs text-slate-500">المقاول</div>
              <div className="font-bold">{contractorMap.get(previewStmt.contractorId) || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">المبنى / رقم القطعة</div>
              <div className="font-bold">{bLabel}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">المهندس المشرف</div>
              <div className="font-bold">{previewStmt.supervisingEngineer || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">تاريخ المستخلص</div>
              <div className="font-mono">{previewStmt.statementDate}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">الفترة</div>
              <div className="font-mono text-xs" dir="ltr">
                {previewStmt.periodStart} → {previewStmt.periodEnd}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">الحالة</div>
              <div className="font-bold">
                {previewStmt.prepStatus === 'printed'
                  ? 'مطبوع رسمياً'
                  : previewStmt.prepStatus === 'prepared'
                    ? 'جاهز للطباعة'
                    : 'مسودة'}
              </div>
            </div>
          </div>

          <table className="w-full text-sm border border-slate-300 border-collapse">
            <thead className="bg-slate-100 text-xs">
              <tr>
                <th className="border border-slate-300 p-2 text-center w-10">م</th>
                <th className="border border-slate-300 p-2 text-right">اسم البند / الوصف</th>
                <th className="border border-slate-300 p-2 text-center">الكمية</th>
                <th className="border border-slate-300 p-2 text-center">الوحدة</th>
                <th className="border border-slate-300 p-2 text-center">سعر الوحدة</th>
                <th className="border border-slate-300 p-2 text-center">الإجمالي</th>
                <th className="border border-slate-300 p-2 text-center">نسبة الإنجاز %</th>
              </tr>
            </thead>
            <tbody>
              {previewStmt.items.map((it, idx) => (
                <tr key={it.id}>
                  <td className="border border-slate-300 p-2 text-center font-mono">{idx + 1}</td>
                  <td className="border border-slate-300 p-2">
                    <div className="font-semibold">{it.itemName}</div>
                    {it.itemDescription && <div className="text-xs text-slate-600">{it.itemDescription}</div>}
                  </td>
                  <td className="border border-slate-300 p-2 text-center font-mono tabular-nums">
                    {it.quantity ?? 'غير محدد'}
                  </td>
                  <td className="border border-slate-300 p-2 text-center">{it.unitLabel || '—'}</td>
                  <td className="border border-slate-300 p-2 text-center font-mono tabular-nums">
                    {formatCurrency(it.unitPrice, db.company.currency)}
                  </td>
                  <td className="border border-slate-300 p-2 text-center font-mono font-semibold tabular-nums">
                    {formatCurrency(it.totalCost, db.company.currency)}
                  </td>
                  <td className="border border-slate-300 p-2 text-center font-mono font-bold tabular-nums">
                    {it.completionPercentage}%
                  </td>
                </tr>
              ))}
            </tbody>
            {hasAnyPrice && (
              <tfoot>
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={5} className="border border-slate-300 p-2 text-left">
                    إجمالي البنود المسعّرة:
                  </td>
                  <td colSpan={2} className="border border-slate-300 p-2 text-center font-mono tabular-nums">
                    {formatCurrency(pricedTotal, db.company.currency)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>

          {previewStmt.notes && (
            <div className="text-sm border-t border-slate-200 pt-3">
              <div className="font-bold text-xs text-slate-600 mb-1">ملاحظات:</div>
              <p className="whitespace-pre-wrap">{previewStmt.notes}</p>
            </div>
          )}

          <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs print-avoid-break">
            <div className="border-t border-slate-400 pt-2">إعداد المهندس المشرف</div>
            <div className="border-t border-slate-400 pt-2">اعتماد إدارة المكتب</div>
            <div className="border-t border-slate-400 pt-2">توقيع المقاول</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="مستخلصات المقاولين"
        description="إنشاء مستخلصات مرنة لبند أو نشاط أو مقاول أو مبنى كامل — سعر الوحدة اختياري (يظهر «غير محدد»)، ونسبة الإنجاز تُحفظ تاريخياً دون تأثر بالتحديثات اللاحقة."
        actions={
          <PrimaryButton onClick={openCreate}>
            <Plus className="w-4 h-4" />
            إنشاء مستخلص جديد
          </PrimaryButton>
        }
      />

      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputClass} pr-9`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم المستخلص، الاسم، أو المقاول..."
          />
        </div>
        <select
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          value={buildingFilter}
          onChange={(e) => setBuildingFilter(e.target.value)}
        >
          <option value="all">جميع المباني</option>
          {activeBuildings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code ? `${b.code} - ` : ''}
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="w-6 h-6" />}
          title="لا توجد مستخلصات مسجلة"
          description="يمكنك إصدار مستخلص لمقاول كامل أو لنشاط واحد أو لمجموعة أنشطة في أي وقت."
          action={
            <PrimaryButton onClick={openCreate}>
              <Plus className="w-4 h-4" />
              إنشاء أول مستخلص
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-right py-2.5 px-3 font-semibold">الرقم</th>
                  <th className="text-right py-2.5 px-3 font-semibold">اسم المستخلص</th>
                  <th className="text-right py-2.5 px-3 font-semibold">المقاول</th>
                  <th className="text-right py-2.5 px-3 font-semibold">المبنى</th>
                  <th className="text-right py-2.5 px-3 font-semibold">التاريخ</th>
                  <th className="text-right py-2.5 px-3 font-semibold">عدد البنود</th>
                  <th className="text-right py-2.5 px-3 font-semibold">الإجمالي المسعّر</th>
                  <th className="text-right py-2.5 px-3 font-semibold">الحالة</th>
                  <th className="text-right py-2.5 px-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const total = s.items.reduce((acc, it) => acc + (it.totalCost || 0), 0);
                  const hasPrices = s.items.some((it) => it.totalCost !== null);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono text-xs">{s.statementNumber}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-950">{s.name}</td>
                      <td className="py-2.5 px-3">{contractorMap.get(s.contractorId) || '—'}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {s.buildingId ? buildingMap.get(s.buildingId) || '—' : 'متعدد المباني'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums" dir="ltr">
                        {s.statementDate}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{s.items.length}</td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums">
                        {hasPrices ? formatCurrency(total, db.company.currency) : 'غير محدد'}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusText
                          label={
                            s.prepStatus === 'printed'
                              ? `مطبوع (${s.printCount})`
                              : s.prepStatus === 'prepared'
                                ? 'جاهز'
                                : 'مسودة'
                          }
                          tone={s.prepStatus === 'printed' ? 'green' : s.prepStatus === 'prepared' ? 'blue' : 'amber'}
                        />
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewStmt(s)}
                            title="معاينة / طباعة"
                            className="p-1.5 text-slate-500 hover:text-[#1557b0] rounded cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportStatementExcel(db, s)}
                            title="تصدير Excel"
                            className="p-1.5 text-slate-500 hover:text-[#15803d] rounded cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            title="تعديل"
                            className="p-1.5 text-slate-500 hover:text-slate-950 rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(s)}
                            title="أرشفة"
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Statement Create/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `تعديل المستخلص: ${editing.statementNumber}` : 'إنشاء مستخلص مقاول جديد'}
        size="2xl"
        footer={
          <>
            <SecondaryButton onClick={() => setFormOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSave}>حفظ المستخلص</PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <FormField label="رقم المستخلص">
              <input
                className={`${inputClass} font-mono`}
                value={form.statementNumber}
                onChange={(e) => setForm({ ...form, statementNumber: e.target.value })}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="اسم المستخلص" required>
                <input
                  className={inputClass}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </FormField>
            </div>
            <FormField label="حالة الإعداد">
              <select
                className={inputClass}
                value={form.prepStatus}
                onChange={(e) => setForm({ ...form, prepStatus: e.target.value as StatementPrepStatus })}
              >
                <option value="draft">مسودة</option>
                <option value="prepared">جاهز للطباعة</option>
                <option value="printed">مطبوع</option>
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="المقاول" required>
              <select
                className={inputClass}
                value={form.contractorId}
                onChange={(e) => setForm({ ...form, contractorId: e.target.value })}
                required
              >
                <option value="">اختر المقاول...</option>
                {activeContractors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="المبنى / رقم القطعة (اختياري)">
              <select
                className={inputClass}
                value={form.buildingId}
                onChange={(e) => setForm({ ...form, buildingId: e.target.value })}
              >
                <option value="">متعدد المباني</option>
                {activeBuildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code ? `${b.code} - ` : ''}
                    {b.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="المهندس المشرف">
              <input
                className={inputClass}
                value={form.supervisingEngineer}
                onChange={(e) => setForm({ ...form, supervisingEngineer: e.target.value })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="تاريخ المستخلص">
              <input
                type="date"
                className={inputClass}
                value={form.statementDate}
                onChange={(e) => setForm({ ...form, statementDate: e.target.value })}
              />
            </FormField>
            <FormField label="بداية الفترة">
              <input
                type="date"
                className={inputClass}
                value={form.periodStart}
                onChange={(e) => setForm({ ...form, periodStart: e.target.value })}
              />
            </FormField>
            <FormField label="نهاية الفترة">
              <input
                type="date"
                className={inputClass}
                value={form.periodEnd}
                onChange={(e) => setForm({ ...form, periodEnd: e.target.value })}
              />
            </FormField>
          </div>

          {/* Items Table */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-950">بنود المستخلص</span>
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      addFromActivity(e.target.value);
                      e.target.value = '';
                    }
                  }}
                >
                  <option value="">+ إضافة من نشاط مسجل...</option>
                  {db.activities
                    .filter((a) => !a.archived && (!form.buildingId || a.buildingId === form.buildingId))
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.activityCode} — {a.name}
                      </option>
                    ))}
                </select>
                <SecondaryButton onClick={addBlankItem}>
                  <Plus className="w-3.5 h-3.5" />
                  بند يدوي
                </SecondaryButton>
              </div>
            </div>

            {form.items.length === 0 ? (
              <p className="text-xs text-slate-500 py-5 text-center border border-dashed border-slate-300 rounded-md">
                أضف بنوداً من الأنشطة المسجلة أو بنوداً يدوية. سعر الوحدة اختياري تماماً.
              </p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <tr>
                      <th className="p-2 text-right min-w-[160px]">اسم البند</th>
                      <th className="p-2 text-center w-20">الكمية</th>
                      <th className="p-2 text-center w-20">الوحدة</th>
                      <th className="p-2 text-center w-24">سعر الوحدة</th>
                      <th className="p-2 text-center w-24">الإجمالي</th>
                      <th className="p-2 text-center w-24">الإنجاز %</th>
                      <th className="p-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {form.items.map((it, idx) => (
                      <tr key={it.id}>
                        <td className="p-1.5">
                          <input
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                            value={it.itemName}
                            onChange={(e) => updateItemField(idx, { itemName: e.target.value })}
                            placeholder="اسم البند"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="any"
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono text-center"
                            value={it.quantity ?? ''}
                            onChange={(e) =>
                              updateItemField(idx, {
                                quantity: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            placeholder="—"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs text-center"
                            value={it.unitLabel}
                            onChange={(e) => updateItemField(idx, { unitLabel: e.target.value })}
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="any"
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono text-center"
                            value={it.unitPrice ?? ''}
                            onChange={(e) =>
                              updateItemField(idx, {
                                unitPrice: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            placeholder="غير محدد"
                          />
                        </td>
                        <td className="p-1.5 text-center font-mono tabular-nums text-slate-700">
                          {it.totalCost !== null ? it.totalCost : 'غير محدد'}
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-mono text-center"
                            value={it.completionPercentage}
                            onChange={(e) =>
                              updateItemField(idx, {
                                completionPercentage: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                              })
                            }
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))
                            }
                            className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <FormField label="ملاحظات">
            <textarea
              rows={2}
              className={inputClass}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
