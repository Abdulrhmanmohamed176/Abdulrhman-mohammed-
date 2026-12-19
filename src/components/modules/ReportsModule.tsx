import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Printer,
  Download,
  Upload,
  Eye,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { APP_LOGO_PATH, todayIso, uid } from '../../data/defaults';
import { addDaysIso } from '../../engine/cpm';
import { readFileAsDataUrl } from '../../engine/mimarFile';
import {
  calculateEstimatedConsumption,
  calculateMaterialBalances,
  computeActivityCost,
  formatCurrency,
  getActivityPhysicalProgress,
} from '../../engine/calculations';
import { exportPeriodicReportExcel } from '../../engine/excelExport';
import {
  FormField,
  inputClass,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../ui/Shared';

export function ReportsModule() {
  const { db, notify, navTarget, clearNavTarget } = useMimar();

  const [title, setTitle] = useState('تقرير متابعة دوري لأعمال التنفيذ');
  const [buildingFilter, setBuildingFilter] = useState<'all' | string>('all');
  const [contractorFilter, setContractorFilter] = useState<'all' | string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | string>('all');
  const [periodStart, setPeriodStart] = useState(addDaysIso(todayIso(), -30));
  const [periodEnd, setPeriodEnd] = useState(todayIso());
  const [engineerName, setEngineerName] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [notesText, setNotesText] = useState('');
  const [problemsText, setProblemsText] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const [sections, setSections] = useState({
    progressSummary: true,
    activities: true,
    costs: true,
    materials: true,
    consumption: true,
    contractors: true,
    issues: true,
    photos: true,
  });

  // Extra photos attached specifically for this report (with captions)
  const [reportPhotos, setReportPhotos] = useState<
    { id: string; dataUrl: string; caption: string; fileName: string }[]
  >([]);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!db) return;
    setEngineerName(db.company.supervisingEngineerDefault || '');
    setSections({
      progressSummary: true,
      activities: true,
      costs: db.settings.defaultReportIncludeCosts,
      materials: db.settings.defaultReportIncludeMaterials,
      consumption: db.settings.defaultReportIncludeConsumption,
      contractors: db.settings.defaultReportIncludeContractors,
      issues: db.settings.defaultReportIncludeIssues,
      photos: db.settings.defaultReportIncludePhotos,
    });
  }, [db?.fileId]);

  useEffect(() => {
    if (navTarget?.buildingId) {
      setBuildingFilter(navTarget.buildingId);
      clearNavTarget();
    }
  }, [navTarget, clearNavTarget]);

  if (!db) return null;

  const activeBuildings = db.buildings.filter((b) => !b.archived);
  const activeContractors = db.contractors.filter((c) => !c.archived);
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));
  const specMap = new Map(db.settings.contractorSpecializations.map((s) => [s.id, s.label]));
  const cStatusMap = new Map(db.settings.contractorStatuses.map((s) => [s.id, s.label]));

  // Pull REAL database records overlapping the requested period
  const collected = useMemo(() => {
    const activities = db.activities
      .filter((a) => !a.archived)
      .filter((a) => buildingFilter === 'all' || a.buildingId === buildingFilter)
      .filter((a) => contractorFilter === 'all' || a.contractorId === contractorFilter)
      .filter((a) => categoryFilter === 'all' || a.categoryId === categoryFilter)
      .filter((a) => {
        const s = a.actualStart || a.plannedStart;
        const f = a.actualFinish || a.plannedFinish;
        return s <= periodEnd && f >= periodStart;
      })
      .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart));

    const receipts = db.materialReceipts
      .filter((r) => !r.archived)
      .filter((r) => buildingFilter === 'all' || r.buildingId === buildingFilter)
      .filter((r) => r.dateReceived >= periodStart && r.dateReceived <= periodEnd)
      .sort((a, b) => a.dateReceived.localeCompare(b.dateReceived));

    const balances = calculateMaterialBalances(db, buildingFilter);
    const estimates = calculateEstimatedConsumption(db, buildingFilter);

    const activeContractorIds = new Set(activities.map((a) => a.contractorId).filter(Boolean));
    const workingContractors = db.contractors.filter(
      (c) =>
        !c.archived &&
        (contractorFilter === 'all'
          ? activeContractorIds.has(c.id)
          : c.id === contractorFilter)
    );

    const issues = db.issues
      .filter((i) => !i.archived)
      .filter((i) => buildingFilter === 'all' || i.buildingId === buildingFilter)
      .filter((i) => i.date >= periodStart && i.date <= periodEnd);

    const dbPhotos = db.attachments
      .filter((att) => !att.archived && att.mimeType.startsWith('image/'))
      .filter((att) => buildingFilter === 'all' || att.buildingId === buildingFilter)
      .map((att) => ({
        id: att.id,
        dataUrl: att.dataUrl,
        caption: att.caption || att.fileName,
        fileName: att.fileName,
      }));

    return {
      activities,
      receipts,
      balances,
      estimates,
      workingContractors,
      issues,
      allPhotos: [...dbPhotos, ...reportPhotos],
    };
  }, [db, buildingFilter, contractorFilter, categoryFilter, periodStart, periodEnd, reportPhotos]);

  const handleUploadReportPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    try {
      const next = await Promise.all(
        Array.from(files).map(async (f) => ({
          id: uid('rph'),
          dataUrl: await readFileAsDataUrl(f),
          caption: '',
          fileName: f.name,
        }))
      );
      setReportPhotos((p) => [...p, ...next]);
      notify(`تمت إضافة ${next.length} صورة إلى التقرير.`, 'success');
    } catch {
      notify('تعذر قراءة الصورة.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const scopeTitle =
    buildingFilter === 'all'
      ? 'جميع المباني والمشاريع'
      : buildingMap.get(buildingFilter) || '';

  const avgPlanned =
    collected.activities.length > 0
      ? Math.round(
          (collected.activities.reduce((s, a) => s + (a.plannedProgress || 0), 0) /
            collected.activities.length) *
            10
        ) / 10
      : 0;
  const avgActual =
    collected.activities.length > 0
      ? Math.round(
          (collected.activities.reduce((s, a) => s + getActivityPhysicalProgress(a), 0) /
            collected.activities.length) *
            10
        ) / 10
      : 0;

  // Printable Official A4 RTL Report Preview
  if (previewMode) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
          <SecondaryButton onClick={() => setPreviewMode(false)}>
            <ArrowRight className="w-4 h-4" />
            العودة لتعديل التقرير
          </SecondaryButton>
          <div className="flex items-center gap-2">
            <SecondaryButton
              onClick={() =>
                exportPeriodicReportExcel({
                  db,
                  title,
                  activities: collected.activities,
                  receipts: collected.receipts,
                  contractors: collected.workingContractors,
                  buildingFilter,
                })
              }
            >
              <Download className="w-4 h-4" />
              تصدير Excel (.xlsx)
            </SecondaryButton>
            <PrimaryButton onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              طباعة / حفظ PDF
            </PrimaryButton>
          </div>
        </div>

        <div className="print-container bg-white border border-slate-300 rounded-md p-8 max-w-5xl mx-auto space-y-6 text-slate-950">
          {/* Official Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
            <div className="space-y-1">
              <div className="text-xl font-bold">{db.company.name}</div>
              <h1 className="text-2xl font-bold text-[#1557b0]">{title}</h1>
              <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                <span>النطاق: {scopeTitle}</span>
                <span>·</span>
                <span>
                  الفترة: <span className="font-mono" dir="ltr">{periodStart} → {periodEnd}</span>
                </span>
                {engineerName && (
                  <>
                    <span>·</span>
                    <span>المهندس المشرف: {engineerName}</span>
                  </>
                )}
              </div>
            </div>
            <img
              src={db.company.logoDataUrl || APP_LOGO_PATH}
              alt={db.company.name}
              className="w-20 h-20 object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
          </div>

          {sections.progressSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print-avoid-break">
              <div className="border border-slate-300 p-3 rounded text-center">
                <div className="text-xs text-slate-500">الأنشطة خلال الفترة</div>
                <div className="text-xl font-bold font-mono">{collected.activities.length}</div>
              </div>
              <div className="border border-slate-300 p-3 rounded text-center">
                <div className="text-xs text-slate-500">متوسط الإنجاز المخطط</div>
                <div className="text-xl font-bold font-mono text-[#1557b0]">{avgPlanned}%</div>
              </div>
              <div className="border border-slate-300 p-3 rounded text-center">
                <div className="text-xs text-slate-500">متوسط الإنجاز الفعلي</div>
                <div className="text-xl font-bold font-mono text-[#15803d]">{avgActual}%</div>
              </div>
              <div className="border border-slate-300 p-3 rounded text-center">
                <div className="text-xs text-slate-500">المواد الواردة (حركات)</div>
                <div className="text-xl font-bold font-mono">{collected.receipts.length}</div>
              </div>
            </div>
          )}

          {additionalInfo.trim() && (
            <section className="space-y-1.5 print-avoid-break">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">ملخص ومعلومات إضافية</h2>
              <p className="text-xs leading-relaxed whitespace-pre-wrap">{additionalInfo}</p>
            </section>
          )}

          {sections.activities && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
                1. الأنشطة المنفذة خلال الفترة ({collected.activities.length})
              </h2>
              {collected.activities.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد أنشطة مسجلة خلال الفترة المحددة.</p>
              ) : (
                <table className="w-full text-xs border border-slate-300 border-collapse">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 p-1.5 text-right">المبنى</th>
                      <th className="border border-slate-300 p-1.5 text-right">النشاط</th>
                      <th className="border border-slate-300 p-1.5 text-center">التواريخ (فعلي / مخطط)</th>
                      <th className="border border-slate-300 p-1.5 text-center">الكمية المنفذة</th>
                      <th className="border border-slate-300 p-1.5 text-center">المخطط / الفعلي</th>
                      {sections.costs && <th className="border border-slate-300 p-1.5 text-center">التكلفة</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {collected.activities.map((a) => {
                      const c = computeActivityCost(a);
                      const u = a.unitId ? unitMap.get(a.unitId) || '' : '';
                      return (
                        <tr key={a.id}>
                          <td className="border border-slate-300 p-1.5">{buildingMap.get(a.buildingId) || '—'}</td>
                          <td className="border border-slate-300 p-1.5">
                            <div className="font-semibold">{a.name}</div>
                            {a.description && <div className="text-[10px] text-slate-600">{a.description}</div>}
                            {a.delayReason && <div className="text-[10px] text-red-700">سبب التأخير: {a.delayReason}</div>}
                          </td>
                          <td className="border border-slate-300 p-1.5 text-center font-mono text-[10px]" dir="ltr">
                            {a.actualStart || a.plannedStart} → {a.actualFinish || a.plannedFinish}
                          </td>
                          <td className="border border-slate-300 p-1.5 text-center font-mono">
                            {a.executedQuantity !== null ? `${a.executedQuantity} ${u}` : 'غير محدد'}
                          </td>
                          <td className="border border-slate-300 p-1.5 text-center font-mono">
                            {a.plannedProgress}% / {getActivityPhysicalProgress(a)}%
                          </td>
                          {sections.costs && (
                            <td className="border border-slate-300 p-1.5 text-center font-mono">
                              {formatCurrency(c.actualCost, db.company.currency)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {sections.materials && (
            <section className="space-y-2 print-avoid-break">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
                2. المواد الواردة والأرصدة المسجلة
              </h2>
              {collected.balances.length === 0 ? (
                <p className="text-xs text-slate-500">لا توجد سجلات مواد متاحة.</p>
              ) : (
                <table className="w-full text-xs border border-slate-300 border-collapse">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 p-1.5 text-right">المبنى</th>
                      <th className="border border-slate-300 p-1.5 text-right">المادة</th>
                      <th className="border border-slate-300 p-1.5 text-center">الوارد المسجل</th>
                      <th className="border border-slate-300 p-1.5 text-center">استهلاك تقديري</th>
                      <th className="border border-slate-300 p-1.5 text-center">المتبقي المحسوب</th>
                      <th className="border border-slate-300 p-1.5 text-center">الوحدة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {collected.balances.map((m) => (
                      <tr key={m.key}>
                        <td className="border border-slate-300 p-1.5">{m.buildingLabel}</td>
                        <td className="border border-slate-300 p-1.5 font-semibold">{m.materialName}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{m.totalReceived}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{m.estimatedConsumption}</td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono">{m.calculatedRemaining}</td>
                        <td className="border border-slate-300 p-1.5 text-center">{m.unitLabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {sections.contractors && (
            <section className="space-y-2 print-avoid-break">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
                3. المقاولون العاملون خلال الفترة ({collected.workingContractors.length})
              </h2>
              {collected.workingContractors.length === 0 ? (
                <p className="text-xs text-slate-500">لا يوجد مقاولون مرتبطون بأنشطة هذه الفترة.</p>
              ) : (
                <table className="w-full text-xs border border-slate-300 border-collapse">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 p-1.5 text-right">المقاول</th>
                      <th className="border border-slate-300 p-1.5 text-right">التخصص</th>
                      <th className="border border-slate-300 p-1.5 text-center">الحالة</th>
                      <th className="border border-slate-300 p-1.5 text-right">ملاحظات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {collected.workingContractors.map((c) => (
                      <tr key={c.id}>
                        <td className="border border-slate-300 p-1.5 font-semibold">{c.name}</td>
                        <td className="border border-slate-300 p-1.5">
                          {c.specializationId ? specMap.get(c.specializationId) || '—' : '—'}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center">
                          {c.statusId ? cStatusMap.get(c.statusId) || '—' : '—'}
                        </td>
                        <td className="border border-slate-300 p-1.5">{c.suspensionReason || c.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {sections.issues && (collected.issues.length > 0 || problemsText.trim()) && (
            <section className="space-y-2 print-avoid-break">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
                4. المشاكل والعوائق والتأخيرات
              </h2>
              {problemsText.trim() && <p className="text-xs whitespace-pre-wrap">{problemsText}</p>}
              {collected.issues.length > 0 && (
                <ul className="list-disc pr-5 text-xs space-y-1">
                  {collected.issues.map((i) => (
                    <li key={i.id}>
                      <strong>{i.title}</strong> ({i.date}): {i.description}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {notesText.trim() && (
            <section className="space-y-1.5 print-avoid-break">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">ملاحظات المهندس المشرف</h2>
              <p className="text-xs whitespace-pre-wrap">{notesText}</p>
            </section>
          )}

          {sections.photos && collected.allPhotos.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-300 pb-1">
                التوثيق المصور ({collected.allPhotos.length})
              </h2>
              <div className="grid grid-cols-2 gap-4">
                {collected.allPhotos.map((ph) => (
                  <figure key={ph.id} className="border border-slate-200 rounded p-2 print-avoid-break">
                    <img src={ph.dataUrl} alt={ph.caption} className="w-full h-44 object-cover rounded-xs" />
                    <figcaption className="text-[11px] text-center text-slate-700 mt-1.5">
                      {ph.caption || ph.fileName}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          <div className="pt-6 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
            <span>{db.settings.defaultReportFooterNote}</span>
            <span>تاريخ الإصدار: {todayIso()}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="التقارير الأسبوعية والدورية"
        description="إصدار تقارير رسمية في أي وقت لمبنى واحد أو لجميع المباني، مع جلب البيانات الفعلية من قاعدة البيانات وإمكانية التعديل وإضافة الصور والتصدير إلى PDF و Excel."
        actions={
          <>
            <SecondaryButton
              onClick={() =>
                exportPeriodicReportExcel({
                  db,
                  title,
                  activities: collected.activities,
                  receipts: collected.receipts,
                  contractors: collected.workingContractors,
                  buildingFilter,
                })
              }
            >
              <Download className="w-4 h-4" />
              تصدير Excel
            </SecondaryButton>
            <PrimaryButton onClick={() => setPreviewMode(true)}>
              <Eye className="w-4 h-4" />
              معاينة التقرير الرسمي / PDF
            </PrimaryButton>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-5 space-y-4">
          <FormField label="عنوان التقرير">
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="المبنى">
              <select
                className={inputClass}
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
            </FormField>
            <FormField label="من تاريخ">
              <input
                type="date"
                className={inputClass}
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
              />
            </FormField>
            <FormField label="إلى تاريخ">
              <input
                type="date"
                className={inputClass}
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="المقاول (اختياري)">
              <select
                className={inputClass}
                value={contractorFilter}
                onChange={(e) => setContractorFilter(e.target.value)}
              >
                <option value="all">جميع المقاولين</option>
                {activeContractors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="التصنيف (اختياري)">
              <select
                className={inputClass}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">جميع التصنيفات</option>
                {db.settings.activityCategories
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="المهندس المشرف">
              <input
                className={inputClass}
                value={engineerName}
                onChange={(e) => setEngineerName(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="ملخص / معلومات إضافية قبل الإصدار">
            <textarea
              rows={2}
              className={inputClass}
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
              placeholder="معلومات إضافية ترغب في إدراجها في مقدمة التقرير..."
            />
          </FormField>
          <FormField label="المشاكل والعوائق الميدانية المضافة يدوياً">
            <textarea
              rows={2}
              className={inputClass}
              value={problemsText}
              onChange={(e) => setProblemsText(e.target.value)}
            />
          </FormField>
          <FormField label="ملاحظات وتوصيات المهندس">
            <textarea
              rows={2}
              className={inputClass}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
            />
          </FormField>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">صور إضافية للتقرير</span>
              <SecondaryButton onClick={() => photoInputRef.current?.click()}>
                <Upload className="w-4 h-4" />
                إرفاق صور
              </SecondaryButton>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleUploadReportPhoto}
              />
            </div>
            {reportPhotos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {reportPhotos.map((ph, idx) => (
                  <div key={ph.id} className="border border-slate-200 rounded p-2 flex items-center gap-3">
                    <img src={ph.dataUrl} alt="" className="w-16 h-12 object-cover rounded-xs shrink-0" />
                    <input
                      className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded"
                      value={ph.caption}
                      onChange={(e) =>
                        setReportPhotos((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, caption: e.target.value } : x))
                        )
                      }
                      placeholder="وصف / تعليق الصورة..."
                    />
                    <button
                      type="button"
                      onClick={() => setReportPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-950">
              <FileText className="w-4 h-4 text-[#1557b0]" />
              ملخص البيانات المجمّعة تلقائياً
            </div>
            <div className="divide-y divide-slate-100 text-sm">
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">الأنشطة خلال الفترة</span>
                <span className="font-mono font-bold tabular-nums">{collected.activities.length}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">حركات توريد المواد</span>
                <span className="font-mono font-bold tabular-nums">{collected.receipts.length}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">المقاولون المرتبطون</span>
                <span className="font-mono font-bold tabular-nums">{collected.workingContractors.length}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">المشاكل المسجلة</span>
                <span className="font-mono font-bold tabular-nums">{collected.issues.length}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-600">الصور المرفقة</span>
                <span className="font-mono font-bold tabular-nums">{collected.allPhotos.length}</span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-2.5">
            <div className="text-sm font-bold text-slate-950 mb-2">أقسام التقرير المضمنة</div>
            {([
              ['progressSummary', 'ملخص نسب الإنجاز'],
              ['activities', 'جدول الأنشطة المنفذة'],
              ['costs', 'الأسعار والتكاليف المتاحة'],
              ['materials', 'المواد الواردة والأرصدة'],
              ['consumption', 'الاستهلاك التقديري للمواد'],
              ['contractors', 'المقاولون العاملون'],
              ['issues', 'المشاكل والتأخيرات'],
              ['photos', 'الصور والتوثيق'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sections[key]}
                  onChange={(e) => setSections({ ...sections, [key]: e.target.checked })}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
