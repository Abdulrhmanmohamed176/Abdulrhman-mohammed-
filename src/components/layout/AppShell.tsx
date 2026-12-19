import React, { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  GanttChartSquare,
  CalendarRange,
  ListTree,
  Users,
  CalendarClock,
  FileSpreadsheet,
  ClipboardCheck,
  PackageCheck,
  Scale,
  BadgeDollarSign,
  FileText,
  Archive,
  Settings,
  Save,
  FolderOutput,
  LogOut,
  Menu,
  X,
  Check,
  AlertCircle,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { NavigationSection } from '../../types/mimar';
import { APP_LOGO_PATH } from '../../data/defaults';

interface NavGroup {
  label: string;
  items: { id: NavigationSection; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'نظرة عامة',
    items: [
      { id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard },
      { id: 'buildings', label: 'المباني والمشاريع', icon: Building2 },
    ],
  },
  {
    label: 'الجدولة الزمنية',
    items: [
      { id: 'wbs-activities', label: 'الأنشطة والهيكل WBS', icon: ListTree },
      { id: 'scheduling', label: 'الجدول الزمني للمبنى', icon: GanttChartSquare },
      { id: 'master-schedule', label: 'الجدول العام الموحد', icon: CalendarRange },
    ],
  },
  {
    label: 'المقاولون والمستخلصات',
    items: [
      { id: 'contractors', label: 'المقاولون', icon: Users },
      { id: 'contractor-planner', label: 'مخطط المقاولين', icon: CalendarClock },
      { id: 'statements', label: 'مستخلصات المقاولين', icon: FileSpreadsheet },
      { id: 'wednesday-followup', label: 'متابعة الأربعاء', icon: ClipboardCheck },
    ],
  },
  {
    label: 'المواد والتكاليف والتقارير',
    items: [
      { id: 'materials', label: 'المواد والمخزون', icon: PackageCheck },
      { id: 'consumption-rates', label: 'معاملات استهلاك المواد', icon: Scale },
      { id: 'cost-management', label: 'إدارة التكاليف', icon: BadgeDollarSign },
      { id: 'reports', label: 'التقارير الدورية', icon: FileText },
    ],
  },
  {
    label: 'النظام',
    items: [
      { id: 'archive', label: 'الأرشيف', icon: Archive },
      { id: 'settings', label: 'الإعدادات والتخصيص', icon: Settings },
    ],
  },
];

export const SECTION_TITLES: Record<NavigationSection, string> = {
  dashboard: 'لوحة التحكم الرئيسية',
  buildings: 'إدارة المباني والمشاريع السكنية',
  'wbs-activities': 'الأنشطة وهيكل تجزئة العمل (WBS)',
  scheduling: 'الجدول الزمني (Primavera P6 / CPM)',
  'master-schedule': 'الجدول الزمني العام الموحد',
  contractors: 'إدارة المقاولين',
  'contractor-planner': 'مخطط المقاولين الموحد',
  statements: 'مستخلصات المقاولين',
  'wednesday-followup': 'متابعة الأربعاء للمستخلصات',
  materials: 'مخزون المواد والوارد',
  'consumption-rates': 'معاملات استهلاك المواد',
  'cost-management': 'إدارة التكاليف والأسعار',
  reports: 'التقارير الأسبوعية والدورية',
  archive: 'إدارة الأرشيف والسجلات التاريخية',
  settings: 'الإعدادات والتخصيص',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    db,
    fileName,
    hasUnsavedChanges,
    lastSavedAt,
    savingState,
    activeSection,
    navigate,
    saveToFile,
    closeCompanyFile,
  } = useMimar();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!db) return null;

  const formattedSavedTime = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
    : '';

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0f172a] text-slate-200 select-none">
      {/* Company Brand Block */}
      <div className="px-4 py-4 border-b border-slate-800 flex items-center gap-3">
        <div className="w-10 h-10 rounded-md bg-white overflow-hidden shrink-0 flex items-center justify-center">
          <img
            src={db.company.logoDataUrl || APP_LOGO_PATH}
            alt={db.company.name}
            className="w-full h-full object-contain"
            referrerPolicy="no-referrer"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white truncate">{db.company.name}</div>
          <div className="text-[11px] text-slate-400 font-mono truncate" dir="ltr">
            {fileName}
          </div>
        </div>
      </div>

      {/* 15 Navigation Items */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1557b0] text-white font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white font-normal'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom File Actions */}
      <div className="p-3 border-t border-slate-800 space-y-1.5">
        <button
          type="button"
          onClick={() => void saveToFile(true)}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
        >
          <FolderOutput className="w-4 h-4 text-slate-400" />
          حفظ باسم جديد (.mimar)
        </button>
        <button
          type="button"
          onClick={closeCompanyFile}
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs text-slate-300 hover:bg-red-950/60 hover:text-red-300 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-slate-400" />
          إغلاق ملف الشركة
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50/60 text-slate-950">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 sticky top-0 h-screen no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-[270px] h-full shadow-2xl">{renderSidebarContent()}</div>
          <div className="flex-1 bg-slate-950/50 flex justify-end p-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="w-9 h-9 rounded-md bg-white text-slate-900 flex items-center justify-center"
              aria-label="إغلاق القائمة"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Desktop Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -mr-2 text-slate-700 hover:bg-slate-100 rounded-md"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-bold text-slate-950 whitespace-nowrap shrink-0">MIMAR PRO</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-700 font-medium truncate">
                {SECTION_TITLES[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Save Status */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs">
              {savingState === 'saving' ? (
                <span className="text-[#1557b0] font-medium">جارٍ الحفظ...</span>
              ) : savingState === 'error' ? (
                <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  تعذر الحفظ
                </span>
              ) : hasUnsavedChanges ? (
                <span className="text-amber-700 font-medium">
                  تعديلات غير مصدّرة · محفوظة تلقائياً للاستعادة
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#15803d] font-medium">
                  <Check className="w-3.5 h-3.5" />
                  محفوظ {formattedSavedTime ? `(${formattedSavedTime})` : ''}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void saveToFile(false)}
              title="حفظ إلى ملف .mimar (Ctrl + S)"
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                hasUnsavedChanges
                  ? 'bg-[#1557b0] hover:bg-[#0f3f82] text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>حفظ الملف</span>
              <span className="hidden md:inline opacity-75 font-mono text-[10px]" dir="ltr">
                Ctrl+S
              </span>
            </button>
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
