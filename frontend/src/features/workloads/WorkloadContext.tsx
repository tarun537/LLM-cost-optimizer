import * as React from 'react';
import {
  WorkloadContext,
  type WorkloadContextValue,
} from '@/features/workloads/workloadContextValue';
import {
  clearStoredWorkloads,
  loadStoredWorkloads,
  saveStoredWorkloads,
} from '@/services/workloadStorage';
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
    clearStoredWorkloads();
  }, []);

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
    ],
  );

  return <WorkloadContext.Provider value={value}>{children}</WorkloadContext.Provider>;
}
