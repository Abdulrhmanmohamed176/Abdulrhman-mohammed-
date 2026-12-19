import React, { useMemo, useState } from 'react';
import { Scale, Plus, Edit3, Archive } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { MaterialConsumptionRate } from '../../types/mimar';
import { uid } from '../../data/defaults';
import { calculateEstimatedConsumption } from '../../engine/calculations';
import {
  EmptyState,
  FormField,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../ui/Shared';

export function ConsumptionRatesModule() {
  const { db, updateDb, notify, requestConfirm } = useMimar();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialConsumptionRate | null>(null);
  const [buildingFilter, setBuildingFilter] = useState<'all' | string>('all');

  const [form, setForm] = useState({
    activityLabel: '',
    activityId: '',
    activityCategoryId: '',
    materialName: '',
    consumptionPerUnit: '',
    activityUnitLabel: 'م³',
    materialUnitLabel: 'شيكارة',
    notes: '',
  });

  if (!db) return null;

  const activeRates = db.consumptionRates.filter((r) => !r.archived);
  const activeBuildings = db.buildings.filter((b) => !b.archived);

  const estimates = useMemo(
    () => calculateEstimatedConsumption(db, buildingFilter),
    [db, buildingFilter]
  );

  const openCreate = () => {
    setEditing(null);
    setForm({
      activityLabel: '',
      activityId: '',
      activityCategoryId: '',
      materialName: '',
      consumptionPerUnit: '',
      activityUnitLabel: 'م³',
      materialUnitLabel: 'شيكارة',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: MaterialConsumptionRate) => {
    setEditing(r);
    setForm({
      activityLabel: r.activityLabel,
      activityId: r.activityId || '',
      activityCategoryId: r.activityCategoryId || '',
      materialName: r.materialName,
      consumptionPerUnit: String(r.consumptionPerUnit),
      activityUnitLabel: r.activityUnitLabel,
      materialUnitLabel: r.materialUnitLabel,
      notes: r.notes,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.materialName.trim() || !form.consumptionPerUnit) {
      notify('يرجى إدخال اسم المادة ومعامل الاستهلاك.', 'warning');
      return;
    }
    const rec: MaterialConsumptionRate = {
      id: editing ? editing.id : uid('rate'),
      activityLabel: form.activityLabel.trim() || 'نشاط مخصص',
      activityId: form.activityId || null,
      activityCategoryId: form.activityCategoryId || null,
      materialName: form.materialName.trim(),
      consumptionPerUnit: Number(form.consumptionPerUnit) || 0,
      activityUnitLabel: form.activityUnitLabel.trim(),
      materialUnitLabel: form.materialUnitLabel.trim(),
      notes: form.notes.trim(),
      createdAt: editing ? editing.createdAt : new Date().toISOString(),
      archived: false,
    };

    updateDb((prev) => ({
      ...prev,
      consumptionRates: editing
        ? prev.consumptionRates.map((x) => (x.id === rec.id ? rec : x))
        : [rec, ...prev.consumptionRates],
    }));
    setModalOpen(false);
    notify('تم حفظ معامل الاستهلاك التقديري بنجاح.', 'success');
  };

  const handleArchive = (r: MaterialConsumptionRate) => {
    requestConfirm({
      title: 'أرشفة معامل الاستهلاك',
      message: `سيتم إيقاف احتساب الاستهلاك التقديري لمادة "${r.materialName}" من هذا المعامل.`,
      confirmLabel: 'أرشفة',
      variant: 'danger',
      onConfirm: () => {
        updateDb((prev) => ({
          ...prev,
          consumptionRates: prev.consumptionRates.map((x) =>
            x.id === r.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
          ),
        }));
        notify('تمت أرشفة المعامل.', 'info');
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="معاملات استهلاك المواد"
        description="تقدير الكميات المطلوبة من المواد (إسمنت، رمل...) استناداً إلى الكميات المنفذة فعلياً. هذه القيم تقديرية حسابياً وليست صرفاً مخزنياً فعلياً."
        actions={
          <PrimaryButton onClick={openCreate}>
            <Plus className="w-4 h-4" />
            إضافة معامل استهلاك
          </PrimaryButton>
        }
      />

      {/* Configured Rates */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-sm font-bold text-slate-900">
          المعاملات المعرّفة ({activeRates.length})
        </div>
        {activeRates.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Scale className="w-6 h-6" />}
              title="لم تُضف معاملات استهلاك بعد"
              description="مثال: استهلاك الإسمنت لكل م³ مباني، أو استهلاك الرمل لكل م² لياسة."
              action={
                <PrimaryButton onClick={openCreate}>
                  <Plus className="w-4 h-4" />
                  إضافة أول معامل
                </PrimaryButton>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 text-slate-700 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-right py-2.5 px-3 font-semibold">النشاط / الكلمة المطابقة</th>
                  <th className="text-right py-2.5 px-3 font-semibold">المادة</th>
                  <th className="text-center py-2.5 px-3 font-semibold">معامل الاستهلاك</th>
                  <th className="text-right py-2.5 px-3 font-semibold">ملاحظات</th>
                  <th className="text-right py-2.5 px-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRates.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-950">{r.activityLabel}</td>
                    <td className="py-2.5 px-3">{r.materialName}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums">
                      {r.consumptionPerUnit} {r.materialUnitLabel} / {r.activityUnitLabel}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">{r.notes || '—'}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-1.5 text-slate-500 hover:text-slate-950 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchive(r)}
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Estimated Consumption Breakdown */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-bold text-slate-900">
            الاستهلاك التقديري المحسوب من الكميات المنفذة
          </span>
          <select
            className="px-3 py-1 text-xs border border-slate-300 rounded-md bg-white"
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
        {estimates.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            لا توجد حسابات استهلاك تقديري حالياً — تأكد من إدخال الكميات المنفذة في الأنشطة وربطها بالمعاملات.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/70 text-slate-700 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-right py-2.5 px-3 font-semibold">المبنى</th>
                  <th className="text-right py-2.5 px-3 font-semibold">النشاط</th>
                  <th className="text-center py-2.5 px-3 font-semibold">الكمية المنفذة</th>
                  <th className="text-right py-2.5 px-3 font-semibold">المادة</th>
                  <th className="text-center py-2.5 px-3 font-semibold">المعامل</th>
                  <th className="text-center py-2.5 px-3 font-semibold">الاستهلاك التقديري</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estimates.map((e, idx) => (
                  <tr key={`${e.rateId}-${e.activityId}-${idx}`}>
                    <td className="py-2.5 px-3 text-xs">{e.buildingLabel}</td>
                    <td className="py-2.5 px-3 font-medium">{e.activityName}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums">
                      {e.executedQuantity} {e.activityUnitLabel}
                    </td>
                    <td className="py-2.5 px-3">{e.materialName}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums">
                      {e.consumptionPerUnit}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-amber-700 tabular-nums">
                      {e.estimatedQuantity} {e.materialUnitLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'تعديل معامل الاستهلاك' : 'إضافة معامل استهلاك مادة'}
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setModalOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSave}>حفظ</PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="ربط بنشاط محدد (اختياري)">
            <select
              className={inputClass}
              value={form.activityId}
              onChange={(e) => {
                const act = db.activities.find((a) => a.id === e.target.value);
                setForm({
                  ...form,
                  activityId: e.target.value,
                  activityLabel: act ? act.name : form.activityLabel,
                });
              }}
            >
              <option value="">مطابقة بالتصنيف أو الاسم</option>
              {db.activities
                .filter((a) => !a.archived)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.activityCode} — {a.name}
                  </option>
                ))}
            </select>
          </FormField>

          <FormField
            label="اسم النشاط / عبارة المطابقة"
            required
            hint="مثال: مباني، لياسة، خرسانة..."
          >
            <input
              className={inputClass}
              value={form.activityLabel}
              onChange={(e) => setForm({ ...form, activityLabel: e.target.value })}
              placeholder="مباني بلوك"
              required
            />
          </FormField>

          <FormField label="اسم المادة" required>
            <input
              list="mimar-rate-materials"
              className={inputClass}
              value={form.materialName}
              onChange={(e) => setForm({ ...form, materialName: e.target.value })}
              placeholder="إسمنت بورتلاندي عادي"
              required
            />
            <datalist id="mimar-rate-materials">
              {db.settings.materialNames
                .filter((m) => !m.archived)
                .map((m) => (
                  <option key={m.id} value={m.label} />
                ))}
            </datalist>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="الكمية المستهلكة لكل وحدة" required>
              <input
                type="number"
                step="any"
                min="0"
                className={inputClass}
                value={form.consumptionPerUnit}
                onChange={(e) => setForm({ ...form, consumptionPerUnit: e.target.value })}
                placeholder="3.5"
                required
              />
            </FormField>
            <FormField label="وحدة المادة">
              <input
                className={inputClass}
                value={form.materialUnitLabel}
                onChange={(e) => setForm({ ...form, materialUnitLabel: e.target.value })}
                placeholder="شيكارة / م³"
              />
            </FormField>
            <FormField label="وحدة النشاط">
              <input
                className={inputClass}
                value={form.activityUnitLabel}
                onChange={(e) => setForm({ ...form, activityUnitLabel: e.target.value })}
                placeholder="م³ / م²"
              />
            </FormField>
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
