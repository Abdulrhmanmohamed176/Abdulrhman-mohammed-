import React, { useEffect, useMemo, useState } from 'react';
import {
  ListTree,
  Plus,
  Search,
  Edit3,
  Archive,
  Download,
  FolderPlus,
  Diamond,
  Link2,
  Trash2,
  Building2,
  SlidersHorizontal,
} from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import {
  Activity,
  ActivityDependency,
  ActivityType,
  DependencyType,
  ProgressMethod,
  WbsNode,
} from '../../types/mimar';
import { todayIso, uid } from '../../data/defaults';
import { addDaysIso, autoScheduleBuildingActivities, computeDurationDays, wouldCreateCycle } from '../../engine/cpm';
import { formatCurrency, getActivityPhysicalProgress } from '../../engine/calculations';
import { exportActivitiesExcel } from '../../engine/excelExport';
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

export function WbsActivitiesModule() {
  const { db, updateDb, notify, requestConfirm, navigate, navTarget, clearNavTarget } = useMimar();
  const activeBuildings = useMemo(
    () => (db ? db.buildings.filter((b) => !b.archived) : []),
    [db]
  );

  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [selectedWbsFilter, setSelectedWbsFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [wbsModalOpen, setWbsModalOpen] = useState(false);
  const [editingWbs, setEditingWbs] = useState<WbsNode | null>(null);
  const [wbsForm, setWbsForm] = useState({ code: '', name: '', parentId: '', notes: '' });

  const [actModalOpen, setActModalOpen] = useState(false);
  const [editingAct, setEditingAct] = useState<Activity | null>(null);
  const [depModalAct, setDepModalAct] = useState<Activity | null>(null);
  const [newDep, setNewDep] = useState<{ predecessorId: string; type: DependencyType; lagDays: string }>({
    predecessorId: '',
    type: 'FS',
    lagDays: '0',
  });

  const [actForm, setActForm] = useState({
    activityCode: '',
    name: '',
    description: '',
    wbsId: '',
    type: 'task' as ActivityType,
    categoryId: '',
    itemTypeId: '',
    unitId: '',
    totalQuantity: '',
    executedQuantity: '',
    plannedStart: todayIso(),
    plannedFinish: addDaysIso(todayIso(), 6),
    actualStart: '',
    actualFinish: '',
    plannedProgress: '0',
    actualProgress: '0',
    progressMethod: 'manual' as ProgressMethod,
    unitRate: '',
    plannedCost: '',
    actualCost: '',
    contractorId: '',
    statusId: '',
    delayReason: '',
    notes: '',
  });

  useEffect(() => {
    if (!selectedBuildingId && activeBuildings.length > 0) {
      setSelectedBuildingId(activeBuildings[0].id);
    }
  }, [activeBuildings, selectedBuildingId]);

  useEffect(() => {
    if (navTarget?.buildingId) {
      setSelectedBuildingId(navTarget.buildingId);
      clearNavTarget();
    }
  }, [navTarget, clearNavTarget]);

  if (!db) return null;

  const wbsNodes = useMemo(
    () =>
      db.wbsNodes
        .filter((w) => !w.archived && w.buildingId === selectedBuildingId)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [db.wbsNodes, selectedBuildingId]
  );

  const orderedWbs = useMemo(() => {
    const res: { node: WbsNode; depth: number }[] = [];
    const visit = (parentId: string | null, depth: number) => {
      const children = wbsNodes.filter((n) => (n.parentId || null) === parentId);
      for (const ch of children) {
        res.push({ node: ch, depth });
        visit(ch.id, depth + 1);
      }
    };
    visit(null, 0);
    const included = new Set(res.map((r) => r.node.id));
    for (const n of wbsNodes) {
      if (!included.has(n.id)) res.push({ node: n, depth: 0 });
    }
    return res;
  }, [wbsNodes]);

  const activeContractors = db.contractors.filter((c) => !c.archived);
  const contractorMap = new Map(db.contractors.map((c) => [c.id, c.name]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));
  const statusMap = new Map(db.settings.activityStatuses.map((s) => [s.id, s]));
  const wbsMap = new Map(wbsNodes.map((w) => [w.id, w]));

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.activities
      .filter((a) => !a.archived && a.buildingId === selectedBuildingId)
      .filter((a) => {
        if (selectedWbsFilter === 'all') return true;
        if (selectedWbsFilter === 'none') return !a.wbsId;
        return a.wbsId === selectedWbsFilter;
      })
      .filter(
        (a) =>
          !q ||
          a.name.toLowerCase().includes(q) ||
          a.activityCode.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q)
      )
      .sort((a, b) => a.plannedStart.localeCompare(b.plannedStart));
  }, [db.activities, selectedBuildingId, selectedWbsFilter, search]);

  const allBuildingActivities = useMemo(
    () => db.activities.filter((a) => !a.archived && a.buildingId === selectedBuildingId),
    [db.activities, selectedBuildingId]
  );

  const openCreateWbs = (parentId = '') => {
    setEditingWbs(null);
    const nextCode = parentId
      ? `${wbsMap.get(parentId)?.code || '1'}.${wbsNodes.filter((n) => n.parentId === parentId).length + 1}`
      : `${wbsNodes.filter((n) => !n.parentId).length + 1}`;
    setWbsForm({ code: nextCode, name: '', parentId, notes: '' });
    setWbsModalOpen(true);
  };

  const handleSaveWbs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuildingId || !wbsForm.name.trim()) {
      notify('يرجى إدخال اسم عنصر الهيكل WBS.', 'warning');
      return;
    }
    if (editingWbs) {
      updateDb((prev) => ({
        ...prev,
        wbsNodes: prev.wbsNodes.map((n) =>
          n.id === editingWbs.id
            ? {
                ...n,
                code: wbsForm.code.trim(),
                name: wbsForm.name.trim(),
                parentId: wbsForm.parentId || null,
                notes: wbsForm.notes.trim(),
              }
            : n
        ),
      }));
      notify('تم تحديث عنصر الهيكل WBS.', 'success');
    } else {
      const node: WbsNode = {
        id: uid('wbs'),
        buildingId: selectedBuildingId,
        parentId: wbsForm.parentId || null,
        code: wbsForm.code.trim() || String(wbsNodes.length + 1),
        name: wbsForm.name.trim(),
        sortOrder: wbsNodes.length,
        notes: wbsForm.notes.trim(),
        createdAt: new Date().toISOString(),
        archived: false,
      };
      updateDb((prev) => ({ ...prev, wbsNodes: [...prev.wbsNodes, node] }));
      notify(`تمت إضافة "${node.name}" إلى الهيكل WBS.`, 'success');
    }
    setWbsModalOpen(false);
  };

  const openCreateActivity = (type: ActivityType = 'task') => {
    setEditingAct(null);
    const b = db.buildings.find((x) => x.id === selectedBuildingId);
    const prefix = b?.code ? `B${b.code}` : 'ACT';
    const count = allBuildingActivities.length + 1;
    const start = todayIso();
    setActForm({
      activityCode: `${prefix}-${String(count * 10).padStart(3, '0')}`,
      name: '',
      description: '',
      wbsId: selectedWbsFilter !== 'all' && selectedWbsFilter !== 'none' ? selectedWbsFilter : '',
      type,
      categoryId: '',
      itemTypeId: '',
      unitId: db.settings.units.find((u) => !u.archived)?.id || '',
      totalQuantity: '',
      executedQuantity: '',
      plannedStart: start,
      plannedFinish: type === 'milestone' ? start : addDaysIso(start, 6),
      actualStart: '',
      actualFinish: '',
      plannedProgress: '0',
      actualProgress: '0',
      progressMethod: 'manual',
      unitRate: '',
      plannedCost: '',
      actualCost: '',
      contractorId: '',
      statusId: db.settings.activityStatuses.find((s) => s.code === 'not_started')?.id || '',
      delayReason: '',
      notes: '',
    });
    setActModalOpen(true);
  };

  const openEditActivity = (a: Activity) => {
    setEditingAct(a);
    setActForm({
      activityCode: a.activityCode,
      name: a.name,
      description: a.description,
      wbsId: a.wbsId || '',
      type: a.type,
      categoryId: a.categoryId || '',
      itemTypeId: a.itemTypeId || '',
      unitId: a.unitId || '',
      totalQuantity: a.totalQuantity !== null ? String(a.totalQuantity) : '',
      executedQuantity: a.executedQuantity !== null ? String(a.executedQuantity) : '',
      plannedStart: a.plannedStart,
      plannedFinish: a.plannedFinish,
      actualStart: a.actualStart || '',
      actualFinish: a.actualFinish || '',
      plannedProgress: String(a.plannedProgress),
      actualProgress: String(a.actualProgress),
      progressMethod: a.progressMethod,
      unitRate: a.unitRate !== null ? String(a.unitRate) : '',
      plannedCost: a.plannedCost !== null ? String(a.plannedCost) : '',
      actualCost: a.actualCost !== null ? String(a.actualCost) : '',
      contractorId: a.contractorId || '',
      statusId: a.statusId || '',
      delayReason: a.delayReason,
      notes: a.notes,
    });
    setActModalOpen(true);
  };

  const handleSaveActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBuildingId || !actForm.name.trim()) {
      notify('يرجى إدخال اسم النشاط.', 'warning');
      return;
    }
    const isMilestone = actForm.type === 'milestone';
    const plannedFinish = isMilestone ? actForm.plannedStart : actForm.plannedFinish;
    if (plannedFinish < actForm.plannedStart) {
      notify('تاريخ النهاية المخطط يجب أن يكون مساوياً أو بعد تاريخ البداية.', 'warning');
      return;
    }

    const totalQuantity = actForm.totalQuantity !== '' ? Number(actForm.totalQuantity) : null;
    const executedQuantity = actForm.executedQuantity !== '' ? Number(actForm.executedQuantity) : null;
    const unitRate = actForm.unitRate !== '' ? Number(actForm.unitRate) : null;
    const plannedCost = actForm.plannedCost !== '' ? Number(actForm.plannedCost) : null;
    const actualCost = actForm.actualCost !== '' ? Number(actForm.actualCost) : null;

    let computedActualProgress = Math.min(100, Math.max(0, Number(actForm.actualProgress) || 0));
    if (actForm.progressMethod === 'quantity' && totalQuantity && totalQuantity > 0) {
      computedActualProgress = Math.min(
        100,
        Math.max(0, Math.round(((executedQuantity || 0) / totalQuantity) * 1000) / 10)
      );
    }

    const now = new Date().toISOString();
    const record: Activity = {
      id: editingAct ? editingAct.id : uid('act'),
      buildingId: selectedBuildingId,
      wbsId: actForm.wbsId || null,
      activityCode: actForm.activityCode.trim() || `ACT-${allBuildingActivities.length + 1}`,
      name: actForm.name.trim(),
      description: actForm.description.trim(),
      type: actForm.type,
      categoryId: actForm.categoryId || null,
      itemTypeId: actForm.itemTypeId || null,
      unitId: actForm.unitId || null,
      totalQuantity,
      executedQuantity,
      plannedStart: actForm.plannedStart,
      plannedFinish,
      actualStart: actForm.actualStart || null,
      actualFinish: actForm.actualFinish || null,
      durationDays: computeDurationDays(actForm.plannedStart, plannedFinish, isMilestone),
      plannedProgress: Math.min(100, Math.max(0, Number(actForm.plannedProgress) || 0)),
      actualProgress: computedActualProgress,
      progressMethod: actForm.progressMethod,
      unitRate,
      plannedCost,
      actualCost,
      contractorId: actForm.contractorId || null,
      statusId: actForm.statusId || null,
      delayReason: actForm.delayReason.trim(),
      notes: actForm.notes.trim(),
      sortOrder: editingAct ? editingAct.sortOrder : allBuildingActivities.length,
      createdAt: editingAct ? editingAct.createdAt : now,
      updatedAt: now,
      archived: false,
    };

    updateDb((prev) => ({
      ...prev,
      activities: editingAct
        ? prev.activities.map((x) => (x.id === record.id ? record : x))
        : [...prev.activities, record],
    }));

    setActModalOpen(false);
    notify(
      editingAct ? 'تم تحديث بيانات النشاط بنجاح.' : `تمت إضافة النشاط "${record.name}" بنجاح.`,
      'success'
    );
  };

  const handleArchiveActivity = (a: Activity) => {
    requestConfirm({
      title: `أرشفة النشاط "${a.name}"`,
      message: 'سيبقى النشاط محفوظاً ضمن السجلات التاريخية والمستخلصات السابقة، ويمكن استعادته من الأرشيف.',
      confirmLabel: 'أرشفة النشاط',
      variant: 'danger',
      onConfirm: () => {
        updateDb((prev) => ({
          ...prev,
          activities: prev.activities.map((x) =>
            x.id === a.id ? { ...x, archived: true, archivedAt: new Date().toISOString() } : x
          ),
        }));
        notify('تم نقل النشاط إلى الأرشيف.', 'info');
      },
    });
  };

  const handleAddDependency = () => {
    if (!depModalAct || !newDep.predecessorId) return;
    if (newDep.predecessorId === depModalAct.id) {
      notify('لا يمكن ربط النشاط بنفسه.', 'warning');
      return;
    }
    const exists = db.dependencies.some(
      (d) => d.predecessorId === newDep.predecessorId && d.successorId === depModalAct.id && d.type === newDep.type
    );
    if (exists) {
      notify('هذا الارتباط من نفس النوع موجود مسبقاً.', 'warning');
      return;
    }
    if (wouldCreateCycle(db.dependencies, newDep.predecessorId, depModalAct.id)) {
      notify('تحذير منطقي: هذا الارتباط يُنشئ حلقة دائرية (Circular Dependency) في الجدول الزمني.', 'error');
      return;
    }
    const dep: ActivityDependency = {
      id: uid('dep'),
      predecessorId: newDep.predecessorId,
      successorId: depModalAct.id,
      type: newDep.type,
      lagDays: parseFloat(newDep.lagDays) || 0,
    };
    updateDb((prev) => ({ ...prev, dependencies: [...prev.dependencies, dep] }));
    setNewDep({ predecessorId: '', type: 'FS', lagDays: '0' });
    notify('تمت إضافة العلاقة المنطقية بنجاح.', 'success');
  };

  const handleAutoSchedule = () => {
    const updated = autoScheduleBuildingActivities(db.activities, db.dependencies);
    updateDb((prev) => ({
      ...prev,
      activities: updated,
    }));
    notify('تم تشغيل محرك الجدولة التلقائية وتحديث التواريخ بنجاح.', 'success');
  };

  if (activeBuildings.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="الأنشطة وهيكل تجزئة العمل (WBS)" />
        <EmptyState
          icon={<Building2 className="w-6 h-6" />}
          title="أضف مبنى أولاً"
          description="يرتبط كل هيكل WBS ونشاط بمبنى محدد. أضف مبنى للبدء بتنظيم مراحل التنفيذ بحرية كاملة."
          action={
            <PrimaryButton onClick={() => navigate('buildings', { tab: 'new' })}>
              <Plus className="w-4 h-4" />
              إضافة أول مبنى
            </PrimaryButton>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="الأنشطة وهيكل تجزئة العمل (WBS)"
        description="أنشئ هيكل WBS متعدد المستويات بحرية كاملة بدون قوالب مفروضة، وإدارة العلاقات المنطقية (FS, SS, FF, SF) مع الفترات الزمنية (Lag/Lead)."
        actions={
          <>
            <SecondaryButton onClick={handleAutoSchedule} title="إعادة جدولة وترتيب تواريخ الأنشطة تلقائياً حسب العلاقات">
              <SlidersHorizontal className="w-4 h-4 text-[#1557b0]" />
              جدولة تلقائية (Auto-Schedule)
            </SecondaryButton>
            <SecondaryButton onClick={() => exportActivitiesExcel(db, filteredActivities)}>
              <Download className="w-4 h-4" />
              تصدير Excel
            </SecondaryButton>
            <SecondaryButton onClick={() => openCreateActivity('milestone')}>
              <Diamond className="w-4 h-4 text-[#1557b0]" />
              إضافة معلم (Milestone)
            </SecondaryButton>
            <PrimaryButton onClick={() => openCreateActivity('task')}>
              <Plus className="w-4 h-4" />
              إضافة نشاط
            </PrimaryButton>
          </>
        }
      />

      {/* Building selector & search */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-md p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">المبنى:</span>
            <select
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white font-semibold"
              value={selectedBuildingId}
              onChange={(e) => {
                setSelectedBuildingId(e.target.value);
                setSelectedWbsFilter('all');
              }}
            >
              {activeBuildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code ? `${b.code} - ` : ''}
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
            <input
              className="pr-8 pl-3 py-1.5 text-sm border border-slate-300 rounded-md w-60"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في الأنشطة..."
            />
          </div>
        </div>
        <SecondaryButton onClick={() => openCreateWbs('')}>
          <FolderPlus className="w-4 h-4 text-[#1557b0]" />
          إضافة عنصر WBS
        </SecondaryButton>
      </div>

      {/* Split Layout: WBS Tree + Activities Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* WBS Hierarchy Panel */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">هيكل تجزئة العمل (WBS)</span>
            <button
              type="button"
              onClick={() => openCreateWbs('')}
              className="text-xs font-semibold text-[#1557b0] hover:underline cursor-pointer"
            >
              + مستوى
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelectedWbsFilter('all')}
              className={`w-full text-right px-3.5 py-2.5 text-xs flex items-center justify-between cursor-pointer ${
                selectedWbsFilter === 'all' ? 'bg-blue-50 text-[#1557b0] font-bold' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>جميع الأنشطة</span>
              <span className="font-mono tabular-nums">{allBuildingActivities.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedWbsFilter('none')}
              className={`w-full text-right px-3.5 py-2 text-xs flex items-center justify-between cursor-pointer ${
                selectedWbsFilter === 'none' ? 'bg-blue-50 text-[#1557b0] font-bold' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>بدون تصنيف WBS</span>
              <span className="font-mono tabular-nums">
                {allBuildingActivities.filter((a) => !a.wbsId).length}
              </span>
            </button>

            {orderedWbs.map(({ node, depth }) => (
              <div
                key={node.id}
                className={`flex items-center justify-between gap-1 py-2 px-3 text-xs hover:bg-slate-50 ${
                  selectedWbsFilter === node.id ? 'bg-blue-50 text-[#1557b0] font-bold' : 'text-slate-800'
                }`}
                style={{ paddingRight: `${12 + depth * 16}px` }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedWbsFilter(node.id)}
                  className="flex-1 text-right truncate cursor-pointer"
                >
                  <span className="font-mono text-[11px] text-slate-500 ml-1.5">{node.code}</span>
                  <span>{node.name}</span>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openCreateWbs(node.id)}
                    title="إضافة مستوى فرعي"
                    className="p-1 text-slate-400 hover:text-[#1557b0] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWbs(node);
                      setWbsForm({
                        code: node.code,
                        name: node.name,
                        parentId: node.parentId || '',
                        notes: node.notes,
                      });
                      setWbsModalOpen(true);
                    }}
                    title="تعديل"
                    className="p-1 text-slate-400 hover:text-slate-900 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Activities Table */}
        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-md overflow-hidden">
          {filteredActivities.length === 0 ? (
            <div className="p-10">
              <EmptyState
                icon={<ListTree className="w-6 h-6" />}
                title="لا توجد أنشطة مسجلة في هذا النطاق"
                description="أضف الأنشطة الإنشائية أو المراحل الفاصلة (Milestones) واربطها بالمقاولين والتواريخ والعلاقات المنطقية."
                action={
                  <PrimaryButton onClick={() => openCreateActivity('task')}>
                    <Plus className="w-4 h-4" />
                    إضافة نشاط جديد
                  </PrimaryButton>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                  <tr>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">الرمز</th>
                    <th className="text-right py-2.5 px-3 font-semibold">اسم النشاط</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">المقاول</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">الكمية</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">البداية</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">النهاية</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">المدة</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">الفعلي %</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">سعر الوحدة</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">الحالة</th>
                    <th className="text-right py-2.5 px-3 font-semibold whitespace-nowrap">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredActivities.map((a) => {
                    const actualPct = getActivityPhysicalProgress(a);
                    const unitLabel = a.unitId ? unitMap.get(a.unitId) || '' : '';
                    const st = a.statusId ? statusMap.get(a.statusId) : null;
                    const depCount = db.dependencies.filter(
                      (d) => d.successorId === a.id || d.predecessorId === a.id
                    ).length;

                    return (
                      <tr key={a.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {a.activityCode}
                        </td>
                        <td className="py-2.5 px-3 min-w-[200px]">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-950">
                            {a.type === 'milestone' && (
                              <Diamond className="w-3.5 h-3.5 text-[#1557b0] shrink-0" />
                            )}
                            <span>{a.name}</span>
                          </div>
                          {a.wbsId && wbsMap.get(a.wbsId) && (
                            <div className="text-[11px] text-slate-500">
                              {wbsMap.get(a.wbsId)!.code} {wbsMap.get(a.wbsId)!.name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                          {a.contractorId ? contractorMap.get(a.contractorId) || '—' : 'غير مسند'}
                        </td>
                        <td className="py-2.5 px-3 text-xs font-mono tabular-nums whitespace-nowrap">
                          {a.totalQuantity !== null ? (
                            <span>
                              {a.executedQuantity ?? 0} / {a.totalQuantity} {unitLabel}
                            </span>
                          ) : (
                            <span className="text-slate-400">غير محدد</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap" dir="ltr">
                          {a.plannedStart}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap" dir="ltr">
                          {a.plannedFinish}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                          {a.durationDays} ي
                        </td>
                        <td className="py-2.5 px-3 w-28">
                          <div className="space-y-1">
                            <div className="font-mono text-xs font-semibold tabular-nums text-left">
                              {actualPct}%
                            </div>
                            <ProgressBar value={actualPct} planned={a.plannedProgress} height="h-1.5" />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs font-mono tabular-nums whitespace-nowrap">
                          {formatCurrency(a.unitRate, db.company.currency)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <StatusText
                            label={st?.label || (actualPct >= 100 ? 'مكتمل' : '—')}
                            tone={st?.color || 'slate'}
                          />
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDepModalAct(a)}
                              title={`العلاقات المنطقية (${depCount})`}
                              className="p-1.5 text-slate-500 hover:text-[#1557b0] rounded cursor-pointer"
                            >
                              <Link2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditActivity(a)}
                              title="تعديل"
                              className="p-1.5 text-slate-500 hover:text-slate-950 rounded cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchiveActivity(a)}
                              title="أرشفة"
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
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
          )}
        </div>
      </div>

      {/* WBS Modal */}
      <Modal
        open={wbsModalOpen}
        onClose={() => setWbsModalOpen(false)}
        title={editingWbs ? 'تعديل عنصر WBS' : 'إضافة عنصر جديد إلى هيكل WBS'}
        size="md"
        footer={
          <>
            <SecondaryButton onClick={() => setWbsModalOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSaveWbs}>حفظ</PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleSaveWbs} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="الرمز">
              <input
                className={inputClass}
                value={wbsForm.code}
                onChange={(e) => setWbsForm({ ...wbsForm, code: e.target.value })}
                placeholder="1.1"
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="اسم المرحلة / العنصر" required>
                <input
                  className={inputClass}
                  value={wbsForm.name}
                  onChange={(e) => setWbsForm({ ...wbsForm, name: e.target.value })}
                  placeholder="مثال: أعمال الهيكل الخرساني — الدور الأرضي"
                  required
                />
              </FormField>
            </div>
          </div>
          <FormField label="يتبع لمستوى أعلى (اختياري)">
            <select
              className={inputClass}
              value={wbsForm.parentId}
              onChange={(e) => setWbsForm({ ...wbsForm, parentId: e.target.value })}
            >
              <option value="">مستوى رئيسي (جذر)</option>
              {wbsNodes
                .filter((n) => n.id !== editingWbs?.id)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.code} — {n.name}
                  </option>
                ))}
            </select>
          </FormField>
          <FormField label="ملاحظات">
            <textarea
              rows={2}
              className={inputClass}
              value={wbsForm.notes}
              onChange={(e) => setWbsForm({ ...wbsForm, notes: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>

      {/* Activity Modal */}
      <Modal
        open={actModalOpen}
        onClose={() => setActModalOpen(false)}
        title={editingAct ? `تعديل النشاط: ${editingAct.name}` : 'إضافة نشاط / معلم جديد'}
        size="xl"
        footer={
          <>
            <SecondaryButton onClick={() => setActModalOpen(false)}>إلغاء</SecondaryButton>
            <PrimaryButton onClick={handleSaveActivity}>
              {editingAct ? 'حفظ التعديلات' : 'إضافة النشاط'}
            </PrimaryButton>
          </>
        }
      >
        <form onSubmit={handleSaveActivity} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <FormField label="رمز النشاط">
              <input
                className={`${inputClass} font-mono`}
                value={actForm.activityCode}
                onChange={(e) => setActForm({ ...actForm, activityCode: e.target.value })}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="اسم النشاط" required>
                <input
                  className={inputClass}
                  value={actForm.name}
                  onChange={(e) => setActForm({ ...actForm, name: e.target.value })}
                  required
                />
              </FormField>
            </div>
            <FormField label="النوع">
              <select
                className={inputClass}
                value={actForm.type}
                onChange={(e) => setActForm({ ...actForm, type: e.target.value as ActivityType })}
              >
                <option value="task">نشاط تنفيذي</option>
                <option value="milestone">معلم / Milestone</option>
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="عنصر الهيكل WBS">
              <select
                className={inputClass}
                value={actForm.wbsId}
                onChange={(e) => setActForm({ ...actForm, wbsId: e.target.value })}
              >
                <option value="">بدون تصنيف</option>
                {orderedWbs.map(({ node, depth }) => (
                  <option key={node.id} value={node.id}>
                    {'— '.repeat(depth)}
                    {node.code} {node.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="المقاول المسند إليه">
              <select
                className={inputClass}
                value={actForm.contractorId}
                onChange={(e) => setActForm({ ...actForm, contractorId: e.target.value })}
              >
                <option value="">غير مسند حالياً</option>
                {activeContractors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="الحالة">
              <select
                className={inputClass}
                value={actForm.statusId}
                onChange={(e) => setActForm({ ...actForm, statusId: e.target.value })}
              >
                <option value="">—</option>
                {db.settings.activityStatuses
                  .filter((s) => !s.archived)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <FormField label="بداية مخططة" required>
              <input
                type="date"
                className={inputClass}
                value={actForm.plannedStart}
                onChange={(e) => setActForm({ ...actForm, plannedStart: e.target.value })}
                required
              />
            </FormField>
            <FormField label="نهاية مخططة" required>
              <input
                type="date"
                className={inputClass}
                value={actForm.type === 'milestone' ? actForm.plannedStart : actForm.plannedFinish}
                disabled={actForm.type === 'milestone'}
                onChange={(e) => setActForm({ ...actForm, plannedFinish: e.target.value })}
                required
              />
            </FormField>
            <FormField label="بداية فعلية (اختياري)">
              <input
                type="date"
                className={inputClass}
                value={actForm.actualStart}
                onChange={(e) => setActForm({ ...actForm, actualStart: e.target.value })}
              />
            </FormField>
            <FormField label="نهاية فعلية (اختياري)">
              <input
                type="date"
                className={inputClass}
                value={actForm.actualFinish}
                onChange={(e) => setActForm({ ...actForm, actualFinish: e.target.value })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <FormField label="طريقة حساب الإنجاز">
              <select
                className={inputClass}
                value={actForm.progressMethod}
                onChange={(e) =>
                  setActForm({ ...actForm, progressMethod: e.target.value as ProgressMethod })
                }
              >
                <option value="manual">إدخال يدوي للنسبة %</option>
                <option value="quantity">تلقائي (المنفذ ÷ الكلي)</option>
              </select>
            </FormField>
            <FormField label="الوحدة">
              <select
                className={inputClass}
                value={actForm.unitId}
                onChange={(e) => setActForm({ ...actForm, unitId: e.target.value })}
              >
                <option value="">غير محدد</option>
                {db.settings.units
                  .filter((u) => !u.archived)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="الكمية الكلية (اختياري)">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={actForm.totalQuantity}
                onChange={(e) => setActForm({ ...actForm, totalQuantity: e.target.value })}
              />
            </FormField>
            <FormField label="الكمية المنفذة (اختياري)">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={actForm.executedQuantity}
                onChange={(e) => setActForm({ ...actForm, executedQuantity: e.target.value })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <FormField label="المخطط %">
              <input
                type="number"
                min="0"
                max="100"
                className={inputClass}
                value={actForm.plannedProgress}
                onChange={(e) => setActForm({ ...actForm, plannedProgress: e.target.value })}
              />
            </FormField>
            <FormField
              label="الإنجاز الفعلي %"
              hint="منفصل تماماً عن نسبة مستخلص المقاول"
            >
              <input
                type="number"
                min="0"
                max="100"
                className={inputClass}
                disabled={actForm.progressMethod === 'quantity'}
                value={
                  actForm.progressMethod === 'quantity' &&
                  Number(actForm.totalQuantity) > 0
                    ? Math.min(
                        100,
                        Math.round(
                          ((Number(actForm.executedQuantity) || 0) / Number(actForm.totalQuantity)) * 1000
                        ) / 10
                      )
                    : actForm.actualProgress
                }
                onChange={(e) => setActForm({ ...actForm, actualProgress: e.target.value })}
              />
            </FormField>
            <FormField label="سعر الوحدة (اختياري)">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={actForm.unitRate}
                onChange={(e) => setActForm({ ...actForm, unitRate: e.target.value })}
                placeholder="غير محدد"
              />
            </FormField>
            <FormField label="التكلفة الفعلية (اختياري)">
              <input
                type="number"
                step="any"
                className={inputClass}
                value={actForm.actualCost}
                onChange={(e) => setActForm({ ...actForm, actualCost: e.target.value })}
                placeholder="غير محدد"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <FormField label="التصنيف">
              <select
                className={inputClass}
                value={actForm.categoryId}
                onChange={(e) => setActForm({ ...actForm, categoryId: e.target.value })}
              >
                <option value="">غير محدد</option>
                {db.settings.activityCategories
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
              </select>
            </FormField>
            <FormField label="سبب التأخير (إن وجد)">
              <input
                className={inputClass}
                value={actForm.delayReason}
                onChange={(e) => setActForm({ ...actForm, delayReason: e.target.value })}
              />
            </FormField>
          </div>

          <FormField label="الوصف والملاحظات">
            <textarea
              rows={2}
              className={inputClass}
              value={actForm.description}
              onChange={(e) => setActForm({ ...actForm, description: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>

      {/* Primavera P6 Style Relationships & Dependencies Modal */}
      <Modal
        open={Boolean(depModalAct)}
        onClose={() => setDepModalAct(null)}
        title={`إدارة العلاقات والترابط (Primavera P6 Style) — ${depModalAct?.name || ''}`}
        size="xl"
        footer={<SecondaryButton onClick={() => setDepModalAct(null)}>إغلاق</SecondaryButton>}
      >
        {depModalAct && (
          <div className="space-y-6">
            {/* Add Relationship Form */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
              <div className="text-xs font-bold text-slate-900">إضافة ارتباط جديد</div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <FormField label="النشاط السابق (Predecessor)">
                    <select
                      className={inputClass}
                      value={newDep.predecessorId}
                      onChange={(e) => setNewDep({ ...newDep, predecessorId: e.target.value })}
                    >
                      <option value="">اختر نشاطاً سابقاً...</option>
                      {allBuildingActivities
                        .filter((x) => x.id !== depModalAct.id)
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.activityCode} — {x.name}
                          </option>
                        ))}
                    </select>
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="نوع العلاقة">
                    <select
                      className={inputClass}
                      value={newDep.type}
                      onChange={(e) => setNewDep({ ...newDep, type: e.target.value as DependencyType })}
                    >
                      <option value="FS">FS — Finish to Start</option>
                      <option value="SS">SS — Start to Start</option>
                      <option value="FF">FF — Finish to Finish</option>
                      <option value="SF">SF — Start to Finish</option>
                    </select>
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <FormField label="فترة التأخير (Lag/Lead)" hint="تقبل كسور (مثال: 1.5 أو -2)">
                    <input
                      type="number"
                      step="any"
                      className={`${inputClass} font-mono`}
                      value={newDep.lagDays}
                      onChange={(e) => setNewDep({ ...newDep, lagDays: e.target.value })}
                      placeholder="0"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <PrimaryButton onClick={handleAddDependency} className="w-full">
                    <Plus className="w-4 h-4" />
                    ربط
                  </PrimaryButton>
                </div>
              </div>
            </div>

            {/* Predecessors Table (P6 Format) */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">
                الأنشطة السابقة (Predecessors) والعلاقات المؤثرة
              </div>
              {db.dependencies.filter((d) => d.successorId === depModalAct.id).length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center border border-dashed border-slate-200 rounded">
                  لا توجد أنشطة سابقة مرتبطة بهذا النشاط حالياً.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2.5 text-right font-semibold">النشاط السابق (Predecessor)</th>
                        <th className="p-2.5 text-center font-semibold w-28">النوع (Type)</th>
                        <th className="p-2.5 text-center font-semibold">النشاط اللاحق (Successor)</th>
                        <th className="p-2.5 text-center font-semibold w-28">الفترة (Lag)</th>
                        <th className="p-2.5 text-center font-semibold w-16">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {db.dependencies
                        .filter((d) => d.successorId === depModalAct.id)
                        .map((d) => {
                          const pred = db.activities.find((a) => a.id === d.predecessorId);
                          return (
                            <tr key={d.id} className="hover:bg-slate-50">
                              <td className="p-2.5 font-semibold text-slate-900">
                                {pred ? `${pred.activityCode} — ${pred.name}` : '—'}
                              </td>
                              <td className="p-2.5 text-center font-mono font-bold text-[#1557b0]">
                                {d.type}
                              </td>
                              <td className="p-2.5 text-center text-slate-700">{depModalAct.name}</td>
                              <td className="p-2.5 text-center font-mono tabular-nums">
                                {d.lagDays > 0 ? `+${d.lagDays} يوم` : `${d.lagDays} يوم`}
                              </td>
                              <td className="p-2.5 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDb((prev) => ({
                                      ...prev,
                                      dependencies: prev.dependencies.filter((x) => x.id !== d.id),
                                    }))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                  title="حذف العلاقة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Successors Table */}
            <div className="space-y-2 pt-2">
              <div className="text-xs font-bold text-slate-800">
                الأنشطة اللاحقة (Successors) المعتمدة على هذا النشاط
              </div>
              {db.dependencies.filter((d) => d.predecessorId === depModalAct.id).length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center border border-dashed border-slate-200 rounded">
                  لا توجد أنشطة لاحقة معتمدة على هذا النشاط حالياً.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 text-slate-700">
                      <tr>
                        <th className="p-2.5 text-right font-semibold">النشاط السابق (Predecessor)</th>
                        <th className="p-2.5 text-center font-semibold w-28">النوع (Type)</th>
                        <th className="p-2.5 text-center font-semibold">النشاط اللاحق (Successor)</th>
                        <th className="p-2.5 text-center font-semibold w-28">الفترة (Lag)</th>
                        <th className="p-2.5 text-center font-semibold w-16">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {db.dependencies
                        .filter((d) => d.predecessorId === depModalAct.id)
                        .map((d) => {
                          const succ = db.activities.find((a) => a.id === d.successorId);
                          return (
                            <tr key={d.id} className="hover:bg-slate-50">
                              <td className="p-2.5 font-semibold text-slate-900">{depModalAct.name}</td>
                              <td className="p-2.5 text-center font-mono font-bold text-[#1557b0]">
                                {d.type}
                              </td>
                              <td className="p-2.5 text-center text-slate-700">
                                {succ ? `${succ.activityCode} — ${succ.name}` : '—'}
                              </td>
                              <td className="p-2.5 text-center font-mono tabular-nums">
                                {d.lagDays > 0 ? `+${d.lagDays} يوم` : `${d.lagDays} يوم`}
                              </td>
                              <td className="p-2.5 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDb((prev) => ({
                                      ...prev,
                                      dependencies: prev.dependencies.filter((x) => x.id !== d.id),
                                    }))
                                  }
                                  className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                                  title="حذف العلاقة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
