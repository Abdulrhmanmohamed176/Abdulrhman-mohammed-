import { AppSettings, MimarDatabase } from '../types/mimar';

export const APP_LOGO_PATH = '/src/assets/images/mimar_app_logo_1797665441125.jpg';
export const WELCOME_HERO_PATH = '/src/assets/images/welcome_hero_building_1797665441959.jpg';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultSettings(): AppSettings {
  return {
    autoSaveMinutes: 5,
    defaultReportIncludePhotos: true,
    defaultReportIncludeCosts: true,
    defaultReportIncludeMaterials: true,
    defaultReportIncludeConsumption: true,
    defaultReportIncludeIssues: true,
    defaultReportIncludeContractors: true,
    defaultReportFooterNote: 'تقرير صادر عن مكتب الإشراف الهندسي عبر نظام MIMAR PRO',
    workDaysPerWeek: 6,
    units: [
      { id: 'unit_m3', label: 'م³', code: 'm³', isDefault: true },
      { id: 'unit_m2', label: 'م²', code: 'm²', isDefault: true },
      { id: 'unit_ml', label: 'م.ط', code: 'Linear Meter', isDefault: true },
      { id: 'unit_no', label: 'عدد', code: 'Number', isDefault: true },
      { id: 'unit_ls', label: 'مقطوعية', code: 'Lump Sum', isDefault: true },
      { id: 'unit_ton', label: 'طن', code: 'Ton', isDefault: true },
      { id: 'unit_bag', label: 'شيكارة', code: 'Bag', isDefault: true },
    ],
    contractorSpecializations: [
      { id: 'spec_excavation', label: 'حفر وردم', isDefault: true },
      { id: 'spec_concrete', label: 'نجارة وحدادة وخرسانة', isDefault: true },
      { id: 'spec_masonry', label: 'مباني (بلوك)', isDefault: true },
      { id: 'spec_plaster', label: 'لياسة / محارة', isDefault: true },
      { id: 'spec_plumbing', label: 'سباكة', isDefault: true },
      { id: 'spec_electrical', label: 'كهرباء', isDefault: true },
      { id: 'spec_tiling', label: 'بلاط وسيراميك', isDefault: true },
      { id: 'spec_painting', label: 'دهانات', isDefault: true },
      { id: 'spec_insulation', label: 'عزل مائي وحراري', isDefault: true },
      { id: 'spec_aluminum', label: 'ألمنيوم وواجهات', isDefault: true },
    ],
    activityCategories: [
      { id: 'cat_sub', label: 'أعمال التأسيس والحفر', isDefault: true },
      { id: 'cat_struct', label: 'أعمال الهيكل الخرساني', isDefault: true },
      { id: 'cat_arch', label: 'أعمال المباني والتشطيبات', isDefault: true },
      { id: 'cat_mep', label: 'أعمال الكهرباء والسباكة (MEP)', isDefault: true },
      { id: 'cat_ext', label: 'أعمال الواجهات والخارجية', isDefault: true },
      { id: 'cat_handover', label: 'تسليم واستلام ومراحل فاصلة', isDefault: true },
    ],
    itemTypes: [
      { id: 'type_exec', label: 'بند تنفيذي', isDefault: true },
      { id: 'type_supply', label: 'توريد وتركيب', isDefault: true },
      { id: 'type_labor', label: 'مصنعية فقط', isDefault: true },
      { id: 'type_inspect', label: 'اعتماد / فحص استشاري', isDefault: true },
    ],
    contractorStatuses: [
      { id: 'c_avail', label: 'متاح', code: 'available', color: 'green', isDefault: true },
      { id: 'c_busy', label: 'مشغول', code: 'busy', color: 'blue', isDefault: true },
      { id: 'c_susp', label: 'موقوف', code: 'suspended', color: 'red', isDefault: true },
      { id: 'c_wait_mat', label: 'بانتظار مواد', code: 'waiting_materials', color: 'amber', isDefault: true },
      { id: 'c_wait_insp', label: 'بانتظار فحص / اعتماد', code: 'waiting_inspection', color: 'amber', isDefault: true },
      { id: 'c_done', label: 'أنهى العمل', code: 'completed', color: 'green', isDefault: true },
    ],
    activityStatuses: [
      { id: 'a_not_started', label: 'لم يبدأ', code: 'not_started', color: 'slate', isDefault: true },
      { id: 'a_in_progress', label: 'قيد التنفيذ', code: 'in_progress', color: 'blue', isDefault: true },
      { id: 'a_delayed', label: 'متأخر', code: 'delayed', color: 'red', isDefault: true },
      { id: 'a_on_hold', label: 'متوقف مؤقتاً', code: 'on_hold', color: 'amber', isDefault: true },
      { id: 'a_completed', label: 'مكتمل', code: 'completed', color: 'green', isDefault: true },
    ],
    materialCategories: [
      { id: 'mcat_cement', label: 'إسمنت ومواد رابطة', isDefault: true },
      { id: 'mcat_agg', label: 'رمل وبحص وركام', isDefault: true },
      { id: 'mcat_steel', label: 'حديد تسليح', isDefault: true },
      { id: 'mcat_block', label: 'بلوك وطوب', isDefault: true },
      { id: 'mcat_plumb', label: 'مواد سباكة', isDefault: true },
      { id: 'mcat_elec', label: 'مواد كهرباء', isDefault: true },
      { id: 'mcat_finish', label: 'مواد تشطيب وبلاط', isDefault: true },
      { id: 'mcat_insul', label: 'مواد عزل', isDefault: true },
    ],
    materialNames: [
      { id: 'mname_cem_ord', label: 'إسمنت بورتلاندي عادي', isDefault: true },
      { id: 'mname_cem_res', label: 'إسمنت مقاوم للأملاح', isDefault: true },
      { id: 'mname_sand', label: 'رمل (بطحاء)', isDefault: true },
      { id: 'mname_gravel', label: 'بحص / سن', isDefault: true },
      { id: 'mname_rebar', label: 'حديد تسليح', isDefault: true },
      { id: 'mname_block20', label: 'بلوك إسمنتي 20 سم', isDefault: true },
      { id: 'mname_block15', label: 'بلوك إسمنتي 15 سم', isDefault: true },
      { id: 'mname_plaster_mix', label: 'مونة لياسة جاهزة', isDefault: true },
    ],
  };
}

export function createEmptyDatabase(params: {
  companyName: string;
  logoDataUrl: string | null;
  supervisingEngineerDefault?: string;
  currency?: string;
}): MimarDatabase {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    fileId: uid('mimar'),
    lastModifiedAt: now,
    company: {
      name: params.companyName.trim(),
      logoDataUrl: params.logoDataUrl,
      supervisingEngineerDefault: params.supervisingEngineerDefault?.trim() || '',
      currency: params.currency?.trim() || 'ر.س',
      address: '',
      notes: '',
      createdAt: now,
    },
    settings: createDefaultSettings(),
    buildings: [],
    wbsNodes: [],
    activities: [],
    dependencies: [],
    baselines: [],
    contractors: [],
    statements: [],
    weeklySnapshots: [],
    materialReceipts: [],
    consumptionRates: [],
    issues: [],
    attachments: [],
    savedReports: [],
  };
}
