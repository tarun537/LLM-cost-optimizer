export interface PublicWorkloadStrategyDto {
  label: string;
  incrementalSavingsUsd: number;
}

export interface PublicWorkloadDto {
  label: string;
  taskType: string;
  currentProvider: string;
  currentModelName: string;
  monthlyRequests: number;
  baselineMonthlyCostUsd: number;
  optimizedMonthlyCostUsd: number;
  monthlySavingsUsd: number;
  savingsPercentage: number;
  appliedStrategies: PublicWorkloadStrategyDto[];
  conditionalEvaluation: {
    requiresEvaluation: boolean;
    potentialAdditionalMonthlySavingsUsd: number;
  };
}

export interface PublicReportDto {
  reportTitle: 'LLM Cost Optimization Report';
  generatedAt: string;
  expiresAt: string;
  estimateDisclaimer: string;
  conditionalDisclaimer: string;
  summary: {
    workloadCount: number;
    baselineMonthlyCostUsd: number;
    optimizedMonthlyCostUsd: number;
    monthlySavingsUsd: number;
    annualSavingsUsd: number;
    savingsPercentage: number;
    potentialAdditionalMonthlySavingsUsd: number;
    potentialAdditionalAnnualSavingsUsd: number;
    potentialCombinedMonthlyCostUsd: number;
    potentialCombinedSavingsPercentage: number;
  };
  workloads: PublicWorkloadDto[];
}

export interface CreatedPublicReportResponse {
  reportId: string;
  shareToken: string;
  shareUrl: string;
  createdAt: string;
  expiresAt: string;
}

export interface ShareLinkSummaryItem {
  reportId: string;
  status: 'active' | 'expired' | 'revoked';
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}
