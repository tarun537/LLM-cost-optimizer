import * as React from 'react';
import {
  WorkloadContext,
  type WorkloadContextValue,
} from '@/features/workloads/workloadContextValue';
import { analyzeWorkloadsCost, formatCostEngineError } from '@/services/costEngineService';
import {
  clearStoredWorkloads,
  loadStoredWorkloads,
  saveStoredWorkloads,
} from '@/services/workloadStorage';
import type { CostAnalysisSummary } from '@/types/costEngine';
import type { Workload, WorkloadDraft } from '@/types/workload';
import { createClientId } from '@/utils/workloadOptions';

export function WorkloadProvider({ children }: { children: React.ReactNode }) {
  const [workloads, setWorkloads] = React.useState<Workload[]>(() => {
    return loadStoredWorkloads().workloads;
  });
  const [storageRecovered, setStorageRecovered] = React.useState<boolean>(() => {
    return loadStoredWorkloads().recoveredFromCorruption;
  });
  const [isHydrated] = React.useState<boolean>(true);
  const [dirtyForms, setDirtyForms] = React.useState<Record<string, boolean>>({});
  const [analysisResult, setAnalysisResult] = React.useState<CostAnalysisSummary | null>(null);
  const [analysisError, setAnalysisError] = React.useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = React.useState<boolean>(false);
  const isAnalyzingRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    saveStoredWorkloads(workloads);
  }, [workloads]);

  const hasUnsavedEdits = React.useMemo(
    () => Object.values(dirtyForms).some(Boolean),
    [dirtyForms],
  );

  React.useEffect(() => {
    if (!hasUnsavedEdits || typeof window === 'undefined') {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedEdits]);

  const setFormDirtyState = React.useCallback((formKey: string, isDirty: boolean) => {
    setDirtyForms((prev) => {
      if (Boolean(prev[formKey]) === isDirty) {
        return prev;
      }
      if (!isDirty) {
        const next = { ...prev };
        delete next[formKey];
        return next;
      }
      return { ...prev, [formKey]: true };
    });
  }, []);

  const dismissStorageWarning = React.useCallback(() => {
    setStorageRecovered(false);
  }, []);

  const addWorkload = React.useCallback((draft: WorkloadDraft): Workload => {
    const newWorkload: Workload = {
      ...draft,
      id: createClientId(),
    };
    setWorkloads((prev) => [...prev, newWorkload]);
    return newWorkload;
  }, []);

  const updateWorkload = React.useCallback((id: string, draft: WorkloadDraft): void => {
    setWorkloads((prev) => prev.map((item) => (item.id === id ? { ...draft, id: item.id } : item)));
  }, []);

  const duplicateWorkload = React.useCallback((id: string): Workload | null => {
    let created: Workload | null = null;
    setWorkloads((prev) => {
      const index = prev.findIndex((item) => item.id === id);
      if (index === -1) {
        return prev;
      }
      const source = prev[index];
      const copy: Workload = {
        ...source,
        id: createClientId(),
        name: `${source.name} (Copy)`,
      };
      created = copy;
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
    return created;
  }, []);

  const removeWorkload = React.useCallback(
    (id: string): void => {
      setWorkloads((prev) => prev.filter((item) => item.id !== id));
      setFormDirtyState(`edit-${id}`, false);
    },
    [setFormDirtyState],
  );

  const clearAllWorkloads = React.useCallback((): void => {
    setWorkloads([]);
    setDirtyForms({});
    setAnalysisResult(null);
    setAnalysisError(null);
    clearStoredWorkloads();
  }, []);

  const clearAnalysisResult = React.useCallback((): void => {
    setAnalysisResult(null);
    setAnalysisError(null);
  }, []);

  const runCostAnalysis = React.useCallback(async (): Promise<CostAnalysisSummary | null> => {
    if (workloads.length === 0 || isAnalyzingRef.current) {
      return null;
    }

    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const summary = await analyzeWorkloadsCost(workloads);
      setAnalysisResult(summary);
      return summary;
    } catch (error) {
      setAnalysisError(formatCostEngineError(error));
      return null;
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  }, [workloads]);

  const getWorkloadById = React.useCallback(
    (id: string): Workload | undefined => workloads.find((item) => item.id === id),
    [workloads],
  );

  const value = React.useMemo<WorkloadContextValue>(
    () => ({
      workloads,
      isHydrated,
      storageRecovered,
      dismissStorageWarning,
      addWorkload,
      updateWorkload,
      duplicateWorkload,
      removeWorkload,
      clearAllWorkloads,
      getWorkloadById,
      hasUnsavedEdits,
      setFormDirtyState,
      analysisResult,
      analysisError,
      isAnalyzing,
      runCostAnalysis,
      clearAnalysisResult,
    }),
    [
      workloads,
      isHydrated,
      storageRecovered,
      dismissStorageWarning,
      addWorkload,
      updateWorkload,
      duplicateWorkload,
      removeWorkload,
      clearAllWorkloads,
      getWorkloadById,
      hasUnsavedEdits,
      setFormDirtyState,
      analysisResult,
      analysisError,
      isAnalyzing,
      runCostAnalysis,
      clearAnalysisResult,
    ],
  );

  return <WorkloadContext.Provider value={value}>{children}</WorkloadContext.Provider>;
}
