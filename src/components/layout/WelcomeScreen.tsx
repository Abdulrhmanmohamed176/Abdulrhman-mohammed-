import React, { useRef, useState } from 'react';
import { FolderOpen, Plus, Upload, RotateCcw, Trash2, Building2, FileArchive } from 'lucide-react';
import { APP_LOGO_PATH, WELCOME_HERO_PATH } from '../../data/defaults';
import { readFileAsDataUrl } from '../../engine/mimarFile';
import { useMimar } from '../../context/MimarContext';
import { FormField, inputClass, Modal, PrimaryButton, SecondaryButton } from '../ui/Shared';

export function WelcomeScreen() {
  const {
    createNewCompany,
    openMimarFile,
    recoveryAvailable,
    resumeRecovery,
    discardRecovery,
    recentFiles,
    notify,
  } = useMimar();

  const [createOpen, setCreateOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [engineerDefault, setEngineerDefault] = useState('');
  const [currency, setCurrency] = useState('ر.س');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const handleOpenExisting = async () => {
    const win = window as unknown as {
      showOpenFilePicker?: (opts?: unknown) => Promise<FileSystemFileHandle[]>;
    };
    try {
      if (typeof win.showOpenFilePicker === 'function') {
        const [handle] = await win.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'ملف مشروع MIMAR PRO (.mimar)',
              accept: { 'application/x-mimar': ['.mimar'], 'application/zip': ['.mimar', '.zip'] },
            },
          ],
        });
        const file = await handle.getFile();
        setLoading(true);
        await openMimarFile(file, handle);
        return;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Fall back to standard file input
    } finally {
      setLoading(false);
    }
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    try {
      await openMimarFile(file, null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر فتح الملف المحدد.', 'error');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLogoDataUrl(dataUrl);
    } catch {
      notify('تعذر تحميل صورة الشعار.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) {
      notify('يرجى إدخال اسم الشركة أو المكتب الهندسي.', 'warning');
      return;
    }
    setLoading(true);
    try {
      await createNewCompany({
        companyName,
        logoDataUrl,
        supervisingEngineerDefault: engineerDefault,
        currency,
      });
      setCreateOpen(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-950 grid grid-cols-1 lg:grid-cols-12">
      {/* Main Operations Column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-8 py-10 lg:px-14 lg:py-12">
        {/* Brand Header */}
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-md border border-slate-200 overflow-hidden bg-white shrink-0 flex items-center justify-center">
            <img
              src={APP_LOGO_PATH}
              alt="MIMAR PRO"
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <div className="text-xl font-bold tracking-tight text-slate-950">MIMAR PRO</div>
            <div className="text-xs text-slate-500">نظام إدارة المكاتب الهندسية والإشراف السكني</div>
          </div>
        </div>

        {/* Center Actions */}
        <div className="my-10 space-y-6">
          <div className="space-y-2.5">
            <h1 className="text-3xl font-bold text-slate-950 leading-tight" style={{ textWrap: 'balance' }}>
              إدارة متكاملة للمباني السكنية، الجدولة، والمستخلصات
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">
              يعمل النظام بالكامل محلياً بدون اتصال إنترنت أو قواعد بيانات سحابية. تُحفظ جميع
              المباني والأنشطة والمقاولين والمرفقات والصور داخل ملف شركة مستقل بامتداد{' '}
              <span className="font-mono text-slate-900 font-semibold" dir="ltr">
                .mimar
              </span>
              .
            </p>
          </div>

          {/* Crash / Auto-save Recovery Notice */}
          {recoveryAvailable && (
            <div className="p-4 border border-green-300 bg-green-50/70 rounded-md space-y-3">
              <div className="flex items-start gap-2.5">
                <RotateCcw className="w-4 h-4 text-[#15803d] shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <div className="font-bold text-slate-950">
                    تم العثور على نسخة عمل محفوظة تلقائياً: {recoveryAvailable.meta.companyName}
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    الملف: {recoveryAvailable.meta.fileName} · آخر حفظ تلقائي:{' '}
                    {new Date(recoveryAvailable.meta.lastSavedAt).toLocaleString('ar-EG')}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <PrimaryButton onClick={resumeRecovery} className="bg-[#15803d] hover:bg-[#166534]">
                  <RotateCcw className="w-4 h-4" />
                  استعادة ومتابعة العمل
                </PrimaryButton>
                <SecondaryButton onClick={discardRecovery}>
                  <Trash2 className="w-4 h-4" />
                  تجاهل
                </SecondaryButton>
              </div>
            </div>
          )}

          {/* Primary 2 Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={loading}
              className="flex flex-col items-start gap-3 p-5 text-right bg-[#1557b0] hover:bg-[#0f3f82] text-white rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <div className="w-9 h-9 rounded-md bg-white/15 flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-bold">إنشاء ملف شركة جديد</div>
                <div className="text-xs text-blue-100 mt-1">مكتب هندسي جديد بملف .mimar مستقل</div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleOpenExisting}
              disabled={loading}
              className="flex flex-col items-start gap-3 p-5 text-right bg-white hover:bg-slate-50 text-slate-950 border border-slate-300 rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              <div className="w-9 h-9 rounded-md bg-slate-100 text-[#1557b0] flex items-center justify-center">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-bold">فتح ملف شركة موجود</div>
                <div className="text-xs text-slate-500 mt-1">استعراض وفتح ملف بصيغة .mimar</div>
              </div>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".mimar,.zip"
            className="hidden"
            onChange={handleFileInputChange}
          />

          {/* Recent files reference */}
          {recentFiles.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-semibold text-slate-500">ملفات الشركات الأخيرة</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {recentFiles.slice(0, 4).map((rf) => (
                  <div
                    key={rf.fileId}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileArchive className="w-4 h-4 text-[#1557b0] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{rf.companyName}</div>
                        <div className="text-xs text-slate-500 font-mono truncate" dir="ltr">
                          {rf.fileName}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenExisting}
                      className="text-xs font-medium text-[#1557b0] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      اختيار الملف
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer capabilities summary */}
        <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>جدولة P6 و CPM</span>
          <span aria-hidden="true">·</span>
          <span>مخطط المقاولين</span>
          <span aria-hidden="true">·</span>
          <span>المستخلصات ومتابعة الأربعاء</span>
          <span aria-hidden="true">·</span>
          <span>تقارير PDF و Excel</span>
        </div>
      </div>

      {/* Architectural Image Panel */}
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 relative bg-slate-900 overflow-hidden">
        <img
          src={WELCOME_HERO_PATH}
          alt="مشروع سكني حديث"
          className="w-full h-full object-cover object-center"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-slate-950/10" />
        <div className="absolute bottom-10 right-10 left-10 text-white space-y-3 max-w-xl">
          <div className="flex items-center gap-2 text-xs text-slate-200">
            <Building2 className="w-4 h-4 text-green-400" />
            <span>بنية ملفات محلية مستقلة بالكامل</span>
          </div>
          <h2 className="text-2xl font-bold leading-snug">
            كل مبنى بجدول زمني مستقل، مخزون مواد خاص، ومستخلصات محفوظة تاريخياً داخل ملف واحد.
          </h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-300 pt-1">
            <span>حفظ تلقائي كل 5 دقائق</span>
            <span aria-hidden="true">·</span>
            <span>اختصار Ctrl + S</span>
            <span aria-hidden="true">·</span>
            <span>حماية كاملة ضد فقدان البيانات</span>
          </div>
        </div>
      </div>

      {/* Create New Company Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إنشاء ملف شركة هندسية جديد (.mimar)"
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setCreateOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton type="submit" onClick={handleCreateSubmit} disabled={loading}>
              إنشاء وبدء العمل
            </PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit} className="space-y-5">
          <FormField label="اسم الشركة / المكتب الهندسي" required>
            <input
              type="text"
              className={inputClass}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="مثال: مكتب معمار للإشراف والاستشارات الهندسية"
              autoFocus
              required
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="اسم المهندس المشرف الافتراضي" hint="اختياري — يظهر تلقائياً في التقارير والمستخلصات">
              <input
                type="text"
                className={inputClass}
                value={engineerDefault}
                onChange={(e) => setEngineerDefault(e.target.value)}
                placeholder="م. ..."
              />
            </FormField>

            <FormField label="العملة الافتراضية" hint="تُستخدم عند إدخال الأسعار الاختيارية">
              <input
                type="text"
                className={inputClass}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="ر.س / ج.م / د.إ / $"
              />
            </FormField>
          </div>

          <FormField label="شعار الشركة (اختياري)" hint="يُخزَّن الشعار مباشرة داخل ملف .mimar ويظهر في التقارير الرسمية">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-md border border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                {logoDataUrl ? (
                  <img src={logoDataUrl} alt="شعار الشركة" className="w-full h-full object-contain" />
                ) : (
                  <Building2 className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div className="flex items-center gap-2">
                <SecondaryButton onClick={() => logoInputRef.current?.click()}>
                  <Upload className="w-4 h-4" />
                  {logoDataUrl ? 'تغيير الشعار' : 'رفع شعار'}
                </SecondaryButton>
                {logoDataUrl && (
                  <SecondaryButton onClick={() => setLogoDataUrl(null)}>إزالة</SecondaryButton>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleLogoUpload}
              />
            </div>
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
