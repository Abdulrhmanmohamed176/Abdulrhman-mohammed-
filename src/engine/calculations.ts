import {
  Activity,
  Building,
  Contractor,
  ContractorStatement,
  MaterialConsumptionRate,
  MaterialReceipt,
  MimarDatabase,
  WednesdayFollowupEntry,
} from '../types/mimar';
import { diffDays, formatIsoDate } from './cpm';

/**
 * Returns the effective physical progress percentage for an activity.
 * Separate from contractor statement percentages!
 */
export function getActivityPhysicalProgress(activity: Activity): number {
  if (activity.progressMethod === 'quantity' && activity.totalQuantity && activity.totalQuantity > 0) {
    const exec = activity.executedQuantity ?? 0;
    return Math.min(100, Math.max(0, Math.round((exec / activity.totalQuantity) * 1000) / 10));
  }
  return Math.min(100, Math.max(0, Number(activity.actualProgress) || 0));
}

/**
 * Returns weighted (by duration or equal count when durations are 0) building physical progress.
 */
export function getBuildingProgress(activities: Activity[], buildingId: string): {
  actual: number;
  planned: number;
  totalCount: number;
  completedCount: number;
  inProgressCount: number;
  delayedCount: number;
} {
  const list = activities.filter((a) => !a.archived && a.buildingId === buildingId);
  if (list.length === 0) {
    return { actual: 0, planned: 0, totalCount: 0, completedCount: 0, inProgressCount: 0, delayedCount: 0 };
  }

  const today = formatIsoDate(new Date());
  let weightSum = 0;
  let actualSum = 0;
  let plannedSum = 0;
  let completedCount = 0;
  let inProgressCount = 0;
  let delayedCount = 0;

  for (const a of list) {
    const weight = Math.max(1, a.durationDays || 1);
    const actual = getActivityPhysicalProgress(a);
    weightSum += weight;
    actualSum += actual * weight;
    plannedSum += (a.plannedProgress || 0) * weight;
    if (actual >= 100) completedCount++;
    else if (actual > 0) inProgressCount++;
    if (actual < 100 && diffDays(today, a.plannedFinish) < 0) delayedCount++;
  }

  return {
    actual: Math.round((actualSum / weightSum) * 10) / 10,
    planned: Math.round((plannedSum / weightSum) * 10) / 10,
    totalCount: list.length,
    completedCount,
    inProgressCount,
    delayedCount,
  };
}

/**
 * Computes optional total cost for an activity (Executed Qty × Unit Price if available).
 */
export function computeActivityCost(activity: Activity): {
  calculatedCost: number | null;
  plannedCost: number | null;
  actualCost: number | null;
  hasUnitRate: boolean;
} {
  const hasUnitRate = activity.unitRate !== null && activity.unitRate !== undefined;
  let calculatedCost: number | null = null;
  if (hasUnitRate && activity.executedQuantity !== null && activity.executedQuantity !== undefined) {
    calculatedCost = Math.round(activity.executedQuantity * (activity.unitRate as number) * 100) / 100;
  }
  return {
    calculatedCost,
    plannedCost: activity.plannedCost ?? null,
    actualCost: activity.actualCost ?? calculatedCost,
    hasUnitRate,
  };
}

export function formatCurrency(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'غير محدد';
  }
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${currency}`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'غير محدد';
  }
  return value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/**
 * Detects overlapping activities assigned to the same contractor.
 */
export interface ContractorOverlap {
  contractorId: string;
  activityA: Activity;
  activityB: Activity;
  overlapDays: number;
}

export function detectContractorOverlaps(activities: Activity[]): ContractorOverlap[] {
  const active = activities.filter((a) => !a.archived && a.contractorId && a.type !== 'milestone');
  const byContractor = new Map<string, Activity[]>();
  for (const a of active) {
    const cid = a.contractorId!;
    if (!byContractor.has(cid)) byContractor.set(cid, []);
    byContractor.get(cid)!.push(a);
  }

  const overlaps: ContractorOverlap[] = [];
  for (const [contractorId, list] of byContractor.entries()) {
    const sorted = [...list].sort((x, y) => x.plannedStart.localeCompare(y.plannedStart));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        if (b.plannedStart <= a.plannedFinish) {
          const endOverlap = a.plannedFinish < b.plannedFinish ? a.plannedFinish : b.plannedFinish;
          const overlapDays = Math.max(1, diffDays(b.plannedStart, endOverlap) + 1);
          overlaps.push({ contractorId, activityA: a, activityB: b, overlapDays });
        }
      }
    }
  }
  return overlaps;
}

/**
 * Computes live Wednesday Statement Follow-up rows directly from real DB records.
 * Strictly separates actual physical progress from contractor statement percentage!
 */
export function buildWednesdayFollowup(db: MimarDatabase): WednesdayFollowupEntry[] {
  const activeBuildings = new Map<string, Building>();
  for (const b of db.buildings) {
    if (!b.archived) activeBuildings.set(b.id, b);
  }

  const contractorMap = new Map<string, Contractor>();
  for (const c of db.contractors) {
    contractorMap.set(c.id, c);
  }

  // Gather latest statement record per activity
  const latestByActivity = new Map<
    string,
    { pct: number; date: string; statement: ContractorStatement }
  >();

  const validStatements = db.statements
    .filter((s) => !s.archived)
    .sort((a, b) => a.statementDate.localeCompare(b.statementDate));

  for (const stmt of validStatements) {
    for (const item of stmt.items) {
      if (!item.activityId) continue;
      const existing = latestByActivity.get(item.activityId);
      if (
        !existing ||
        stmt.statementDate > existing.date ||
        (stmt.statementDate === existing.date && item.completionPercentage >= existing.pct)
      ) {
        latestByActivity.set(item.activityId, {
          pct: item.completionPercentage,
          date: stmt.statementDate,
          statement: stmt,
        });
      }
    }
  }

  const entries: WednesdayFollowupEntry[] = [];
  for (const act of db.activities) {
    if (act.archived || act.type === 'milestone') continue;
    const building = activeBuildings.get(act.buildingId);
    if (!building) continue;

    const actualPct = getActivityPhysicalProgress(act);
    const latest = latestByActivity.get(act.id);
    const latestPct = latest?.pct ?? 0;

    // Include activities that have progress, are completed, or have a contractor/statement linked
    const hasProgress = actualPct > 0;
    const hasStatement = Boolean(latest);
    if (!hasProgress && !hasStatement && !act.contractorId) continue;

    const workCompleted = actualPct >= 100;
    const statementReached100 = latestPct >= 100;

    let statementStatus: WednesdayFollowupEntry['statementStatus'] = 'missing';
    if (!latest) {
      statementStatus = 'missing';
    } else if (latestPct >= 100 && latest.statement.prepStatus === 'printed') {
      statementStatus = 'printed_complete';
    } else if (latest.statement.prepStatus === 'draft') {
      statementStatus = 'draft';
    } else if (latest.statement.prepStatus === 'prepared') {
      statementStatus = statementReached100 ? 'prepared' : 'partial';
    } else {
      statementStatus = 'partial';
    }

    const contractor = act.contractorId ? contractorMap.get(act.contractorId) : null;
    entries.push({
      activityId: act.id,
      buildingId: building.id,
      buildingLabel: `${building.code ? building.code + ' - ' : ''}${building.name}`,
      contractorId: act.contractorId,
      contractorName: contractor?.name || 'غير مسند لمقاول',
      activityName: act.name,
      latestStatementPct: latestPct,
      actualProgressPct: actualPct,
      workCompleted,
      statementReached100,
      statementStatus,
    });
  }

  // Sort: highest gap first (completed work without 100% statement at top)
  return entries.sort((a, b) => {
    const gapA = a.actualProgressPct - a.latestStatementPct;
    const gapB = b.actualProgressPct - b.latestStatementPct;
    return gapB - gapA;
  });
}

/**
 * Aggregates material balances per building + material name + unit.
 */
export interface MaterialBalanceRow {
  key: string;
  buildingId: string;
  buildingLabel: string;
  materialName: string;
  categoryId: string | null;
  categoryLabel: string;
  unitId: string | null;
  unitLabel: string;
  totalReceived: number;
  estimatedConsumption: number;
  calculatedRemaining: number;
  receiptCount: number;
  lastReceivedDate: string;
}

export function calculateMaterialBalances(
  db: MimarDatabase,
  buildingFilter: string | 'all' = 'all'
): MaterialBalanceRow[] {
  const buildingMap = new Map(db.buildings.filter((b) => !b.archived).map((b) => [b.id, b]));
  const catMap = new Map(db.settings.materialCategories.map((c) => [c.id, c.label]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));

  const rows = new Map<string, MaterialBalanceRow>();

  for (const rec of db.materialReceipts) {
    if (rec.archived) continue;
    if (buildingFilter !== 'all' && rec.buildingId !== buildingFilter) continue;
    const b = buildingMap.get(rec.buildingId);
    if (!b) continue;

    const unitLabel = rec.unitId ? unitMap.get(rec.unitId) || 'وحدة' : 'وحدة';
    const key = `${rec.buildingId}::${rec.materialName.trim().toLowerCase()}::${unitLabel}`;
    if (!rows.has(key)) {
      rows.set(key, {
        key,
        buildingId: rec.buildingId,
        buildingLabel: `${b.code ? b.code + ' - ' : ''}${b.name}`,
        materialName: rec.materialName.trim(),
        categoryId: rec.categoryId,
        categoryLabel: rec.categoryId ? catMap.get(rec.categoryId) || 'عام' : 'عام',
        unitId: rec.unitId,
        unitLabel,
        totalReceived: 0,
        estimatedConsumption: 0,
        calculatedRemaining: 0,
        receiptCount: 0,
        lastReceivedDate: rec.dateReceived,
      });
    }
    const row = rows.get(key)!;
    row.totalReceived += Number(rec.quantityReceived) || 0;
    row.receiptCount += 1;
    if (rec.dateReceived > row.lastReceivedDate) row.lastReceivedDate = rec.dateReceived;
  }

  // Estimate consumption strictly from configured MaterialConsumptionRate entries
  const estimated = calculateEstimatedConsumption(db, buildingFilter);
  for (const est of estimated) {
    const key = `${est.buildingId}::${est.materialName.trim().toLowerCase()}::${est.materialUnitLabel}`;
    if (rows.has(key)) {
      rows.get(key)!.estimatedConsumption += est.estimatedQuantity;
    } else {
      const b = buildingMap.get(est.buildingId);
      if (!b) continue;
      rows.set(key, {
        key,
        buildingId: est.buildingId,
        buildingLabel: `${b.code ? b.code + ' - ' : ''}${b.name}`,
        materialName: est.materialName.trim(),
        categoryId: null,
        categoryLabel: 'مقدر بالمعاملات',
        unitId: null,
        unitLabel: est.materialUnitLabel,
        totalReceived: 0,
        estimatedConsumption: est.estimatedQuantity,
        calculatedRemaining: -est.estimatedQuantity,
        receiptCount: 0,
        lastReceivedDate: '',
      });
    }
  }

  return Array.from(rows.values()).map((r) => ({
    ...r,
    totalReceived: Math.round(r.totalReceived * 100) / 100,
    estimatedConsumption: Math.round(r.estimatedConsumption * 100) / 100,
    calculatedRemaining: Math.round((r.totalReceived - r.estimatedConsumption) * 100) / 100,
  }));
}

export interface EstimatedConsumptionItem {
  rateId: string;
  buildingId: string;
  buildingLabel: string;
  activityId: string;
  activityName: string;
  executedQuantity: number;
  activityUnitLabel: string;
  materialName: string;
  consumptionPerUnit: number;
  materialUnitLabel: string;
  estimatedQuantity: number;
}

export function calculateEstimatedConsumption(
  db: MimarDatabase,
  buildingFilter: string | 'all' = 'all'
): EstimatedConsumptionItem[] {
  const buildingMap = new Map(db.buildings.filter((b) => !b.archived).map((b) => [b.id, b]));
  const rates = db.consumptionRates.filter((r) => !r.archived);
  const results: EstimatedConsumptionItem[] = [];

  for (const rate of rates) {
    for (const act of db.activities) {
      if (act.archived) continue;
      if (buildingFilter !== 'all' && act.buildingId !== buildingFilter) continue;
      const b = buildingMap.get(act.buildingId);
      if (!b) continue;

      const matchesActivity = rate.activityId && rate.activityId === act.id;
      const matchesCategory =
        !rate.activityId && rate.activityCategoryId && rate.activityCategoryId === act.categoryId;
      const matchesLabel =
        !rate.activityId &&
        !rate.activityCategoryId &&
        rate.activityLabel.trim().length > 0 &&
        act.name.toLowerCase().includes(rate.activityLabel.trim().toLowerCase());

      if (!matchesActivity && !matchesCategory && !matchesLabel) continue;

      const execQty = act.executedQuantity ?? 0;
      if (execQty <= 0) continue;

      results.push({
        rateId: rate.id,
        buildingId: act.buildingId,
        buildingLabel: `${b.code ? b.code + ' - ' : ''}${b.name}`,
        activityId: act.id,
        activityName: act.name,
        executedQuantity: execQty,
        activityUnitLabel: rate.activityUnitLabel,
        materialName: rate.materialName,
        consumptionPerUnit: rate.consumptionPerUnit,
        materialUnitLabel: rate.materialUnitLabel,
        estimatedQuantity: Math.round(execQty * rate.consumptionPerUnit * 100) / 100,
      });
    }
  }
  return results;
}

/**
 * Returns the nearest Wednesday ISO date (today if Wed, otherwise previous Wednesday).
 */
export function getLatestWednesdayIso(): string {
  const d = new Date();
  const day = d.getDay(); // 0=Sun..3=Wed..6=Sat
  const diff = (day + 7 - 3) % 7;
  d.setDate(d.getDate() - diff);
  return formatIsoDate(d);
}
