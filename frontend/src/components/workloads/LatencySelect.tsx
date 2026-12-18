import * as React from 'react';
import { inputBaseClasses } from '@/components/FormField';
import { cn } from '@/utils/cn';
import { LATENCY_OPTIONS } from '@/utils/workloadOptions';

export interface LatencySelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const LatencySelect = React.forwardRef<HTMLSelectElement, LatencySelectProps>(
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
        {LATENCY_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label} — {option.description}
          </option>
        ))}
      </select>
    );
  },
);

LatencySelect.displayName = 'LatencySelect';
