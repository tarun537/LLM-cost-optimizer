import type {
  CostAnalysisSummary,
  OptimizationLeverId,
  WorkloadCostAnalysisResult,
} from '@/types/costEngine';

export interface MonthlyCostComparisonChartData {
  baselineUsd: number;
  optimizedUsd: number;
  savingsUsd: number;
  savingsPercentage: number;
  maxValueUsd: number;
}

export interface WorkloadComparisonChartItem {
  id: string;
  name: string;
  baselineUsd: number;
  optimizedUsd: number;
  savingsUsd: number;
  savingsPercentage: number;
}

export interface OptimizationImpactChartItem {
  lever: OptimizationLeverId;
  label: string;
  savingsUsd: number;
  sharePercentage: number;
}

const LEVER_LABELS: Record<OptimizationLeverId, string> = {
  model_downgrade: 'Model Downgrade',
  model_routing: 'Model Routing',
  prompt_caching: 'Prompt Caching',
  batch_processing: 'Batch Processing',
  committed_capacity: 'Committed Capacity',
};

export function formatUsd(value: number, maxDecimals = 2): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return `$${safeValue.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDecimals,
  })}`;
}

export function buildMonthlyCostComparisonData(
  totals: CostAnalysisSummary['totals'],
): MonthlyCostComparisonChartData | null {
  if (!Number.isFinite(totals.baselineMonthlyCostUsd) || totals.baselineMonthlyCostUsd <= 0) {
    return null;
  }

  const baselineUsd = Math.max(0, totals.baselineMonthlyCostUsd);
  const optimizedUsd = Math.max(0, Math.min(baselineUsd, totals.optimizedMonthlyCostUsd));
  const savingsUsd = Math.max(0, totals.monthlySavingsUsd);

  return {
    baselineUsd,
    optimizedUsd,
    savingsUsd,
    savingsPercentage: totals.savingsPercentage,
    maxValueUsd: Math.max(baselineUsd, optimizedUsd, 1),
  };
}

export function buildWorkloadComparisonData(workloads: WorkloadCostAnalysisResult[]): {
  items: WorkloadComparisonChartItem[];
  maxValueUsd: number;
} {
  const items = workloads
    .filter((w) => Number.isFinite(w.baselineMonthlyCostUsd) && w.baselineMonthlyCostUsd > 0)
    .map((w, index) => ({
      id: w.workloadId ?? `${w.workloadName}-${index}`,
      name: w.workloadName,
      baselineUsd: Math.max(0, w.baselineMonthlyCostUsd),
      optimizedUsd: Math.max(0, w.optimizedMonthlyCostUsd),
      savingsUsd: Math.max(0, w.monthlySavingsUsd),
      savingsPercentage: Math.max(0, w.savingsPercentage),
    }));

  const maxValueUsd = items.reduce(
    (max, item) => Math.max(max, item.baselineUsd, item.optimizedUsd),
    0,
  );

  return { items, maxValueUsd };
}

export function buildOptimizationImpactData(
  workloads: WorkloadCostAnalysisResult[],
): OptimizationImpactChartItem[] {
  const totalsByLever = new Map<OptimizationLeverId, number>();

  for (const workload of workloads) {
    for (const step of workload.optimizationSteps) {
      if (step.status === 'applied' && step.incrementalSavingsUsd > 0) {
        const current = totalsByLever.get(step.lever) ?? 0;
        totalsByLever.set(step.lever, current + step.incrementalSavingsUsd);
      }
    }
  }

  const entries = Array.from(totalsByLever.entries()).filter(([, amount]) => amount > 0);
  const totalAppliedSavings = entries.reduce((sum, [, amount]) => sum + amount, 0);

  if (totalAppliedSavings <= 0) {
    return [];
  }

  return entries
    .map(([lever, savingsUsd]) => ({
      lever,
      label: LEVER_LABELS[lever],
      savingsUsd: Number(savingsUsd.toFixed(4)),
      sharePercentage: Number(((savingsUsd / totalAppliedSavings) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.savingsUsd - a.savingsUsd);
}
