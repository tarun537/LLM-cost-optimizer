import * as React from 'react';
import { inputBaseClasses } from '@/components/FormField';
import { cn } from '@/utils/cn';
import { PROVIDER_OPTIONS } from '@/utils/workloadOptions';

export interface ProviderSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const ProviderSelect = React.forwardRef<HTMLSelectElement, ProviderSelectProps>(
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
        {PROVIDER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  },
);

ProviderSelect.displayName = 'ProviderSelect';
