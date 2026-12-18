import * as React from 'react';
import { inputBaseClasses } from '@/components/FormField';
import { cn } from '@/utils/cn';
import { TASK_TYPE_OPTIONS } from '@/utils/workloadOptions';

export interface TaskTypeSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const TaskTypeSelect = React.forwardRef<HTMLSelectElement, TaskTypeSelectProps>(
  ({ className, hasError, ...props }, ref) => {
    return (
      <select
        ref={ref}
        aria-invalid={hasError ? 'true' : undefined}
        className={cn(
          inputBaseClasses,
          hasError && 'border-destructive focus-visible:ring-destructive',
          className,
        )}
        {...props}
      >
        {TASK_TYPE_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  },
);

TaskTypeSelect.displayName = 'TaskTypeSelect';
