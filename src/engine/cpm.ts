import {
  Activity,
  ActivityDependency,
  CpmMetrics,
  ScheduleBaseline,
} from '../types/mimar';

export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDays(startIso: string, endIso: string): number {
  const msPerDay = 86400000;
  const start = parseIsoDate(startIso).getTime();
  const end = parseIsoDate(endIso).getTime();
  return Math.round((end - start) / msPerDay);
}

export function addDaysIso(startIso: string, days: number): string {
  const d = parseIsoDate(startIso);
  d.setDate(d.getDate() + Math.round(days));
  return formatIsoDate(d);
}

/**
 * Inclusive calendar duration in days (milestone = 0 days).
 */
export function computeDurationDays(startIso: string, finishIso: string, isMilestone = false): number {
  if (isMilestone) return 0;
  return Math.max(1, diffDays(startIso, finishIso) + 1);
}

/**
 * Checks whether adding a dependency (predecessor -> successor) creates a cycle.
 */
export function wouldCreateCycle(
  dependencies: ActivityDependency[],
  predecessorId: string,
  successorId: string
): boolean {
  if (predecessorId === successorId) return true;
  const adj = new Map<string, string[]>();
  for (const dep of dependencies) {
    if (!adj.has(dep.predecessorId)) adj.set(dep.predecessorId, []);
    adj.get(dep.predecessorId)!.push(dep.successorId);
  }
  const stack = [successorId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (curr === predecessorId) return true;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const nexts = adj.get(curr) || [];
    for (const n of nexts) {
      if (!visited.has(n)) stack.push(n);
    }
  }
  return false;
}

/**
 * Runs forward and backward CPM pass across the provided activities & dependencies.
 * Supports FS, SS, FF, and SF relationships with lag days.
 */
export function calculateCpm(
  activities: Activity[],
  dependencies: ActivityDependency[],
  activeBaseline?: ScheduleBaseline | null,
  referenceDateIso = formatIsoDate(new Date())
): Map<string, CpmMetrics> {
  const result = new Map<string, CpmMetrics>();
  const activeList = activities.filter((a) => !a.archived);
  if (activeList.length === 0) return result;

  const actMap = new Map<string, Activity>();
  for (const a of activeList) actMap.set(a.id, a);

  const relevantDeps = dependencies.filter(
    (d) => actMap.has(d.predecessorId) && actMap.has(d.successorId)
  );

  // Baseline map for schedule variance
  const baselineMap = new Map<string, { plannedFinish: string; plannedStart: string }>();
  if (activeBaseline) {
    for (const snap of activeBaseline.snapshots) {
      baselineMap.set(snap.activityId, {
        plannedStart: snap.plannedStart,
        plannedFinish: snap.plannedFinish,
      });
    }
  }

  // Earliest project anchor date (day 0)
  const projectStartMs = Math.min(...activeList.map((a) => parseIsoDate(a.plannedStart).getTime()));
  const projectStartIso = formatIsoDate(new Date(projectStartMs));

  const predsBySucc = new Map<string, ActivityDependency[]>();
  const succsByPred = new Map<string, ActivityDependency[]>();
  const inDegree = new Map<string, number>();

  for (const a of activeList) {
    predsBySucc.set(a.id, []);
    succsByPred.set(a.id, []);
    inDegree.set(a.id, 0);
  }

  for (const dep of relevantDeps) {
    predsBySucc.get(dep.successorId)!.push(dep);
    succsByPred.get(dep.predecessorId)!.push(dep);
    inDegree.set(dep.successorId, (inDegree.get(dep.successorId) || 0) + 1);
  }

  // Kahn's topological sort
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const topo: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topo.push(id);
    for (const dep of succsByPred.get(id) || []) {
      const nextDeg = (inDegree.get(dep.successorId) || 1) - 1;
      inDegree.set(dep.successorId, nextDeg);
      if (nextDeg === 0) queue.push(dep.successorId);
    }
  }

  const hasCycle = topo.length < activeList.length;
  const cyclicIds = new Set<string>(
    hasCycle ? activeList.filter((a) => !topo.includes(a.id)).map((a) => a.id) : []
  );

  // Initialize ES/EF from planned dates
  const ES = new Map<string, number>();
  const EF = new Map<string, number>();
  const dur = new Map<string, number>();

  for (const a of activeList) {
    const d = a.type === 'milestone' ? 0 : Math.max(1, a.durationDays || computeDurationDays(a.plannedStart, a.plannedFinish));
    const s = Math.max(0, diffDays(projectStartIso, a.plannedStart));
    dur.set(a.id, d);
    ES.set(a.id, s);
    EF.set(a.id, s + d);
  }

  // Forward pass respecting FS/SS/FF/SF constraints
  for (const id of topo) {
    const d = dur.get(id)!;
    let earliestStart = ES.get(id)!;
    for (const dep of predsBySucc.get(id) || []) {
      const pES = ES.get(dep.predecessorId)!;
      const pEF = EF.get(dep.predecessorId)!;
      const lag = dep.lagDays || 0;
      let requiredES = earliestStart;
      if (dep.type === 'FS') {
        requiredES = pEF + lag;
      } else if (dep.type === 'SS') {
        requiredES = pES + lag;
      } else if (dep.type === 'FF') {
        requiredES = pEF + lag - d;
      } else if (dep.type === 'SF') {
        requiredES = pES + lag - d;
      }
      if (requiredES > earliestStart) earliestStart = requiredES;
    }
    ES.set(id, earliestStart);
    EF.set(id, earliestStart + d);
  }

  const projectFinish = Math.max(...Array.from(EF.values()), 0);

  // Backward pass
  const LS = new Map<string, number>();
  const LF = new Map<string, number>();
  for (const a of activeList) {
    const d = dur.get(a.id)!;
    LF.set(a.id, projectFinish);
    LS.set(a.id, projectFinish - d);
  }

  for (let i = topo.length - 1; i >= 0; i--) {
    const id = topo[i];
    const d = dur.get(id)!;
    let latestFinish = projectFinish;
    for (const dep of succsByPred.get(id) || []) {
      const sLS = LS.get(dep.successorId)!;
      const sLF = LF.get(dep.successorId)!;
      const lag = dep.lagDays || 0;
      let requiredLF = latestFinish;
      if (dep.type === 'FS') {
        requiredLF = sLS - lag;
      } else if (dep.type === 'SS') {
        requiredLF = sLS - lag + d;
      } else if (dep.type === 'FF') {
        requiredLF = sLF - lag;
      } else if (dep.type === 'SF') {
        requiredLF = sLF - lag + d;
      }
      if (requiredLF < latestFinish) latestFinish = requiredLF;
    }
    LF.set(id, latestFinish);
    LS.set(id, latestFinish - d);
  }

  for (const a of activeList) {
    const es = ES.get(a.id) ?? 0;
    const ef = EF.get(a.id) ?? 0;
    const ls = LS.get(a.id) ?? es;
    const lf = LF.get(a.id) ?? ef;
    const totalFloat = ls - es;
    const isCritical = totalFloat <= 0 && !cyclicIds.has(a.id);

    // Delay detection: plannedFinish < today and physical progress < 100%
    const isDelayed = a.actualProgress < 100 && diffDays(referenceDateIso, a.plannedFinish) < 0;
    const delayDays = isDelayed ? Math.abs(diffDays(referenceDateIso, a.plannedFinish)) : 0;

    // Schedule variance vs active baseline (positive = behind baseline, negative = ahead)
    let scheduleVarianceDays = 0;
    const base = baselineMap.get(a.id);
    if (base) {
      scheduleVarianceDays = diffDays(base.plannedFinish, a.plannedFinish);
    }

    result.set(a.id, {
      activityId: a.id,
      earlyStart: es,
      earlyFinish: ef,
      lateStart: ls,
      lateFinish: lf,
      totalFloat,
      isCritical,
      isDelayed,
      delayDays,
      scheduleVarianceDays,
      hasCircularError: cyclicIds.has(a.id),
    });
  }

  return result;
}
