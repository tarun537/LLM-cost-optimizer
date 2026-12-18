import * as React from 'react';
import {
  WorkloadContext,
  type WorkloadContextValue,
} from '@/features/workloads/workloadContextValue';

export function useWorkloads(): WorkloadContextValue {
  const context = React.useContext(WorkloadContext);
  if (!context) {
    throw new Error('useWorkloads must be used within a WorkloadProvider');
  }
  return context;
}
