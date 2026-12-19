import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Edit3,
  Archive,
  ArrowRight,
  GanttChartSquare,
  ListTree,
  PackageCheck,
  FileSpreadsheet,
  Upload,
  AlertCircle,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { Building, IssueLog } from '../../types/mimar';
import { todayIso, uid } from '../../data/defaults';
import { readFileAsDataUrl } from '../../engine/mimarFile';
import {
  calculateMaterialBalances,
  getActivityPhysicalProgress,
  getBuildingProgress,
} from '../../engine/calculations';
import {
  EmptyState,
  FormField,
  inputClass,
  Modal,
  PageHeader,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  StatusText,
} from '../ui/Shared';

type DetailTab = 'overview' | 'activities' | 'materials' | 'statements' | 'issues' | 'photos';

export function BuildingsModule() {
  const { db, updateDb, notify, requestConfirm, navigate, navTarget, clearNavTarget } = useMimar();
  const [search, setSearch] = useState('');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('overview');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Building | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);

  const [form, setForm] = useState({
    code: '',
    name: '',
    ownerName: '',
    address: '',
    areaLocation: '',
    floorsCount: '',
    notes: '',
  });

  const [issueForm, setIssueForm] = useState({
    title: '',
    description: '',
    type: 'problem' as IssueLog['type'],
    severity: 'medium' as IssueLog['severity'],
    date: todayIso(),
    contractorId: '',
    activityId: '',
  });

  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoCaption, setPhotoCaption] = useState('');

  // Handle cross-module navigation targets
  useEffect(() => {
    if (!navTarget) return;
    if (navTarget.tab === 'new') {
      openCreate();
    }
    if (navTarget.buildingId) {
      setSelectedBuildingId(navTarget.buildingId);
      if (navTarget.tab === 'issues') setDetailTab('issues');
    }
    clearNavTarget();
  }, [navTarget, clearNavTarget]);

  if (!db) return null;

  const activeBuildings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.buildings
      .filter((b) => !b.archived)
      .filter(
        (b) =>
          !q ||
          b.name.toLowerCase().includes(q) ||
          b.code.toLowerCase().includes(q) ||
          b.ownerName.toLowerCase().includes(q) ||
          b.areaLocation.toLowerCase().includes(q)
      );
  }, [db.buildings, search]);

  const selectedBuilding = selectedBuildingId
    ? db.buildings.find((b) => b.id === selectedBuildingId) || null
    : null;

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      ownerName: '',
      address: '',
      areaLocation: '',
      floorsCount: '',
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (b: Building) => {
    setEditing(b);
    setForm({
      code: b.code,
      name: b.name,
      ownerName: b.ownerName,
      address: b.address,
      areaLocation: b.areaLocation,
      floorsCount: b.floorsCount ? String(b.floorsCount) : '',
      notes: b.notes,
    });
    setFormOpen(true);
  };

  const handleSaveBuilding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      notify('يرجى إدخال اسم المبنى.', 'warning');
      return;
    }
    const now = new Date().toISOString();
    if (editing) {
      updateDb((prev) => ({
        ...prev,
        buildings: prev.buildings.map((b) =>
          b.id === editing.id
            ? {
                ...b,
                code: form.code.trim(),
                name: form.name.trim(),
                ownerName: form.ownerName.trim(),
                address: form.address.trim(),
                areaLocation: form.areaLocation.trim(),
                floorsCount: form.floorsCount ? Number(form.floorsCount) : undefined,
                notes: form.notes.trim(),
                updatedAt: now,
              }
            : b
        ),
      }));
      notify('تم تحديث بيانات المبنى بنجاح.', 'success');
    } else {
      const newB: Building = {
        id: uid('bld'),
        code: form.code.trim(),
        name: form.name.trim(),
        ownerName: form.ownerName.trim(),
        address: form.address.trim(),
        areaLocation: form.areaLocation.trim(),
        floorsCount: form.floorsCount ? Number(form.floorsCount) : undefined,
        notes: form.notes.trim(),
        createdAt: now,
        updatedAt: now,
        archived: false,
      };
      updateDb((prev) => ({
        ...prev,
        buildings: [...prev.buildings, newB],
      }));
      notify(`تمت إضافة المبنى "${newB.name}" بنجاح.`, 'success');
    }
    setFormOpen(false);
  };

  const handleArchiveBuilding = (b: Building) => {
    requestConfirm({
      title: `أرشفة المبنى "${b.name}"`,
      message:
        'سيتم نقل المبنى إلى الأرشيف مع الاحتفاظ بجميع سجلاته التاريخية وجداوله ومستخلصاته ومواده كاملة. يمكن استعادته في أي وقت من قسم الأرشيف.',
      confirmLabel: 'نقل إلى الأرشيف',
      variant: 'danger',
      onConfirm: () => {
        updateDb((prev) => ({
          ...prev,
          buildings: prev.buildings.map((x) =>
            x.id === b.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
          ),
        }));
        if (selectedBuildingId === b.id) setSelectedBuildingId(null);
        notify('تم نقل المبنى إلى الأرشيف مع حفظ كافة ارتباطاته.', 'info');
      },
    });
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !selectedBuilding) return;
    try {
      const added = await Promise.all(
        Array.from(files).map(async (f) => ({
          id: uid('att'),
          entityType: 'building' as const,
          entityId: selectedBuilding.id,
          buildingId: selectedBuilding.id,
          fileName: f.name,
          mimeType: f.type || 'image/jpeg',
          sizeBytes: f.size,
          dataUrl: await readFileAsDataUrl(f),
          caption: photoCaption.trim(),
          uploadedAt: new Date().toISOString(),
        }))
      );
      updateDb((prev) => ({ ...prev, attachments: [...prev.attachments, ...added] }));
      setPhotoCaption('');
      notify(`تم حفظ ${added.length} مرفق/صورة داخل ملف الشركة .mimar بنجاح.`, 'success');
    } catch {
      notify('تعذر رفع الصورة المرفقة.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddIssue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuilding || !issueForm.title.trim()) {
      notify('يرجى إدخال عنوان المشكلة أو الملاحظة.', 'warning');
      return;
    }
    const rec: IssueLog = {
      id: uid('iss'),
      buildingId: selectedBuilding.id,
      activityId: issueForm.activityId || null,
      contractorId: issueForm.contractorId || null,
      title: issueForm.title.trim(),
      description: issueForm.description.trim(),
      type: issueForm.type,
      severity: issueForm.severity,
      date: issueForm.date,
      resolved: false,
      resolvedDate: null,
      createdAt: new Date().toISOString(),
      archived: false,
    };
    updateDb((prev) => ({ ...prev, issues: [rec, ...prev.issues] }));
    setIssueOpen(false);
    setIssueForm({
      title: '',
      description: '',
      type: 'problem',
      severity: 'medium',
      date: todayIso(),
      contractorId: '',
      activityId: '',
    });
    notify('تم تسجيل الملاحظة / المشكلة بنجاح.', 'success');
  };

  // Detailed Building View
  if (selectedBuilding) {
    const prog = getBuildingProgress(db.activities, selectedBuilding.id);
    const bActivities = db.activities.filter((a) => !a.archived && a.buildingId === selectedBuilding.id);
    const bMaterials = calculateMaterialBalances(db, selectedBuilding.id);
    const bStatements = db.statements.filter((s) => !s.archived && s.buildingId === selectedBuilding.id);
    const bIssues = db.issues
      .filter((i) => !i.archived && i.buildingId === selectedBuilding.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const bPhotos = db.attachments.filter((a) => !a.archived && a.buildingId === selectedBuilding.id);
    const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));

    const tabs: { id: DetailTab; label: string }[] = [
      { id: 'overview', label: 'نظرة عامة' },
      { id: 'activities', label: `الأنشطة (${bActivities.length})` },
      { id: 'materials', label: `المواد (${bMaterials.length})` },
      { id: 'statements', label: `المستخلصات (${bStatements.length})` },
      { id: 'issues', label: `المشاكل والملاحظات (${bIssues.length})` },
      { id: 'photos', label: `الصور والمرفقات (${bPhotos.length})` },
    ];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <SecondaryButton onClick={() => setSelectedBuildingId(null)}>
              <ArrowRight className="w-4 h-4" />
              رجوع للمباني
            </SecondaryButton>
            <div>
              <h1 className="text-xl font-bold text-slate-950">
                {selectedBuilding.code ? `${selectedBuilding.code} - ` : ''}
                {selectedBuilding.name}
              </h1>
              <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
                {selectedBuilding.ownerName && <span>المالك: {selectedBuilding.ownerName}</span>}
                {selectedBuilding.areaLocation && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{selectedBuilding.areaLocation}</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <SecondaryButton onClick={() => navigate('scheduling', { buildingId: selectedBuilding.id })}>
              <GanttChartSquare className="w-4 h-4 text-[#1557b0]" />
              الجدول الزمني للمبنى
            </SecondaryButton>
            <SecondaryButton onClick={() => navigate('wbs-activities', { buildingId: selectedBuilding.id })}>
              <ListTree className="w-4 h-4 text-[#1557b0]" />
              الهيكل والأنشطة
            </SecondaryButton>
            <SecondaryButton onClick={() => openEdit(selectedBuilding)}>
              <Edit3 className="w-4 h-4" />
              تعديل
            </SecondaryButton>
          </div>
        </div>

        {/* Building Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDetailTab(t.id)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                detailTab === t.id
                  ? 'border-[#1557b0] text-[#1557b0]'
                  : 'border-transparent text-slate-600 hover:text-slate-950'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {detailTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-md p-5 space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-slate-900">تقدم التنفيذ الفعلي للمبنى</span>
                  <span className="font-mono font-bold text-slate-950 tabular-nums">{prog.actual}%</span>
                </div>
                <ProgressBar value={prog.actual} planned={prog.planned} height="h-3" />
                <div className="text-xs text-slate-500">
                  المخطط: {prog.planned}% · المكتمل: {prog.completedCount} من {prog.totalCount} نشاط ·
                  المتأخر: {prog.delayedCount}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
                <div>
                  <div className="text-xs text-slate-500">رقم / رمز المبنى</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{selectedBuilding.code || '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">اسم المالك</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{selectedBuilding.ownerName || '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">المنطقة / الموقع</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{selectedBuilding.areaLocation || '—'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">العنوان التفصيلي</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{selectedBuilding.address || '—'}</div>
                </div>
              </div>

              {selectedBuilding.notes && (
                <div className="pt-4 border-t border-slate-100">
                  <div className="text-xs text-slate-500 mb-1">ملاحظات</div>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{selectedBuilding.notes}</p>
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-950">روابط سريعة للمبنى</h3>
              <button
                type="button"
                onClick={() => navigate('materials', { buildingId: selectedBuilding.id })}
                className="w-full flex items-center justify-between p-3 text-sm border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <PackageCheck className="w-4 h-4 text-[#15803d]" />
                  تسجيل توريد مواد
                </span>
                <span className="font-mono text-xs text-slate-500">{bMaterials.length}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('statements', { buildingId: selectedBuilding.id })}
                className="w-full flex items-center justify-between p-3 text-sm border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FileSpreadsheet className="w-4 h-4 text-[#1557b0]" />
                  مستخلصات المبنى
                </span>
                <span className="font-mono text-xs text-slate-500">{bStatements.length}</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('reports', { buildingId: selectedBuilding.id })}
                className="w-full flex items-center justify-between p-3 text-sm border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <span className="font-medium text-[#1557b0]">إصدار تقرير خاص بهذا المبنى</span>
              </button>
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleArchiveBuilding(selectedBuilding)}
                  className="text-xs text-red-700 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  أرشفة هذا المبنى
                </button>
              </div>
            </div>
          </div>
        )}

        {detailTab === 'activities' && (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold">أنشطة المبنى</span>
              <PrimaryButton onClick={() => navigate('wbs-activities', { buildingId: selectedBuilding.id })}>
                <Plus className="w-4 h-4" />
                إدارة وإضافة أنشطة
              </PrimaryButton>
            </div>
            {bActivities.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">لا توجد أنشطة مضافة لهذا المبنى بعد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs">
                    <tr>
                      <th className="text-right py-2.5 px-3 font-semibold">الرمز</th>
                      <th className="text-right py-2.5 px-3 font-semibold">النشاط</th>
                      <th className="text-right py-2.5 px-3 font-semibold">المقاول</th>
                      <th className="text-right py-2.5 px-3 font-semibold">البداية</th>
                      <th className="text-right py-2.5 px-3 font-semibold">النهاية</th>
                      <th className="text-right py-2.5 px-3 font-semibold">الإنجاز الفعلي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bActivities.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600">{a.activityCode}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{a.name}</td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {a.contractorId ? contractorMap.get(a.contractorId) || '—' : 'غير مسند'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums" dir="ltr">
                          {a.plannedStart}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums" dir="ltr">
                          {a.plannedFinish}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs font-semibold tabular-nums">
                          {getActivityPhysicalProgress(a)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {detailTab === 'materials' && (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold">مخزون المواد الخاص بالمبنى</span>
              <PrimaryButton onClick={() => navigate('materials', { buildingId: selectedBuilding.id })}>
                إدارة المواد وتسجيل وارد
              </PrimaryButton>
            </div>
            {bMaterials.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">لا توجد مواد مسجلة لهذا المبنى.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs">
                    <tr>
                      <th className="text-right py-2.5 px-3 font-semibold">المادة</th>
                      <th className="text-right py-2.5 px-3 font-semibold">إجمالي الوارد</th>
                      <th className="text-right py-2.5 px-3 font-semibold">استهلاك تقديري</th>
                      <th className="text-right py-2.5 px-3 font-semibold">المتبقي المحسوب</th>
                      <th className="text-right py-2.5 px-3 font-semibold">الوحدة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bMaterials.map((m) => (
                      <tr key={m.key}>
                        <td className="py-2.5 px-3 font-medium">{m.materialName}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">{m.totalReceived}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-amber-700">
                          {m.estimatedConsumption}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold tabular-nums">
                          {m.calculatedRemaining}
                        </td>
                        <td className="py-2.5 px-3">{m.unitLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {detailTab === 'statements' && (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold">مستخلصات المقاولين الخاصة بالمبنى</span>
              <PrimaryButton onClick={() => navigate('statements', { buildingId: selectedBuilding.id })}>
                إدارة المستخلصات
              </PrimaryButton>
            </div>
            {bStatements.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">لا توجد مستخلصات مرتبطة بهذا المبنى.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs">
                    <tr>
                      <th className="text-right py-2.5 px-3 font-semibold">الرقم</th>
                      <th className="text-right py-2.5 px-3 font-semibold">اسم المستخلص</th>
                      <th className="text-right py-2.5 px-3 font-semibold">المقاول</th>
                      <th className="text-right py-2.5 px-3 font-semibold">التاريخ</th>
                      <th className="text-right py-2.5 px-3 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bStatements.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3 font-mono text-xs">{s.statementNumber}</td>
                        <td className="py-2.5 px-3 font-medium">{s.name}</td>
                        <td className="py-2.5 px-3">{contractorMap.get(s.contractorId) || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums" dir="ltr">
                          {s.statementDate}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusText
                            label={
                              s.prepStatus === 'printed'
                                ? 'مطبوع'
                                : s.prepStatus === 'prepared'
                                  ? 'جاهز'
                                  : 'مسودة'
                            }
                            tone={s.prepStatus === 'printed' ? 'green' : s.prepStatus === 'prepared' ? 'blue' : 'amber'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {detailTab === 'issues' && (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold">المشاكل والعوائق والملاحظات الميدانية</span>
              <PrimaryButton onClick={() => setIssueOpen(true)}>
                <Plus className="w-4 h-4" />
                تسجيل مشكلة / ملاحظة
              </PrimaryButton>
            </div>
            {bIssues.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">لا توجد مشاكل أو ملاحظات مسجلة لهذا المبنى.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bIssues.map((iss) => (
                  <div key={iss.id} className="p-4 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <AlertCircle
                          className={`w-4 h-4 ${
                            iss.resolved ? 'text-[#15803d]' : iss.severity === 'high' ? 'text-red-700' : 'text-amber-600'
                          }`}
                        />
                        <span className="font-bold text-sm text-slate-950">{iss.title}</span>
                        <StatusText
                          label={iss.resolved ? 'تم الحل' : iss.severity === 'high' ? 'عاجل' : iss.severity === 'medium' ? 'متوسط' : 'منخفض'}
                          tone={iss.resolved ? 'green' : iss.severity === 'high' ? 'red' : 'amber'}
                        />
                      </div>
                      {iss.description && <p className="text-sm text-slate-600">{iss.description}</p>}
                      <div className="text-xs text-slate-500 font-mono" dir="ltr">
                        {iss.date}
                      </div>
                    </div>
                    <SecondaryButton
                      onClick={() => {
                        updateDb((prev) => ({
                          ...prev,
                          issues: prev.issues.map((x) =>
                            x.id === iss.id
                              ? { ...x, resolved: !x.resolved, resolvedDate: !x.resolved ? todayIso() : null }
                              : x
                          ),
                        }));
                      }}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {iss.resolved ? 'إعادة فتح' : 'تم الحل'}
                    </SecondaryButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {detailTab === 'photos' && (
          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
            <div className="flex flex-wrap items-end gap-3 pb-4 border-b border-slate-200">
              <div className="flex-1 min-w-[220px]">
                <FormField label="وصف الصورة / المرفق (اختياري)">
                  <input
                    type="text"
                    className={inputClass}
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="مثال: صب سقف الدور الأول..."
                  />
                </FormField>
              </div>
              <PrimaryButton onClick={() => photoInputRef.current?.click()}>
                <Upload className="w-4 h-4" />
                رفع صور / مرفقات داخل .mimar
              </PrimaryButton>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*,.pdf"
                multiple
                className="hidden"
                onChange={handleUploadPhoto}
              />
            </div>

            {bPhotos.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                لا توجد صور أو مرفقات مضافة. جميع المرفقات تُخزّن داخلياً داخل ملف .mimar وتنتقل معه عند نقله لأي جهاز.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {bPhotos.map((att) => (
                  <div key={att.id} className="border border-slate-200 rounded-md overflow-hidden bg-white">
                    {att.mimeType.startsWith('image/') ? (
                      <img src={att.dataUrl} alt={att.caption || att.fileName} className="w-full h-44 object-cover" />
                    ) : (
                      <div className="h-44 flex items-center justify-center bg-slate-50 text-sm text-slate-600">
                        {att.fileName}
                      </div>
                    )}
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {att.caption || att.fileName}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {new Date(att.uploadedAt).toLocaleDateString('ar-EG')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateDb((prev) => ({
                            ...prev,
                            attachments: prev.attachments.map((x) =>
                              x.id === att.id ? { ...x, archived: true } : x
                            ),
                          }))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        title="أرشفة المرفق"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Issue Modal */}
        <Modal
          open={issueOpen}
          onClose={() => setIssueOpen(false)}
          title="تسجيل مشكلة أو عائق أو ملاحظة ميدانية"
          size="md"
          footer={
            <>
              <SecondaryButton onClick={() => setIssueOpen(false)}>إلغاء</SecondaryButton>
              <PrimaryButton onClick={handleAddIssue}>حفظ</PrimaryButton>
            </>
          }
        >
          <form onSubmit={handleAddIssue} className="space-y-4">
            <FormField label="العنوان" required>
              <input
                className={inputClass}
                value={issueForm.title}
                onChange={(e) => setIssueForm({ ...issueForm, title: e.target.value })}
                placeholder="مثال: تأخر توريد حديد التسليح"
                required
              />
            </FormField>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField label="النوع">
                <select
                  className={inputClass}
                  value={issueForm.type}
                  onChange={(e) => setIssueForm({ ...issueForm, type: e.target.value as IssueLog['type'] })}
                >
                  <option value="problem">مشكلة / عائق</option>
                  <option value="delay">سبب تأخير</option>
                  <option value="observation">ملاحظة هندسية</option>
                  <option value="update">تحديث تنفيذي</option>
                </select>
              </FormField>
              <FormField label="الأهمية">
                <select
                  className={inputClass}
                  value={issueForm.severity}
                  onChange={(e) =>
                    setIssueForm({ ...issueForm, severity: e.target.value as IssueLog['severity'] })
                  }
                >
                  <option value="low">منخفضة</option>
                  <option value="medium">متوسطة</option>
                  <option value="high">عاجلة</option>
                </select>
              </FormField>
              <FormField label="التاريخ">
                <input
                  type="date"
                  className={inputClass}
                  value={issueForm.date}
                  onChange={(e) => setIssueForm({ ...issueForm, date: e.target.value })}
                />
              </FormField>
            </div>
            <FormField label="التفاصيل">
              <textarea
                rows={3}
                className={inputClass}
                value={issueForm.description}
                onChange={(e) => setIssueForm({ ...issueForm, description: e.target.value })}
              />
            </FormField>
          </form>
        </Modal>

        {/* Edit Building Modal */}
        <Modal
          open={formOpen}
          onClose={() => setFormOpen(false)}
          title="تعديل بيانات المبنى"
          size="md"
          footer={
            <>
              <SecondaryButton onClick={() => setFormOpen(false)}>إلغاء</SecondaryButton>
              <PrimaryButton onClick={handleSaveBuilding}>حفظ التعديلات</PrimaryButton>
            </>
          }
        >
          <BuildingFormFields form={form} setForm={setForm} onSubmit={handleSaveBuilding} />
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="المباني والمشاريع السكنية"
        description="أضف عدداً غير محدود من المباني؛ لكل مبنى هيكل WBS وجدول زمني ومخزون مواد ومستخلصات مستقلة."
        actions={
          <PrimaryButton onClick={openCreate}>
            <Plus className="w-4 h-4" />
            إضافة مبنى جديد
          </PrimaryButton>
        }
      />

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className={`${inputClass} pr-9`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم المبنى، الاسم، المالك، أو المنطقة..."
          />
        </div>
      </div>

      {activeBuildings.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title={search ? 'لا توجد مباني مطابقة للبحث' : 'لا توجد مباني مسجلة حتى الآن'}
          description="ابدأ بإضافة أول مبنى سكني لإنشاء جدوله الزمني وهيكل تجزئة العمل WBS الخاص به."
          action={
            !search && (
              <PrimaryButton onClick={openCreate}>
                <Plus className="w-4 h-4" />
                إضافة أول مبنى
              </PrimaryButton>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {activeBuildings.map((b) => {
            const prog = getBuildingProgress(db.activities, b.id);
            const matCount = db.materialReceipts.filter((r) => !r.archived && r.buildingId === b.id).length;
            return (
              <div
                key={b.id}
                className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between gap-4 hover:border-[#1557b0] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBuildingId(b.id);
                        setDetailTab('overview');
                      }}
                      className="text-right cursor-pointer min-w-0"
                    >
                      <div className="text-xs font-mono text-[#1557b0] font-semibold">
                        {b.code ? `مبنى رقم ${b.code}` : 'مشروع سكني'}
                      </div>
                      <h3 className="text-base font-bold text-slate-950 hover:text-[#1557b0] truncate mt-0.5">
                        {b.name}
                      </h3>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(b)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 rounded cursor-pointer"
                        title="تعديل"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchiveBuilding(b)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                        title="أرشفة"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    {b.ownerName && <div>المالك: {b.ownerName}</div>}
                    {b.areaLocation && <div>الموقع: {b.areaLocation}</div>}
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">التقدم الفعلي</span>
                      <span className="font-mono font-bold text-slate-950 tabular-nums">{prog.actual}%</span>
                    </div>
                    <ProgressBar value={prog.actual} planned={prog.planned} />
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span>الأنشطة {prog.totalCount}</span>
                      <span aria-hidden="true">·</span>
                      <span>التوريدات {matCount}</span>
                      {prog.delayedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-700 font-semibold">متأخر {prog.delayedCount}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBuildingId(b.id);
                      setDetailTab('overview');
                    }}
                    className="text-xs font-semibold text-[#1557b0] hover:underline cursor-pointer"
                  >
                    فتح ملف المبنى
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('scheduling', { buildingId: b.id })}
                    className="text-xs font-medium text-slate-700 hover:text-[#1557b0] cursor-pointer"
                  >
                    الجدول الزمني
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'تعديل بيانات المبنى' : 'إضافة مبنى سكني جديد'}
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setFormOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSaveBuilding}>
              {editing ? 'حفظ التعديلات' : 'إضافة المبنى'}
            </PrimaryButton>
          </>
        }
      >
        <BuildingFormFields form={form} setForm={setForm} onSubmit={handleSaveBuilding} />
      </Modal>
    </div>
  );
}

function BuildingFormFields({
  form,
  setForm,
  onSubmit,
}: {
  form: {
    code: string;
    name: string;
    ownerName: string;
    address: string;
    areaLocation: string;
    floorsCount: string;
    notes: string;
  };
  setForm: React.Dispatch<React.SetStateAction<typeof form>>;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <FormField label="رقم / رمز المبنى" hint="مثال: 159">
          <input
            className={inputClass}
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="159"
          />
        </FormField>
        <div className="sm:col-span-2">
          <FormField label="اسم المبنى / المشروع" required>
            <input
              className={inputClass}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="مثال: عمارة النرجس السكنية"
              required
            />
          </FormField>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <FormField label="اسم المالك">
          <input
            className={inputClass}
            value={form.ownerName}
            onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
          />
        </FormField>
        <FormField label="المنطقة / الموقع">
          <input
            className={inputClass}
            value={form.areaLocation}
            onChange={(e) => setForm({ ...form, areaLocation: e.target.value })}
            placeholder="الحي / المدينة"
          />
        </FormField>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <FormField label="العنوان التفصيلي">
            <input
              className={inputClass}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </FormField>
        </div>
        <FormField label="عدد الأدوار (اختياري)">
          <input
            type="number"
            min="1"
            className={inputClass}
            value={form.floorsCount}
            onChange={(e) => setForm({ ...form, floorsCount: e.target.value })}
          />
        </FormField>
      </div>
      <FormField label="ملاحظات">
        <textarea
          rows={3}
          className={inputClass}
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />
      </FormField>
    </form>
  );
}
