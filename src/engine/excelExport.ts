import * as XLSX from 'xlsx';
import {
  Activity,
  Contractor,
  ContractorStatement,
  MaterialReceipt,
  MimarDatabase,
} from '../types/mimar';
import {
  calculateEstimatedConsumption,
  calculateMaterialBalances,
  computeActivityCost,
  getActivityPhysicalProgress,
} from './calculations';

function makeRtlSheet(rows: Record<string, string | number | null>[]) {
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!views'] = [{ rightToLeft: true }];
  return sheet;
}

export function exportActivitiesExcel(db: MimarDatabase, activities: Activity[], fileName = 'MIMAR_Activities.xlsx') {
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));
  const statusMap = new Map(db.settings.activityStatuses.map((s) => [s.id, s.label]));
  const wbsMap = new Map(db.wbsNodes.map((w) => [w.id, `${w.code} ${w.name}`]));

  const rows = activities.map((a) => {
    const cost = computeActivityCost(a);
    return {
      'رقم النشاط': a.activityCode,
      'المبنى': buildingMap.get(a.buildingId) || '',
      'الهيكل WBS': a.wbsId ? wbsMap.get(a.wbsId) || '' : '',
      'اسم النشاط': a.name,
      'الوصف': a.description,
      'المقاول': a.contractorId ? contractorMap.get(a.contractorId) || '' : 'غير مسند',
      'الوحدة': a.unitId ? unitMap.get(a.unitId) || '' : '',
      'الكمية الكلية': a.totalQuantity ?? 'غير محدد',
      'الكمية المنفذة': a.executedQuantity ?? 'غير محدد',
      'بداية مخططة': a.plannedStart,
      'نهاية مخططة': a.plannedFinish,
      'المدة (يوم)': a.durationDays,
      'المخطط %': a.plannedProgress,
      'الفعلي %': getActivityPhysicalProgress(a),
      'سعر الوحدة': a.unitRate ?? 'غير محدد',
      'التكلفة التقديرية/المحسوبة': cost.calculatedCost ?? 'غير محدد',
      'التكلفة الفعلية': cost.actualCost ?? 'غير محدد',
      'الحالة': a.statusId ? statusMap.get(a.statusId) || '' : '',
      'ملاحظات': a.notes,
    };
  });

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(rows), 'الأنشطة');
  XLSX.writeFile(wb, fileName);
}

export function exportMaterialsExcel(
  db: MimarDatabase,
  buildingFilter: string | 'all' = 'all',
  fileName = 'MIMAR_Materials.xlsx'
) {
  const balances = calculateMaterialBalances(db, buildingFilter);
  const receipts = db.materialReceipts.filter(
    (r) => !r.archived && (buildingFilter === 'all' || r.buildingId === buildingFilter)
  );
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));
  const catMap = new Map(db.settings.materialCategories.map((c) => [c.id, c.label]));

  const balanceRows = balances.map((b) => ({
    'المبنى': b.buildingLabel,
    'المادة': b.materialName,
    'الفئة': b.categoryLabel,
    'الوحدة': b.unitLabel,
    'إجمالي الوارد المسجل': b.totalReceived,
    'الاستهلاك التقديري (معاملات)': b.estimatedConsumption,
    'المتبقي المحسوب': b.calculatedRemaining,
    'عدد حركات التوريد': b.receiptCount,
    'آخر توريد': b.lastReceivedDate,
  }));

  const receiptRows = receipts.map((r: MaterialReceipt) => ({
    'المبنى': buildingMap.get(r.buildingId) || '',
    'المادة': r.materialName,
    'الفئة': r.categoryId ? catMap.get(r.categoryId) || '' : '',
    'الكمية الواردة': r.quantityReceived,
    'الوحدة': r.unitId ? unitMap.get(r.unitId) || '' : '',
    'تاريخ التوريد': r.dateReceived,
    'ملاحظات': r.notes,
  }));

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(balanceRows), 'أرصدة المواد');
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(receiptRows), 'سجل الوارد');
  XLSX.writeFile(wb, fileName);
}

export function exportStatementExcel(db: MimarDatabase, statement: ContractorStatement) {
  const contractor = db.contractors.find((c) => c.id === statement.contractorId);
  const building = statement.buildingId
    ? db.buildings.find((b) => b.id === statement.buildingId)
    : null;

  const rows = statement.items.map((item, idx) => ({
    'م': idx + 1,
    'اسم المستخلص': statement.name,
    'رقم المستخلص': statement.statementNumber,
    'المقاول': contractor?.name || '',
    'المبنى': building ? `${building.code ? building.code + ' - ' : ''}${building.name}` : 'متعدد المباني',
    'المهندس المشرف': statement.supervisingEngineer,
    'تاريخ المستخلص': statement.statementDate,
    'البند': item.itemName,
    'الوصف': item.itemDescription,
    'الكمية': item.quantity ?? 'غير محدد',
    'الوحدة': item.unitLabel,
    'سعر الوحدة': item.unitPrice ?? 'غير محدد',
    'الإجمالي': item.totalCost ?? 'غير محدد',
    'نسبة الإنجاز المسجلة %': item.completionPercentage,
    'ملاحظات': item.notes,
  }));

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(rows), 'بنود المستخلص');
  XLSX.writeFile(wb, `Statement_${statement.statementNumber}.xlsx`);
}

export function exportPeriodicReportExcel(params: {
  db: MimarDatabase;
  title: string;
  activities: Activity[];
  receipts: MaterialReceipt[];
  contractors: Contractor[];
  buildingFilter: string | 'all';
}) {
  const { db, title, activities, receipts, contractors, buildingFilter } = params;
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));
  const specMap = new Map(db.settings.contractorSpecializations.map((s) => [s.id, s.label]));
  const cStatusMap = new Map(db.settings.contractorStatuses.map((s) => [s.id, s.label]));

  const actRows = activities.map((a) => {
    const cost = computeActivityCost(a);
    return {
      'المبنى': buildingMap.get(a.buildingId) || '',
      'النشاط': a.name,
      'الوصف': a.description,
      'المقاول': a.contractorId ? contractorMap.get(a.contractorId) || '' : 'غير مسند',
      'بداية مخططة': a.plannedStart,
      'نهاية مخططة': a.plannedFinish,
      'بداية فعلية': a.actualStart || '—',
      'نهاية فعلية': a.actualFinish || '—',
      'الكمية المنفذة': a.executedQuantity ?? 'غير محدد',
      'الوحدة': a.unitId ? unitMap.get(a.unitId) || '' : '',
      'المخطط %': a.plannedProgress,
      'الفعلي %': getActivityPhysicalProgress(a),
      'سعر الوحدة': a.unitRate ?? 'غير محدد',
      'الإجمالي': cost.actualCost ?? 'غير محدد',
    };
  });

  const recRows = receipts.map((r) => ({
    'المبنى': buildingMap.get(r.buildingId) || '',
    'المادة': r.materialName,
    'الكمية الواردة': r.quantityReceived,
    'الوحدة': r.unitId ? unitMap.get(r.unitId) || '' : '',
    'التاريخ': r.dateReceived,
    'ملاحظات': r.notes,
  }));

  const estRows = calculateEstimatedConsumption(db, buildingFilter).map((e) => ({
    'المبنى': e.buildingLabel,
    'النشاط': e.activityName,
    'المادة': e.materialName,
    'الكمية المنفذة': e.executedQuantity,
    'معامل الاستهلاك': e.consumptionPerUnit,
    'الاستهلاك التقديري': e.estimatedQuantity,
    'الوحدة': e.materialUnitLabel,
  }));

  const contRows = contractors.map((c) => ({
    'المقاول': c.name,
    'التخصص': c.specializationId ? specMap.get(c.specializationId) || '' : '',
    'الحالة': c.statusId ? cStatusMap.get(c.statusId) || '' : '',
    'سبب الإيقاف': c.suspensionReason || '',
    'ملاحظات': c.notes,
  }));

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(actRows), 'الأنشطة');
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(recRows), 'المواد الواردة');
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(estRows), 'الاستهلاك التقديري');
  XLSX.utils.book_append_sheet(wb, makeRtlSheet(contRows), 'المقاولون');

  const safeName = title.replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, '_');
  XLSX.writeFile(wb, `${safeName || 'MIMAR_Report'}.xlsx`);
}
