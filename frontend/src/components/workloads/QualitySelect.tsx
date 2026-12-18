import * as React from 'react';
import { inputBaseClasses } from '@/components/FormField';
import { cn } from '@/utils/cn';
import { QUALITY_OPTIONS } from '@/utils/workloadOptions';

export interface QualitySelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const QualitySelect = React.forwardRef<HTMLSelectElement, QualitySelectProps>(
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
        {QUALITY_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label} — {option.description}
          </option>
        ))}
      </select>
    );
  },
);

QualitySelect.displayName = 'QualitySelect';
