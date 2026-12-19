import React, { useMemo, useState } from 'react';
import { BadgeDollarSign, Download, Edit3, Check, X } from 'lucide-react';
import { useMimar } from '../../context/MimarContext';
import { computeActivityCost, formatCurrency } from '../../engine/calculations';
import { exportActivitiesExcel } from '../../engine/excelExport';
import {
  EmptyState,
  PageHeader,
  SecondaryButton,
  StatCell,
} from '../ui/Shared';

export function CostManagementModule() {
  const { db, updateDb, notify } = useMimar();
  const [buildingFilter, setBuildingFilter] = useState<'all' | string>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rateInput, setRateInput] = useState('');
  const [actualCostInput, setActualCostInput] = useState('');

  if (!db) return null;

  const activeBuildings = db.buildings.filter((b) => !b.archived);
  const buildingMap = new Map(db.buildings.map((b) => [b.id, `${b.code ? b.code + ' - ' : ''}${b.name}`]));
  const unitMap = new Map(db.settings.units.map((u) => [u.id, u.label]));

  const rows = useMemo(() => {
    return db.activities
      .filter((a) => !a.archived && (buildingFilter === 'all' || a.buildingId === buildingFilter))
      .map((a) => ({
        activity: a,
        cost: computeActivityCost(a),
      }));
  }, [db.activities, buildingFilter]);

  const totals = useMemo(() => {
    let pricedCount = 0;
    let missingCount = 0;
    let totalCalculated = 0;
    let totalActual = 0;
    for (const r of rows) {
      if (r.cost.hasUnitRate) pricedCount++;
      else missingCount++;
      if (r.cost.calculatedCost !== null) totalCalculated += r.cost.calculatedCost;
      if (r.cost.actualCost !== null) totalActual += r.cost.actualCost;
    }
    return {
      pricedCount,
      missingCount,
      totalCalculated: Math.round(totalCalculated * 100) / 100,
      totalActual: Math.round(totalActual * 100) / 100,
    };
  }, [rows]);

  const saveInlineCost = (actId: string) => {
    const unitRate = rateInput === '' ? null : Number(rateInput);
    const actualCost = actualCostInput === '' ? null : Number(actualCostInput);
    updateDb((prev) => ({
      ...prev,
      activities: prev.activities.map((a) =>
        a.id === actId
          ? {
              ...a,
              unitRate: unitRate !== null && !Number.isNaN(unitRate) ? unitRate : null,
              actualCost: actualCost !== null && !Number.isNaN(actualCost) ? actualCost : null,
              updatedAt: new Date().toISOString(),
            }
          : a
      ),
    }));
    setEditingId(null);
    notify('تم تحديث بيانات التكلفة بنجاح.', 'success');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="إدارة التكاليف والأسعار"
        description="تتبع اختياري ومرن لتكاليف الأنشطة بدون أي تعقيدات محاسبية. البنود غير المسعّرة تظهر بوضوح كـ «غير محدد» ولا تعيق عمل النظام."
        actions={
          <SecondaryButton
            onClick={() =>
              exportActivitiesExcel(
                db,
                rows.map((r) => r.activity),
                'MIMAR_Costs.xlsx'
              )
            }
          >
            <Download className="w-4 h-4" />
            تصدير Excel
          </SecondaryButton>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCell
          label="إجمالي التكلفة الفعلية/المحتسبة"
          value={formatCurrency(totals.totalActual, db.company.currency)}
          tone="blue"
        />
        <StatCell
          label="ناتج (المنفذ × سعر الوحدة)"
          value={formatCurrency(totals.totalCalculated, db.company.currency)}
          tone="green"
        />
        <StatCell label="بنود لها سعر وحدة" value={totals.pricedCount} tone="slate" />
        <StatCell
          label="بنود غير مسعّرة (غير محدد)"
          value={totals.missingCount}
          tone={totals.missingCount > 0 ? 'amber' : 'green'}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-md p-3.5 flex items-center gap-3">
        <span className="text-xs font-semibold text-slate-600">تصفية حسب المبنى:</span>
        <select
          className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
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
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<BadgeDollarSign className="w-6 h-6" />}
          title="لا توجد أنشطة لعرض تكاليفها"
          description="عند إضافة الأنشطة في المباني يمكنك إدخال أو تعديل أسعار الوحدات هنا في أي وقت."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-700 text-xs border-b border-slate-200">
                <tr>
                  <th className="text-right py-2.5 px-3 font-semibold">المبنى</th>
                  <th className="text-right py-2.5 px-3 font-semibold">النشاط</th>
                  <th className="text-center py-2.5 px-3 font-semibold">الكمية المنفذة</th>
                  <th className="text-center py-2.5 px-3 font-semibold">سعر الوحدة</th>
                  <th className="text-center py-2.5 px-3 font-semibold">المحسوب (كمية × سعر)</th>
                  <th className="text-center py-2.5 px-3 font-semibold">التكلفة الفعلية</th>
                  <th className="text-center py-2.5 px-3 font-semibold w-24">تعديل سريع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ activity: a, cost }) => {
                  const isEditing = editingId === a.id;
                  const u = a.unitId ? unitMap.get(a.unitId) || '' : '';
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 text-xs text-slate-600">{buildingMap.get(a.buildingId) || '—'}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-950">{a.name}</td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums">
                        {a.executedQuantity !== null ? `${a.executedQuantity} ${u}` : 'غير محدد'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            className="w-24 px-2 py-1 border border-[#1557b0] rounded text-center text-xs"
                            value={rateInput}
                            onChange={(e) => setRateInput(e.target.value)}
                            placeholder="غير محدد"
                          />
                        ) : (
                          <span className={a.unitRate === null ? 'text-slate-400' : ''}>
                            {formatCurrency(a.unitRate, db.company.currency)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs tabular-nums">
                        {formatCurrency(cost.calculatedCost, db.company.currency)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-xs font-semibold tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            className="w-24 px-2 py-1 border border-[#1557b0] rounded text-center text-xs"
                            value={actualCostInput}
                            onChange={(e) => setActualCostInput(e.target.value)}
                            placeholder="غير محدد"
                          />
                        ) : (
                          formatCurrency(cost.actualCost, db.company.currency)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveInlineCost(a.id)}
                              className="p-1 text-[#15803d] hover:bg-green-50 rounded cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(a.id);
                              setRateInput(a.unitRate !== null ? String(a.unitRate) : '');
                              setActualCostInput(a.actualCost !== null ? String(a.actualCost) : '');
                            }}
                            className="p-1.5 text-slate-500 hover:text-[#1557b0] rounded cursor-pointer"
                            title="تعديل السعر"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
