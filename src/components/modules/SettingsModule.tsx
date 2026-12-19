import React, { useRef, useState } from 'react';
import { Plus, Upload, Archive, RotateCcw, Building2 } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { AppSettings, LookupItem } from '../../types/mimar';
import { uid } from '../../data/defaults';
import { readFileAsDataUrl } from '../../engine/mimarFile';
import { FormField, inputClass, PageHeader, PrimaryButton, SecondaryButton } from '../ui/Shared';

type LookupKey =
  | 'units'
  | 'contractorSpecializations'
  | 'activityCategories'
  | 'itemTypes'
  | 'contractorStatuses'
  | 'activityStatuses'
  | 'materialCategories'
  | 'materialNames';

const LOOKUP_META: { key: LookupKey; label: string }[] = [
  { key: 'units', label: 'الوحدات القياسية' },
  { key: 'contractorSpecializations', label: 'تخصصات المقاولين' },
  { key: 'activityCategories', label: 'تصنيفات الأنشطة' },
  { key: 'itemTypes', label: 'أنواع البنود' },
  { key: 'contractorStatuses', label: 'حالات المقاولين' },
  { key: 'activityStatuses', label: 'حالات الأنشطة' },
  { key: 'materialCategories', label: 'فئات المواد' },
  { key: 'materialNames', label: 'أسماء المواد المقترحة' },
];

export function SettingsModule() {
  const { db, updateDb, notify } = useMimar();
  const [activeTab, setActiveTab] = useState<'company' | 'lookups' | 'reports'>('company');
  const [selectedLookup, setSelectedLookup] = useState<LookupKey>('units');
  const [newLabel, setNewLabel] = useState('');
  const logoRef = useRef<HTMLInputElement>(null);

  if (!db) return null;

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      updateDb((prev) => ({ ...prev, company: { ...prev.company, logoDataUrl: dataUrl } }));
      notify('تم تحديث شعار الشركة وحفظه داخل ملف .mimar.', 'success');
    } catch {
      notify('تعذر تحميل الشعار.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const addLookupItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const item: LookupItem = {
      id: uid('lk'),
      label: newLabel.trim(),
      color: 'blue',
    };
    updateDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [selectedLookup]: [...prev.settings[selectedLookup], item],
      },
    }));
    setNewLabel('');
    notify('تمت إضافة القيمة المخصصة بنجاح.', 'success');
  };

  const toggleArchiveLookup = (id: string) => {
    updateDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [selectedLookup]: prev.settings[selectedLookup].map((x) =>
          x.id === id ? { ...x, archived: !x.archived } : x
        ),
      },
    }));
  };

  const updateReportPref = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    updateDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, [key]: value },
    }));
  };

  const currentItems = db.settings[selectedLookup];

  return (
    <div className="space-y-5">
      <PageHeader
        title="الإعدادات والتخصيص"
        description="تحكم كامل في بيانات المكتب الهندسي، الشعار، القوائم المخصصة (الوحدات، التخصصات، الحالات)، وإعدادات التقارير."
      />

      <div className="flex items-center gap-1 border-b border-slate-200">
        {([
          { id: 'company', label: 'بيانات الشركة والشعار' },
          { id: 'lookups', label: 'القوائم والبيانات المخصصة' },
          { id: 'reports', label: 'التقارير والحفظ التلقائي' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === t.id
                ? 'border-[#1557b0] text-[#1557b0]'
                : 'border-transparent text-slate-600 hover:text-slate-950'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'company' && (
        <div className="bg-white border border-slate-200 rounded-md p-6 max-w-2xl space-y-5">
          <div className="flex items-center gap-5 pb-5 border-b border-slate-100">
            <div className="w-20 h-20 rounded-md border border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
              {db.company.logoDataUrl ? (
                <img src={db.company.logoDataUrl} alt="شعار الشركة" className="w-full h-full object-contain" />
              ) : (
                <Building2 className="w-8 h-8 text-slate-400" />
              )}
            </div>
            <div className="space-y-2">
              <div className="text-sm font-bold text-slate-900">شعار المكتب / الشركة</div>
              <div className="flex items-center gap-2">
                <SecondaryButton onClick={() => logoRef.current?.click()}>
                  <Upload className="w-4 h-4" />
                  تغيير الشعار
                </SecondaryButton>
                {db.company.logoDataUrl && (
                  <SecondaryButton
                    onClick={() =>
                      updateDb((p) => ({ ...p, company: { ...p.company, logoDataUrl: null } }))
                    }
                  >
                    إزالة
                  </SecondaryButton>
                )}
              </div>
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleLogoChange} />
            </div>
          </div>

          <FormField label="اسم الشركة / المكتب الهندسي">
            <input
              className={inputClass}
              value={db.company.name}
              onChange={(e) =>
                updateDb((p) => ({ ...p, company: { ...p.company, name: e.target.value } }))
              }
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="المهندس المشرف الافتراضي">
              <input
                className={inputClass}
                value={db.company.supervisingEngineerDefault}
                onChange={(e) =>
                  updateDb((p) => ({
                    ...p,
                    company: { ...p.company, supervisingEngineerDefault: e.target.value },
                  }))
                }
              />
            </FormField>
            <FormField label="العملة الافتراضية">
              <input
                className={inputClass}
                value={db.company.currency}
                onChange={(e) =>
                  updateDb((p) => ({ ...p, company: { ...p.company, currency: e.target.value } }))
                }
              />
            </FormField>
          </div>

          <FormField label="عنوان المكتب">
            <input
              className={inputClass}
              value={db.company.address}
              onChange={(e) =>
                updateDb((p) => ({ ...p, company: { ...p.company, address: e.target.value } }))
              }
            />
          </FormField>
        </div>
      )}

      {activeTab === 'lookups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
            {LOOKUP_META.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setSelectedLookup(m.key)}
                className={`w-full px-4 py-3 text-right text-sm flex items-center justify-between cursor-pointer ${
                  selectedLookup === m.key
                    ? 'bg-blue-50 text-[#1557b0] font-bold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{m.label}</span>
                <span className="font-mono text-xs text-slate-500">
                  {db.settings[m.key].filter((x) => !x.archived).length}
                </span>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-md p-5 space-y-4">
            <form onSubmit={addLookupItem} className="flex items-center gap-2">
              <input
                className={`${inputClass} flex-1`}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="إضافة قيمة جديدة مخصصة..."
              />
              <PrimaryButton type="submit">
                <Plus className="w-4 h-4" />
                إضافة
              </PrimaryButton>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {currentItems.map((item) => (
                <div
                  key={item.id}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 text-sm ${
                    item.archived ? 'bg-slate-50 text-slate-400 line-through' : 'text-slate-900'
                  }`}
                >
                  <span>{item.label}</span>
                  <button
                    type="button"
                    onClick={() => toggleArchiveLookup(item.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-950 cursor-pointer"
                  >
                    {item.archived ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5 text-[#15803d]" />
                        استعادة
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5 text-slate-400" />
                        أرشفة
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-md p-6 max-w-2xl space-y-5">
          <FormField label="فترة الحفظ التلقائي (بالدقائق)" hint="الافتراضي: كل 5 دقائق (مع حفظ لقطة استعادة فورية عند كل تعديل)">
            <input
              type="number"
              min="1"
              max="60"
              className={`${inputClass} max-w-xs`}
              value={db.settings.autoSaveMinutes}
              onChange={(e) =>
                updateReportPref('autoSaveMinutes', Math.max(1, Number(e.target.value) || 5))
              }
            />
          </FormField>

          <FormField label="نص تذييل التقارير الرسمية">
            <input
              className={inputClass}
              value={db.settings.defaultReportFooterNote}
              onChange={(e) => updateReportPref('defaultReportFooterNote', e.target.value)}
            />
          </FormField>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-sm font-bold text-slate-900">الأقسام المفعلة افتراضياً في التقارير</div>
            {([
              ['defaultReportIncludeCosts', 'إظهار التكاليف والأسعار المتاحة'],
              ['defaultReportIncludeMaterials', 'إظهار المواد الواردة والأرصدة'],
              ['defaultReportIncludeConsumption', 'إظهار الاستهلاك التقديري للمواد'],
              ['defaultReportIncludeContractors', 'إظهار المقاولين العاملين'],
              ['defaultReportIncludeIssues', 'إظهار المشاكل والتأخيرات'],
              ['defaultReportIncludePhotos', 'إظهار الصور والتوثيق'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={db.settings[key]}
                  onChange={(e) => updateReportPref(key, e.target.checked)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
