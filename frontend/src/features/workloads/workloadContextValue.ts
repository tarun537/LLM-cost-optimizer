import * as React from 'react';
import type { CostAnalysisSummary } from '@/types/costEngine';
import type { Workload, WorkloadDraft } from '@/types/workload';

export interface WorkloadContextValue {
  workloads: Workload[];
  isHydrated: boolean;
  storageRecovered: boolean;
  dismissStorageWarning: () => void;
  addWorkload: (draft: WorkloadDraft) => Workload;
  updateWorkload: (id: string, draft: WorkloadDraft) => void;
  duplicateWorkload: (id: string) => Workload | null;
  removeWorkload: (id: string) => void;
  clearAllWorkloads: () => void;
  getWorkloadById: (id: string) => Workload | undefined;
  hasUnsavedEdits: boolean;
  setFormDirtyState: (formKey: string, isDirty: boolean) => void;
  analysisResult: CostAnalysisSummary | null;
  analysisError: string | null;
  isAnalyzing: boolean;
  runCostAnalysis: () => Promise<CostAnalysisSummary | null>;
  clearAnalysisResult: () => void;
}

export const WorkloadContext = React.createContext<WorkloadContextValue | undefined>(undefined);
