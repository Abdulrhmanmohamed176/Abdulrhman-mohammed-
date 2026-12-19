import React, { useEffect, useMemo, useState } from 'react';
import { PackageCheck, Plus, Download, Archive, Search } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { MaterialReceipt } from '../../types/mimar';
import { todayIso, uid } from '../../data/defaults';
import { calculateMaterialBalances } from '../../engine/calculations';
import { exportMaterialsExcel } from '../../engine/excelExport';
import {
  EmptyState,
  FormField,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../ui/Shared';

export function MaterialsModule() {
  const { db, updateDb, notify, requestConfirm, navigate, navTarget, clearNavTarget } = useMimar();
  const [buildingFilter, setBuildingFilter] = useState<'all' | string>('all');
  const [viewTab, setViewTab] = useState<'balances' | 'receipts'>('balances');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    buildingId: '',
    materialName: '',
    categoryId: '',
    quantityReceived: '',
    unitId: '',
    dateReceived: todayIso(),
    notes: '',
  });

  useEffect(() => {
    if (navTarget?.buildingId) {
      setBuildingFilter(navTarget.buildingId);
      clearNavTarget();
    }
  }, [navTarget, clearNavTarget]);

  if (!db) return null;

  const activeBuildings = db.buildings.filter((b) => !b.archived);
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const catMap = new Map(db.settings.materialCategories.map((c) => [c.id, c.label]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));

  const balances = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calculateMaterialBalances(db, buildingFilter).filter(
      (r) =>
        !q ||
        r.materialName.toLowerCase().includes(q) ||
        r.buildingLabel.toLowerCase().includes(q) ||
        r.categoryLabel.toLowerCase().includes(q)
    );
  }, [db, buildingFilter, search]);

  const receipts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.materialReceipts
      .filter((r) => !r.archived && (buildingFilter === 'all' || r.buildingId === buildingFilter))
      .filter(
        (r) =>
          !q ||
          r.materialName.toLowerCase().includes(q) ||
          (buildingMap.get(r.buildingId) || '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.dateReceived.localeCompare(a.dateReceived));
  }, [db.materialReceipts, buildingFilter, search, buildingMap]);

  const openCreate = () => {
    setForm({
      buildingId: buildingFilter !== 'all' ? buildingFilter : activeBuildings[0]?.id || '',
      materialName: '',
      categoryId: db.settings.materialCategories.find((c) => !c.archived)?.id || '',
      quantityReceived: '',
      unitId: db.settings.units.find((u) => !u.archived)?.id || '',
      dateReceived: todayIso(),
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.buildingId || !form.materialName.trim() || !form.quantityReceived) {
      notify('يرجى تحديد المبنى واسم المادة والكمية الواردة.', 'warning');
      return;
    }
    const rec: MaterialReceipt = {
      id: uid('mat'),
      buildingId: form.buildingId,
      materialName: form.materialName.trim(),
      categoryId: form.categoryId || null,
      quantityReceived: Number(form.quantityReceived) || 0,
      unitId: form.unitId || null,
      dateReceived: form.dateReceived,
      notes: form.notes.trim(),
      createdAt: new Date().toISOString(),
      archived: false,
    };
    updateDb((prev) => ({
      ...prev,
      materialReceipts: [rec, ...prev.materialReceipts],
    }));
    setModalOpen(false);
    notify('تم تسجيل توريد المادة وتحديث الرصيد تلقائياً.', 'success');
  };

  const handleArchiveReceipt = (r: MaterialReceipt) => {
    requestConfirm({
      title: `أرشفة حركة توريد "${r.materialName}"`,
      message: 'سيُعاد حساب الرصيد المسجل للمبنى بعد الأرشفة مع بقاء السجل في الأرشيف.',
      confirmLabel: 'أرشفة',
      variant: 'danger',
      onConfirm: () => {
        updateDb((prev) => ({
          ...prev,
          materialReceipts: prev.materialReceipts.map((x) =>
            x.id === r.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
          ),
        }));
        notify('تم نقل حركة التوريد إلى الأرشيف.', 'info');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="المواد والمخزون لكل مبنى"
        description="تسجيل مباشر للمواد الواردة والأرصدة المسجلة لكل مبنى بشكل مستقل — يُفصل الرصيد الفعلي المسجل عن الاستهلاك التقديري."
        actions={
          <>
            <SecondaryButton onClick={() => exportMaterialsExcel(db, buildingFilter)}>
              <Download className="w-4 h-4" />
              تصدير Excel
            </SecondaryButton>
            <SecondaryButton onClick={() => navigate('consumption-rates')}>
              معاملات الاستهلاك
            </SecondaryButton>
            <PrimaryButton onClick={openCreate} disabled={activeBuildings.length === 0}>
              <Plus className="w-4 h-4" />
              تسجيل مواد واردة
            </PrimaryButton>
          </>
        }
      />

      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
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
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
            <input
              className="pr-8 pl-3 py-1.5 text-sm border border-slate-300 rounded-md w-56"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم المادة..."
            />
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setViewTab('balances')}
            className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
              viewTab === 'balances' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            الأرصدة ({balances.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('receipts')}
            className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
              viewTab === 'receipts' ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
            }`}
          >
            سجل الوارد ({receipts.length})
          </button>
        </div>
      </div>

      {viewTab === 'balances' ? (
        balances.length === 0 ? (
          <EmptyState
            icon={<PackageCheck className="w-6 h-6" />}
            title="لا توجد أرصدة مواد مسجلة"
            description="سجّل أول حركة توريد مواد لأي مبنى ليبدأ النظام بحساب الأرصدة تلقائياً."
            action={
              activeBuildings.length > 0 ? (
                <PrimaryButton onClick={openCreate}>
                  <Plus className="w-4 h-4" />
                  تسجيل مواد واردة
                </PrimaryButton>
              ) : (
                <PrimaryButton onClick={() => navigate('buildings', { tab: 'new' })}>
                  إضافة مبنى أولاً
                </PrimaryButton>
              )
            }
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                  <tr>
                    <th className="text-right py-2.5 px-3 font-semibold">المبنى</th>
                    <th className="text-right py-2.5 px-3 font-semibold">المادة</th>
                    <th className="text-right py-2.5 px-3 font-semibold">الفئة</th>
                    <th className="text-center py-2.5 px-3 font-semibold">إجمالي الوارد المسجل</th>
                    <th className="text-center py-2.5 px-3 font-semibold">استهلاك تقديري (معاملات)</th>
                    <th className="text-center py-2.5 px-3 font-semibold">المتبقي المحسوب (تقديري)</th>
                    <th className="text-center py-2.5 px-3 font-semibold">الوحدة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {balances.map((m) => (
                    <tr key={m.key} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 text-xs text-slate-700">{m.buildingLabel}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-950">{m.materialName}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">{m.categoryLabel}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#15803d] tabular-nums">
                        {m.totalReceived}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-amber-700 tabular-nums">
                        {m.estimatedConsumption}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-center font-mono font-bold tabular-nums ${
                          m.calculatedRemaining < 0 ? 'text-red-700' : 'text-slate-950'
                        }`}
                      >
                        {m.calculatedRemaining}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs">{m.unitLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-600">
              ملاحظة: «الاستهلاك التقديري» يُحتسب حسابياً من معاملات الاستهلاك والكميات المنفذة فقط، ولا يمثل صرفاً مخزنياً فعلياً.
            </div>
          </div>
        )
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          {receipts.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">لا توجد حركات توريد مسجلة.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                  <tr>
                    <th className="text-right py-2.5 px-3 font-semibold">التاريخ</th>
                    <th className="text-right py-2.5 px-3 font-semibold">المبنى</th>
                    <th className="text-right py-2.5 px-3 font-semibold">المادة</th>
                    <th className="text-right py-2.5 px-3 font-semibold">الفئة</th>
                    <th className="text-center py-2.5 px-3 font-semibold">الكمية الواردة</th>
                    <th className="text-center py-2.5 px-3 font-semibold">الوحدة</th>
                    <th className="text-right py-2.5 px-3 font-semibold">ملاحظات</th>
                    <th className="text-right py-2.5 px-3 font-semibold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums" dir="ltr">
                        {r.dateReceived}
                      </td>
                      <td className="py-2.5 px-3 text-xs">{buildingMap.get(r.buildingId) || '—'}</td>
                      <td className="py-2.5 px-3 font-semibold">{r.materialName}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {r.categoryId ? catMap.get(r.categoryId) || '—' : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#15803d] tabular-nums">
                        {r.quantityReceived}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs">
                        {r.unitId ? unitMap.get(r.unitId) || '—' : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">{r.notes || '—'}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleArchiveReceipt(r)}
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          title="أرشفة"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="تسجيل توريد مواد وارد للمبنى"
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setModalOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSave}>تسجيل التوريد</PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="المبنى" required>
            <select
              className={inputClass}
              value={form.buildingId}
              onChange={(e) => setForm({ ...form, buildingId: e.target.value })}
              required
            >
              {activeBuildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code ? `${b.code} - ` : ''}
                  {b.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="اسم المادة" required hint="يمكنك اختيار من القائمة المقترحة أو كتابة اسم مخصص">
            <input
              list="mimar-materials-list"
              className={inputClass}
              value={form.materialName}
              onChange={(e) => setForm({ ...form, materialName: e.target.value })}
              placeholder="مثال: إسمنت بورتلاندي عادي"
              required
            />
            <datalist id="mimar-materials-list">
              {db.settings.materialNames
                .filter((m) => !m.archived)
                .map((m) => (
                  <option key={m.id} value={m.label} />
                ))}
            </datalist>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="الكمية الواردة" required>
              <input
                type="number"
                step="any"
                min="0"
                className={inputClass}
                value={form.quantityReceived}
                onChange={(e) => setForm({ ...form, quantityReceived: e.target.value })}
                required
              />
            </FormField>
            <FormField label="الوحدة">
              <select
                className={inputClass}
                value={form.unitId}
                onChange={(e) => setForm({ ...form, unitId: e.target.value })}
              >
                {db.settings.units
                  .filter((u) => !u.archived)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="تاريخ التوريد">
              <input
                type="date"
                className={inputClass}
                value={form.dateReceived}
                onChange={(e) => setForm({ ...form, dateReceived: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="فئة المادة">
            <select
              className={inputClass}
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            >
              <option value="">عام</option>
              {db.settings.materialCategories
                .filter((c) => !c.archived)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
            </select>
          </FormField>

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
