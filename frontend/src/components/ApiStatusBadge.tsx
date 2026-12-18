import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { ApiConnectionStatus, HealthResponse } from '@/types/api';

interface ApiStatusBadgeProps {
  status: ApiConnectionStatus;
  health: HealthResponse | null;
  errorMessage: string | null;
  onRetry: () => void;
}

export function ApiStatusBadge({ status, health, errorMessage, onRetry }: ApiStatusBadgeProps) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Backend Health
          </span>
          {status === 'loading' && (
            <Badge tone="warning">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking API...
            </Badge>
          )}
          {status === 'connected' && (
            <Badge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              API connected
            </Badge>
          )}
          {status === 'unavailable' && (
            <Badge tone="danger">
              <AlertCircle className="h-3.5 w-3.5" />
              API unavailable
            </Badge>
          )}
        </div>

        <p className="text-sm text-muted-foreground">
          {status === 'loading' && 'Connecting to the backend health endpoint...'}
          {status === 'connected' &&
            `${health?.message ?? 'Connected'} • Checked at ${new Date(
              health?.timestamp ?? '',
            ).toLocaleTimeString()}`}
          {status === 'unavailable' &&
            (errorMessage ??
              'Could not reach the backend service. Ensure the API server is running.')}
        </p>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={onRetry}
        disabled={status === 'loading'}
        className="self-start sm:self-auto"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} />
        Recheck
      </Button>
    </div>
  );
}
