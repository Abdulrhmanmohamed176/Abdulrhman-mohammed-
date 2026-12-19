import React, { useEffect, useMemo, useState } from 'react';
import { Users, Plus, Search, Edit3, Archive, CalendarClock } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { Contractor } from '../../types/mimar';
import { uid } from '../../data/defaults';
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

export function ContractorsModule() {
  const { db, updateDb, notify, requestConfirm, navigate, navTarget, clearNavTarget } = useMimar();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contractor | null>(null);
  const [form, setForm] = useState({
    name: '',
    specializationId: '',
    statusId: '',
    suspensionReason: '',
    notes: '',
  });

  useEffect(() => {
    if (navTarget?.tab === 'new') {
      openCreate();
      clearNavTarget();
    }
  }, [navTarget, clearNavTarget]);

  if (!db) return null;

  const specMap = new Map(db.settings.contractorSpecializations.map((s) => [s.id, s.label]));
  const statusMap = new Map(db.settings.contractorStatuses.map((s) => [s.id, s]));
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.contractors
      .filter((c) => !c.archived)
      .filter((c) => statusFilter === 'all' || c.statusId === statusFilter)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.specializationId && (specMap.get(c.specializationId) || '').toLowerCase().includes(q)) ||
          c.notes.toLowerCase().includes(q)
      );
  }, [db.contractors, search, statusFilter, specMap]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      specializationId: db.settings.contractorSpecializations.find((s) => !s.archived)?.id || '',
      statusId: db.settings.contractorStatuses.find((s) => s.code === 'available')?.id || '',
      suspensionReason: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (c: Contractor) => {
    setEditing(c);
    setForm({
      name: c.name,
      specializationId: c.specializationId || '',
      statusId: c.statusId || '',
      suspensionReason: c.suspensionReason || '',
      notes: c.notes,
    });
    setFormOpen(true);
  };

  const selectedStatusObj = form.statusId ? statusMap.get(form.statusId) : null;
  const isSuspended = selectedStatusObj?.code === 'suspended';

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      notify('يرجى إدخال اسم المقاول.', 'warning');
      return;
    }
    if (isSuspended && !form.suspensionReason.trim()) {
      notify('يرجى تسجيل سبب إيقاف المقاول.', 'warning');
      return;
    }
    const now = new Date().toISOString();
    if (editing) {
      updateDb((prev) => ({
        ...prev,
        contractors: prev.contractors.map((c) =>
          c.id === editing.id
            ? {
                ...c,
                name: form.name.trim(),
                specializationId: form.specializationId || null,
                statusId: form.statusId || null,
                suspensionReason: isSuspended ? form.suspensionReason.trim() : '',
                notes: form.notes.trim(),
                updatedAt: now,
              }
            : c
        ),
      }));
      notify('تم تحديث بيانات المقاول.', 'success');
    } else {
      const rec: Contractor = {
        id: uid('ctr'),
        name: form.name.trim(),
        specializationId: form.specializationId || null,
        statusId: form.statusId || null,
        suspensionReason: isSuspended ? form.suspensionReason.trim() : '',
        notes: form.notes.trim(),
        createdAt: now,
        updatedAt: now,
        archived: false,
      };
      updateDb((prev) => ({ ...prev, contractors: [...prev.contractors, rec] }));
      notify(`تمت إضافة المقاول "${rec.name}" بنجاح.`, 'success');
    }
    setFormOpen(false);
  };

  const handleArchive = (c: Contractor) => {
    requestConfirm({
      title: `أرشفة المقاول "${c.name}"`,
      message: 'ستبقى كافة مستخلصاته التاريخية وأنشطته السابقة محفوظة. يمكنك استعادته لاحقاً من الأرشيف.',
      confirmLabel: 'أرشفة',
      variant: 'danger',
      onConfirm: () => {
        updateDb((prev) => ({
          ...prev,
          contractors: prev.contractors.map((x) =>
            x.id === c.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
          ),
        }));
        notify('تم نقل المقاول إلى الأرشيف.', 'info');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="إدارة المقاولين"
        description="ملفات المقاولين المستقلين مع التخصصات والحالات المخصصة والمشاريع والأنشطة المسندة."
        actions={
          <>
            <SecondaryButton onClick={() => navigate('contractor-planner')}>
              <CalendarClock className="w-4 h-4 text-[#1557b0]" />
              مخطط المقاولين
            </SecondaryButton>
            <PrimaryButton onClick={openCreate}>
              <Plus className="w-4 h-4" />
              إضافة مقاول
            </PrimaryButton>
          </>
        }
      />

      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            className={`${inputClass} pr-9`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم المقاول أو التخصص..."
          />
        </div>
        <select
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">جميع الحالات</option>
          {db.settings.contractorStatuses
            .filter((s) => !s.archived)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="لا يوجد مقاولون مسجلون"
          description="أضف المقاولين لربطهم بالأنشطة في المباني المختلفة ومتابعتهم في مخطط المقاولين والمستخلصات."
          action={
            <PrimaryButton onClick={openCreate}>
              <Plus className="w-4 h-4" />
              إضافة أول مقاول
            </PrimaryButton>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-right py-2.5 px-3 font-semibold">اسم المقاول</th>
                  <th className="text-right py-2.5 px-3 font-semibold">التخصص</th>
                  <th className="text-right py-2.5 px-3 font-semibold">الحالة</th>
                  <th className="text-right py-2.5 px-3 font-semibold">المباني المسندة</th>
                  <th className="text-right py-2.5 px-3 font-semibold">عدد الأنشطة</th>
                  <th className="text-right py-2.5 px-3 font-semibold">ملاحظات / سبب إيقاف</th>
                  <th className="text-right py-2.5 px-3 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const st = c.statusId ? statusMap.get(c.statusId) : null;
                  const acts = db.activities.filter((a) => !a.archived && a.contractorId === c.id);
                  const bIds = Array.from(new Set(acts.map((a) => a.buildingId)));
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-950">{c.name}</td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {c.specializationId ? specMap.get(c.specializationId) || '—' : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusText label={st?.label || '—'} tone={st?.color || 'slate'} />
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {bIds.length > 0 ? bIds.map((id) => buildingMap.get(id)).join(' · ') : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs tabular-nums">{acts.length}</td>
                      <td className="py-2.5 px-3 text-xs text-slate-600 max-w-xs truncate">
                        {c.suspensionReason ? (
                          <span className="text-red-700 font-medium">سبب الإيقاف: {c.suspensionReason}</span>
                        ) : (
                          c.notes || '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="p-1.5 text-slate-500 hover:text-slate-950 rounded cursor-pointer"
                            title="تعديل"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(c)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                            title="أرشفة"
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'تعديل بيانات المقاول' : 'إضافة مقاول جديد'}
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setFormOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSave}>{editing ? 'حفظ التعديلات' : 'إضافة المقاول'}</PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="اسم المقاول" required>
            <input
              className={inputClass}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="التخصص">
              <select
                className={inputClass}
                value={form.specializationId}
                onChange={(e) => setForm({ ...form, specializationId: e.target.value })}
              >
                <option value="">غير محدد</option>
                {db.settings.contractorSpecializations
                  .filter((s) => !s.archived)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="الحالة الحالية">
              <select
                className={inputClass}
                value={form.statusId}
                onChange={(e) => setForm({ ...form, statusId: e.target.value })}
              >
                {db.settings.contractorStatuses
                  .filter((s) => !s.archived)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
              </select>
            </FormField>
          </div>
          {isSuspended && (
            <FormField label="سبب الإيقاف" required>
              <input
                className={inputClass}
                value={form.suspensionReason}
                onChange={(e) => setForm({ ...form, suspensionReason: e.target.value })}
                placeholder="وضح سبب إيقاف المقاول..."
                required
              />
            </FormField>
          )}
          <FormField label="ملاحظات">
            <textarea
              rows={3}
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
