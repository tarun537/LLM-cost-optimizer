import { z } from 'zod';
import type { CostAnalysisSummary } from '../cost-engine/costEngine.types';
import type { PublicReportDto } from './reports.types';

const publicStrategySchema = z
  .object({
    label: z.string().min(1).max(80),
    incrementalSavingsUsd: z.number().finite().min(0),
  })
  .strict();

const publicWorkloadSchema = z
  .object({
    label: z.string().regex(/^Workload \d+$/),
    taskType: z.string().min(1).max(60),
    currentProvider: z.string().min(1).max(60),
    currentModelName: z.string().min(1).max(120),
    monthlyRequests: z.number().int().min(0),
    baselineMonthlyCostUsd: z.number().finite().min(0),
    optimizedMonthlyCostUsd: z.number().finite().min(0),
    monthlySavingsUsd: z.number().finite().min(0),
    savingsPercentage: z.number().finite().min(0).max(100),
    appliedStrategies: z.array(publicStrategySchema),
    conditionalEvaluation: z
      .object({
        requiresEvaluation: z.boolean(),
        potentialAdditionalMonthlySavingsUsd: z.number().finite().min(0),
      })
      .strict(),
  })
  .strict();

export const publicReportDtoSchema = z
  .object({
    reportTitle: z.literal('LLM Cost Optimization Report'),
    generatedAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
    estimateDisclaimer: z.string().min(1),
    conditionalDisclaimer: z.string().min(1),
    summary: z
      .object({
        workloadCount: z.number().int().min(1),
        baselineMonthlyCostUsd: z.number().finite().min(0),
        optimizedMonthlyCostUsd: z.number().finite().min(0),
        monthlySavingsUsd: z.number().finite().min(0),
        annualSavingsUsd: z.number().finite().min(0),
        savingsPercentage: z.number().finite().min(0).max(100),
        potentialAdditionalMonthlySavingsUsd: z.number().finite().min(0),
        potentialAdditionalAnnualSavingsUsd: z.number().finite().min(0),
        potentialCombinedMonthlyCostUsd: z.number().finite().min(0),
        potentialCombinedSavingsPercentage: z.number().finite().min(0).max(100),
      })
      .strict(),
    workloads: z.array(publicWorkloadSchema).min(1),
  })
  .strict();

/**
 * Explicitly maps an internal CostAnalysisSummary into a strictly allow-listed PublicReportDto.
 * Replaces all user-supplied workload names with generic labels ("Workload 1", "Workload 2", ...)
 * and strips all IDs, notes, prompts, lead/owner fields, and internal metadata.
 */
export function mapAnalysisToPublicReportDto(
  analysis: CostAnalysisSummary,
  generatedAt: Date,
  expiresAt: Date,
): PublicReportDto {
  const dto: PublicReportDto = {
    reportTitle: 'LLM Cost Optimization Report',
    generatedAt: generatedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    estimateDisclaimer:
      'Figures are deterministic estimates based on submitted workload assumptions and published provider pricing, not guaranteed savings.',
    conditionalDisclaimer:
      'Conditional savings reflect cross-provider or lower-tier alternatives that require quality and latency evaluation before adoption and are excluded from primary savings.',
    summary: {
      workloadCount: analysis.totals.workloadCount,
      baselineMonthlyCostUsd: analysis.totals.baselineMonthlyCostUsd,
      optimizedMonthlyCostUsd: analysis.totals.optimizedMonthlyCostUsd,
      monthlySavingsUsd: analysis.totals.monthlySavingsUsd,
      annualSavingsUsd: analysis.totals.annualSavingsUsd,
      savingsPercentage: analysis.totals.savingsPercentage,
      potentialAdditionalMonthlySavingsUsd: analysis.totals.potentialAdditionalMonthlySavingsUsd,
      potentialAdditionalAnnualSavingsUsd: analysis.totals.potentialAdditionalAnnualSavingsUsd,
      potentialCombinedMonthlyCostUsd: analysis.totals.potentialCombinedMonthlyCostUsd,
      potentialCombinedSavingsPercentage: analysis.totals.potentialCombinedSavingsPercentage,
    },
    workloads: analysis.workloads.map((wl, index) => ({
      label: `Workload ${index + 1}`,
      taskType: wl.taskType ?? 'other',
      currentProvider: wl.currentModel.provider,
      currentModelName: wl.currentModel.displayName,
      monthlyRequests: wl.usageSummary.monthlyRequests,
      baselineMonthlyCostUsd: wl.baselineMonthlyCostUsd,
      optimizedMonthlyCostUsd: wl.optimizedMonthlyCostUsd,
      monthlySavingsUsd: wl.monthlySavingsUsd,
      savingsPercentage: wl.savingsPercentage,
      appliedStrategies: wl.optimizationSteps
        .filter((step) => step.status === 'applied' && step.incrementalSavingsUsd > 0)
        .map((step) => ({
          label: step.label,
          incrementalSavingsUsd: step.incrementalSavingsUsd,
        })),
      conditionalEvaluation: {
        requiresEvaluation: wl.conditionalEvaluation.requiresEvaluation,
        potentialAdditionalMonthlySavingsUsd:
          wl.conditionalEvaluation.potentialAdditionalMonthlySavingsUsd,
      },
    })),
  };

  return publicReportDtoSchema.parse(dto);
}
