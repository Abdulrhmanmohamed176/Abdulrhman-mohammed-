export type NavigationSection =
  | 'dashboard'
  | 'buildings'
  | 'scheduling'
  | 'master-schedule'
  | 'wbs-activities'
  | 'contractors'
  | 'contractor-planner'
  | 'statements'
  | 'wednesday-followup'
  | 'materials'
  | 'consumption-rates'
  | 'cost-management'
  | 'reports'
  | 'archive'
  | 'settings';

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export type ProgressMethod = 'manual' | 'quantity';

export type ActivityType = 'task' | 'milestone';

export interface LookupItem {
  id: string;
  label: string;
  code?: string;
  color?: 'blue' | 'green' | 'slate' | 'amber' | 'red';
  isDefault?: boolean;
  archived?: boolean;
}

export interface CompanyInfo {
  name: string;
  logoDataUrl: string | null;
  supervisingEngineerDefault: string;
  currency: string;
  address: string;
  notes: string;
  createdAt: string;
}

export interface AppSettings {
  autoSaveMinutes: number;
  defaultReportIncludePhotos: boolean;
  defaultReportIncludeCosts: boolean;
  defaultReportIncludeMaterials: boolean;
  defaultReportIncludeConsumption: boolean;
  defaultReportIncludeIssues: boolean;
  defaultReportIncludeContractors: boolean;
  defaultReportFooterNote: string;
  workDaysPerWeek: number;
  units: LookupItem[];
  contractorSpecializations: LookupItem[];
  activityCategories: LookupItem[];
  itemTypes: LookupItem[];
  contractorStatuses: LookupItem[];
  activityStatuses: LookupItem[];
  materialCategories: LookupItem[];
  materialNames: LookupItem[];
}

export interface AttachmentRecord {
  id: string;
  entityType: 'building' | 'activity' | 'report' | 'issue' | 'statement';
  entityId: string;
  buildingId: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string; // Stored directly inside the .mimar archive
  caption: string;
  uploadedAt: string;
  archived?: boolean;
}

export interface Building {
  id: string;
  code: string; // Building number / code e.g. "159"
  name: string;
  ownerName: string;
  address: string;
  areaLocation: string;
  floorsCount?: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface WbsNode {
  id: string;
  buildingId: string;
  parentId: string | null;
  code: string;
  name: string;
  sortOrder: number;
  notes: string;
  createdAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface ActivityDependency {
  id: string;
  predecessorId: string;
  successorId: string;
  type: DependencyType;
  lagDays: number;
}

export interface Activity {
  id: string;
  buildingId: string;
  wbsId: string | null;
  activityCode: string; // e.g. "B159-A010"
  name: string;
  description: string;
  type: ActivityType;
  categoryId: string | null;
  itemTypeId: string | null;
  unitId: string | null;
  totalQuantity: number | null;
  executedQuantity: number | null;
  plannedStart: string; // ISO YYYY-MM-DD
  plannedFinish: string; // ISO YYYY-MM-DD
  actualStart: string | null;
  actualFinish: string | null;
  durationDays: number;
  plannedProgress: number; // 0..100
  actualProgress: number; // 0..100 (physical progress — independent from contractor statement %)
  progressMethod: ProgressMethod;
  unitRate: number | null; // Optional
  plannedCost: number | null; // Optional
  actualCost: number | null; // Optional
  contractorId: string | null;
  statusId: string | null;
  delayReason: string;
  notes: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface BaselineActivitySnapshot {
  activityId: string;
  plannedStart: string;
  plannedFinish: string;
  durationDays: number;
  plannedCost: number | null;
  plannedProgress: number;
}

export interface ScheduleBaseline {
  id: string;
  buildingId: string;
  name: string;
  notes: string;
  createdAt: string;
  isActive: boolean;
  snapshots: BaselineActivitySnapshot[];
}

export interface Contractor {
  id: string;
  name: string;
  specializationId: string | null;
  statusId: string | null;
  suspensionReason: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface StatementItem {
  id: string;
  activityId: string | null;
  itemName: string;
  itemDescription: string;
  quantity: number | null;
  unitLabel: string;
  unitPrice: number | null; // Optional — never mandatory
  totalCost: number | null; // Computed when quantity & unitPrice exist
  completionPercentage: number; // Historical snapshot at statement date
  notes: string;
}

export type StatementPrepStatus = 'draft' | 'prepared' | 'printed';

export interface ContractorStatement {
  id: string;
  statementNumber: string;
  name: string;
  contractorId: string;
  buildingId: string | null; // null if spans multiple buildings
  supervisingEngineer: string;
  statementDate: string; // YYYY-MM-DD
  periodStart: string;
  periodEnd: string;
  scopeType: 'contractor' | 'activity' | 'item' | 'group' | 'building';
  prepStatus: StatementPrepStatus;
  printedAt: string | null; // ONLY set when user explicitly clicks "تسجيل كـ مطبوع" or prints
  printCount: number;
  items: StatementItem[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface WednesdayFollowupEntry {
  activityId: string;
  buildingId: string;
  buildingLabel: string;
  contractorId: string | null;
  contractorName: string;
  activityName: string;
  latestStatementPct: number;
  actualProgressPct: number;
  workCompleted: boolean;
  statementReached100: boolean;
  statementStatus: 'missing' | 'partial' | 'draft' | 'prepared' | 'printed_complete';
}

export interface WeeklyFollowupSnapshot {
  id: string;
  wednesdayDate: string; // YYYY-MM-DD
  recordedAt: string;
  notes: string;
  entries: WednesdayFollowupEntry[];
}

export interface MaterialReceipt {
  id: string;
  buildingId: string;
  materialName: string;
  categoryId: string | null;
  quantityReceived: number;
  unitId: string | null;
  dateReceived: string; // YYYY-MM-DD
  notes: string;
  createdAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface MaterialConsumptionRate {
  id: string;
  activityLabel: string; // Free text or linked to activity/category
  activityId: string | null;
  activityCategoryId: string | null;
  materialName: string;
  consumptionPerUnit: number;
  activityUnitLabel: string;
  materialUnitLabel: string;
  notes: string;
  createdAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface IssueLog {
  id: string;
  buildingId: string;
  activityId: string | null;
  contractorId: string | null;
  title: string;
  description: string;
  type: 'problem' | 'delay' | 'observation' | 'update';
  severity: 'low' | 'medium' | 'high';
  date: string;
  resolved: boolean;
  resolvedDate: string | null;
  createdAt: string;
  archived: boolean;
  archivedAt?: string;
}

export interface SavedReportDraft {
  id: string;
  title: string;
  buildingId: string | 'all';
  contractorId: string | 'all';
  categoryId: string | 'all';
  periodStart: string;
  periodEnd: string;
  supervisingEngineer: string;
  additionalInfo: string;
  notes: string;
  problemsText: string;
  includeSections: {
    activities: boolean;
    costs: boolean;
    materials: boolean;
    consumption: boolean;
    contractors: boolean;
    issues: boolean;
    photos: boolean;
    progressSummary: boolean;
  };
  createdAt: string;
}

export interface MimarDatabase {
  schemaVersion: number;
  fileId: string;
  lastModifiedAt: string;
  company: CompanyInfo;
  settings: AppSettings;
  buildings: Building[];
  wbsNodes: WbsNode[];
  activities: Activity[];
  dependencies: ActivityDependency[];
  baselines: ScheduleBaseline[];
  contractors: Contractor[];
  statements: ContractorStatement[];
  weeklySnapshots: WeeklyFollowupSnapshot[];
  materialReceipts: MaterialReceipt[];
  consumptionRates: MaterialConsumptionRate[];
  issues: IssueLog[];
  attachments: AttachmentRecord[];
  savedReports: SavedReportDraft[];
}

export interface CpmMetrics {
  activityId: string;
  earlyStart: number;
  earlyFinish: number;
  lateStart: number;
  lateFinish: number;
  totalFloat: number;
  freeFloat: number;
  isCritical: boolean;
  isDelayed: boolean;
  delayDays: number;
  scheduleVarianceDays: number;
  hasCircularError: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}
