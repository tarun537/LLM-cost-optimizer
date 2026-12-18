import * as React from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Link2,
  Loader2,
  Share2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  createShareReportLink,
  formatReportError,
  revokeShareReportLink,
} from '@/services/reportService';
import type { CreatedPublicReportResponse } from '@/types/report';

interface ShareReportSectionProps {
  analysisId?: string;
  ownerToken?: string;
}

export function ShareReportSection({ analysisId, ownerToken }: ShareReportSectionProps) {
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [confirmed, setConfirmed] = React.useState(false);
  const [expiresInDays, setExpiresInDays] = React.useState<number>(30);
  const [isCreating, setIsCreating] = React.useState(false);
  const [isRevoking, setIsRevoking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [activeShare, setActiveShare] = React.useState<CreatedPublicReportResponse | null>(null);
  const [revokedNotice, setRevokedNotice] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const creatingRef = React.useRef(false);

  const canShare = Boolean(analysisId && ownerToken);

  const handleCreateShareLink = async () => {
    if (!analysisId || !ownerToken || !confirmed || creatingRef.current) {
      return;
    }

    creatingRef.current = true;
    setIsCreating(true);
    setError(null);
    setRevokedNotice(false);

    try {
      const created = await createShareReportLink({
        analysisId,
        ownerToken,
        confirmPublicShare: true,
        expiresInDays,
      });
      setActiveShare(created);
      setCopied(false);
    } catch (err) {
      setError(formatReportError(err));
    } finally {
      creatingRef.current = false;
      setIsCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!activeShare || !ownerToken || isRevoking) {
      return;
    }

    setIsRevoking(true);
    setError(null);

    try {
      await revokeShareReportLink({
        reportId: activeShare.reportId,
        ownerToken,
      });
      setActiveShare(null);
      setConfirmed(false);
      setRevokedNotice(true);
    } catch (err) {
      setError(formatReportError(err));
    } finally {
      setIsRevoking(false);
    }
  };

  const handleCopy = async () => {
    if (!activeShare || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(activeShare.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Unable to copy automatically. Please copy the link manually.');
    }
  };

  return (
    <section aria-labelledby="share-report-heading">
      <Card className="border-border bg-card shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Share2 className="h-5 w-5 text-primary" aria-hidden="true" />
              <CardTitle id="share-report-heading">Shareable Public Report</CardTitle>
            </div>
            {!panelOpen && !activeShare && (
              <Button variant="outline" disabled={!canShare} onClick={() => setPanelOpen(true)}>
                <Link2 className="h-4 w-4" aria-hidden="true" />
                Share Report
              </Button>
            )}
          </div>
          <CardDescription>
            Generate an unguessable, read-only public link containing sanitized summary figures only
            (generic workload labels, no company names, notes, or contact details).
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {!canShare && (
            <p className="text-xs text-muted-foreground">
              Public report sharing requires a persisted backend analysis session. Run cost analysis
              while connected to the PostgreSQL-backed API to enable link creation.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {revokedNotice && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950"
            >
              Previous share link revoked. It can no longer be viewed or reactivated. You can
              generate a new link below if needed.
            </div>
          )}

          {canShare && panelOpen && !activeShare && (
            <div className="space-y-4 rounded-xl border bg-background p-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
                <ShieldAlert
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <p>
                  <strong>Public access warning:</strong> Anyone possessing the generated link can
                  view this sanitized optimization report without signing in. Private workload
                  names, notes, and lead details are automatically excluded.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label htmlFor="share-expires-days" className="text-xs font-medium text-foreground">
                  Link expiration:
                </label>
                <select
                  id="share-expires-days"
                  value={expiresInDays}
                  disabled={isCreating}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground"
                >
                  <option value={7}>7 days</option>
                  <option value={30}>30 days (default)</option>
                  <option value={90}>90 days</option>
                </select>
              </div>

              <div className="flex items-start gap-2.5">
                <input
                  id="confirm-public-share"
                  type="checkbox"
                  checked={confirmed}
                  disabled={isCreating}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-input text-primary focus:ring-2 focus:ring-ring"
                />
                <label
                  htmlFor="confirm-public-share"
                  className="text-xs leading-relaxed text-muted-foreground"
                >
                  I confirm that I want to publish a sanitized public report accessible to anyone
                  with the link.
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  disabled={!confirmed || isCreating}
                  onClick={() => void handleCreateShareLink()}
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Generating Link...
                    </>
                  ) : (
                    'Confirm & Generate Share Link'
                  )}
                </Button>
                <Button
                  variant="outline"
                  disabled={isCreating}
                  onClick={() => {
                    setPanelOpen(false);
                    setConfirmed(false);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {activeShare && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone="success">Active Share Link</Badge>
                <span className="text-xs text-muted-foreground">
                  Expires: {new Date(activeShare.expiresAt).toLocaleDateString()}
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  readOnly
                  aria-label="Shareable public report URL"
                  value={activeShare.shareUrl}
                  className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground"
                />
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy URL
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isRevoking}
                    onClick={() => void handleRevoke()}
                    className="text-rose-700 hover:bg-rose-50"
                  >
                    {isRevoking ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Revoke Link
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
