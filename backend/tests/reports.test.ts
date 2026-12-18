import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { getPrismaClient } from '../src/config/prisma';
import { publicReportRateLimiter } from '../src/modules/reports/reports.routes';
import {
  generateOpaqueToken,
  hashToken,
  isValidPublicTokenFormat,
} from '../src/modules/reports/reports.tokens';

describe('Phase 8: Shareable Public Reports, Token Security, and Social Previews', () => {
  const app = createApp();
  const prisma = getPrismaClient();
  const createdAnalysisIds: string[] = [];

  afterEach(() => {
    publicReportRateLimiter.reset();
  });

  afterAll(async () => {
    if (createdAnalysisIds.length > 0) {
      await prisma.analysis.deleteMany({
        where: {
          id: { in: createdAnalysisIds },
        },
      });
    }
  });

  async function createAnalyzedRecord() {
    const response = await request(app)
      .post('/api/cost-engine/analyze')
      .send({
        workloads: [
          {
            id: 'wl-secret-1',
            name: 'Confidential Acme Support Bot',
            taskType: 'customer_support',
            provider: 'openai',
            modelName: 'gpt-4o',
            monthlyRequests: 120000,
            averageInputTokens: 4500,
            averageOutputTokens: 600,
            cacheableInputPercentage: 60,
            batchEligible: false,
            qualityRequirement: 'critical',
            latencyRequirement: 'under_5s',
            notes: 'Private internal note: contact alice@acme-secret.example or key sk-secret-999',
          },
        ],
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(typeof response.body.data.analysisId).toBe('string');
    expect(typeof response.body.data.ownerToken).toBe('string');

    createdAnalysisIds.push(response.body.data.analysisId);
    return {
      analysisId: response.body.data.analysisId as string,
      ownerToken: response.body.data.ownerToken as string,
      analysis: response.body.data,
    };
  }

  it('generates >=32-byte URL-safe opaque tokens and stores only SHA-256 hashes', async () => {
    const t1 = generateOpaqueToken(32);
    const t2 = generateOpaqueToken(32);
    expect(t1).not.toBe(t2);
    expect(Buffer.from(t1, 'base64url').length).toBeGreaterThanOrEqual(32);
    expect(isValidPublicTokenFormat(t1)).toBe(true);

    const { analysisId, ownerToken } = await createAnalyzedRecord();

    const createRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        analysisId,
        confirmPublicShare: true,
        expiresInDays: 14,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const { reportId, shareToken, shareUrl, expiresAt } = createRes.body.data;
    expect(typeof reportId).toBe('string');
    expect(isValidPublicTokenFormat(shareToken)).toBe(true);
    expect(Buffer.from(shareToken, 'base64url').length).toBeGreaterThanOrEqual(32);
    expect(shareUrl).toContain(`/report/${shareToken}`);
    expect(Number.isNaN(Date.parse(expiresAt))).toBe(false);

    const stored = await prisma.publicReport.findUnique({
      where: { id: reportId },
    });
    expect(stored).not.toBeNull();
    expect(stored?.tokenHash).toBe(hashToken(shareToken));
    expect(stored?.tokenHash).not.toBe(shareToken);
  });

  it('requires explicit confirmation and owner authorization (401/403)', async () => {
    const { analysisId, ownerToken } = await createAnalyzedRecord();

    // Missing owner token -> 401
    const unauthRes = await request(app).post('/api/reports').send({
      analysisId,
      confirmPublicShare: true,
    });
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');

    // Wrong owner token -> 403
    const wrongOwner = generateOpaqueToken(32);
    const forbiddenRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${wrongOwner}`)
      .send({
        analysisId,
        confirmPublicShare: true,
      });
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    // Missing explicit confirmation -> 400
    const noConfirmRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        analysisId,
        confirmPublicShare: false,
      });
    expect(noConfirmRes.status).toBe(400);
  });

  it('supports public reading, revocation, replacement link creation, and rejects reactivation', async () => {
    const { analysisId, ownerToken } = await createAnalyzedRecord();

    const create1 = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ analysisId, confirmPublicShare: true });
    expect(create1.status).toBe(201);
    const token1 = create1.body.data.shareToken as string;
    const reportId1 = create1.body.data.reportId as string;

    // Public read succeeds
    const read1 = await request(app).get(`/api/reports/public/${token1}`);
    expect(read1.status).toBe(200);
    expect(read1.headers['cache-control']).toContain('no-store');
    expect(read1.headers['x-robots-tag']).toContain('noindex');
    expect(read1.body.data.reportTitle).toBe('LLM Cost Optimization Report');

    // Wrong owner cannot revoke
    const wrongRevoke = await request(app)
      .post(`/api/reports/${reportId1}/revoke`)
      .set('Authorization', `Bearer ${generateOpaqueToken(32)}`);
    expect(wrongRevoke.status).toBe(403);

    // Owner revokes link
    const revokeRes = await request(app)
      .post(`/api/reports/${reportId1}/revoke`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.status).toBe('revoked');

    // Revoking again is idempotent and keeps the link revoked
    const doubleRevoke = await request(app)
      .post(`/api/reports/${reportId1}/revoke`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(doubleRevoke.status).toBe(200);
    expect(doubleRevoke.body.data.status).toBe('revoked');

    // Public read now fails cleanly
    const readRevoked = await request(app).get(`/api/reports/public/${token1}`);
    expect(readRevoked.status).toBe(404);
    expect(readRevoked.body.error.code).toBe('REPORT_UNAVAILABLE');

    // Owner can create a replacement link
    const create2 = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ analysisId, confirmPublicShare: true });
    expect(create2.status).toBe(201);
    const token2 = create2.body.data.shareToken as string;
    expect(token2).not.toBe(token1);

    const read2 = await request(app).get(`/api/reports/public/${token2}`);
    expect(read2.status).toBe(200);

    // Owner listing returns safe metadata without raw token or tokenHash
    const listRes = await request(app)
      .get(`/api/reports/manage/${analysisId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.count).toBe(2);
    const serializedList = JSON.stringify(listRes.body);
    expect(serializedList).not.toContain(token1);
    expect(serializedList).not.toContain(token2);
    expect(serializedList).not.toContain('tokenHash');
  });

  it('rejects expired and invalid tokens with generic REPORT_UNAVAILABLE', async () => {
    const { analysisId, ownerToken } = await createAnalyzedRecord();

    const createRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ analysisId, confirmPublicShare: true });
    const { reportId, shareToken: token } = createRes.body.data as {
      reportId: string;
      shareToken: string;
    };

    // Force expiration in the past
    await prisma.publicReport.update({
      where: { id: reportId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const expiredRes = await request(app).get(`/api/reports/public/${token}`);
    expect(expiredRes.status).toBe(404);
    expect(expiredRes.body.error.code).toBe('REPORT_UNAVAILABLE');

    const invalidRes = await request(app).get('/api/reports/public/not-a-valid-token');
    expect(invalidRes.status).toBe(404);
    expect(invalidRes.body.error.code).toBe('REPORT_UNAVAILABLE');

    const unknownValidFormatRes = await request(app).get(
      `/api/reports/public/${generateOpaqueToken(32)}`,
    );
    expect(unknownValidFormatRes.status).toBe(404);
    expect(unknownValidFormatRes.body.error.code).toBe('REPORT_UNAVAILABLE');
    // Identical error message prevents token existence enumeration
    expect(unknownValidFormatRes.body.error.message).toBe(expiredRes.body.error.message);
  });

  it('strictly sanitizes public DTO, crawler HTML, and OG PNG against private lead, workload, and internal data', async () => {
    const { analysisId, ownerToken, analysis } = await createAnalyzedRecord();

    // Attach a private Lead record to this Analysis to prove zero leakage
    const secretEmail = `alice-${randomUUID()}@acme-secret.example`;
    await prisma.lead.create({
      data: {
        id: randomUUID(),
        analysisId,
        name: 'Alice Secretperson',
        email: secretEmail,
        company: 'Acme Secret Holdings LLC',
        jobTitle: 'VP of Confidential AI',
        consentGranted: true,
        consentText: 'I agree to be contacted about my LLM cost optimization analysis.',
        consentTimestamp: new Date(),
        emailStatus: 'sent',
      },
    });

    const createRes = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ analysisId, confirmPublicShare: true });
    expect(createRes.status).toBe(201);
    const { shareToken: token } = createRes.body.data as { shareToken: string };

    // 1. Public JSON DTO
    const jsonRes = await request(app).get(`/api/reports/public/${token}`);
    expect(jsonRes.status).toBe(200);
    const dto = jsonRes.body.data;
    const rawJson = JSON.stringify(dto);

    // Must use generic label, never user-supplied workload name or notes or lead data
    expect(dto.workloads[0].label).toBe('Workload 1');
    const forbiddenStrings = [
      'Confidential Acme Support Bot',
      secretEmail,
      'Alice Secretperson',
      'Acme Secret Holdings LLC',
      'VP of Confidential AI',
      'sk-secret-999',
      'Private internal note',
      analysisId,
      ownerToken,
      'wl-secret-1',
      'ownerTokenHash',
      'tokenHash',
    ];
    for (const secret of forbiddenStrings) {
      expect(rawJson).not.toContain(secret);
    }

    // Must preserve validated vs conditional savings separation matching Phase 5/6
    expect(dto.summary.baselineMonthlyCostUsd).toBe(analysis.totals.baselineMonthlyCostUsd);
    expect(dto.summary.optimizedMonthlyCostUsd).toBe(analysis.totals.optimizedMonthlyCostUsd);
    expect(dto.summary.monthlySavingsUsd).toBe(analysis.totals.monthlySavingsUsd);
    expect(dto.summary.potentialAdditionalMonthlySavingsUsd).toBe(
      analysis.totals.potentialAdditionalMonthlySavingsUsd,
    );
    expect(dto.summary.potentialCombinedMonthlyCostUsd).toBe(
      analysis.totals.potentialCombinedMonthlyCostUsd,
    );

    // 2. Crawler HTML metadata
    const htmlRes = await request(app).get(`/report/${token}`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers['content-type']).toContain('text/html');
    expect(htmlRes.headers['x-robots-tag']).toContain('noindex');
    expect(htmlRes.text).toContain('property="og:title"');
    expect(htmlRes.text).toContain('property="og:description"');
    expect(htmlRes.text).toContain('property="og:image"');
    expect(htmlRes.text).toContain('property="og:url"');
    expect(htmlRes.text).toContain('name="twitter:card" content="summary_large_image"');
    expect(htmlRes.text).toContain('name="robots" content="noindex, nofollow"');
    expect(htmlRes.text).toContain('name="referrer" content="no-referrer"');
    for (const secret of forbiddenStrings) {
      expect(htmlRes.text).not.toContain(secret);
    }

    // 3. Dynamic OG PNG image
    const pngRes = await request(app).get(`/api/reports/public/${token}/og-image.png`);
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers['content-type']).toContain('image/png');
    expect(pngRes.headers['cache-control']).toContain('no-store');
    const buf = pngRes.body as Buffer;
    expect(Buffer.isBuffer(buf)).toBe(true);
    // PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    expect(buf.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(buf.length).toBeGreaterThan(5000);
  });

  it('returns 404 for OG image and unavailable crawler HTML on revoked/invalid links', async () => {
    const pngMissing = await request(app).get('/api/reports/public/invalid-token/og-image.png');
    expect(pngMissing.status).toBe(404);

    const htmlMissing = await request(app).get('/report/invalid-token');
    expect(htmlMissing.status).toBe(404);
    expect(htmlMissing.text).toContain('Report Unavailable');
  });

  it('enforces per-IP rate limiting on public report endpoints', async () => {
    publicReportRateLimiter.reset();
    // Default test/env limit is 60/min
    for (let i = 0; i < 60; i += 1) {
      const res = await request(app).get('/api/reports/public/invalid-token');
      expect(res.status).toBe(404);
    }

    const limitedRes = await request(app).get('/api/reports/public/invalid-token');
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.body.error.code).toBe('PUBLIC_REPORT_RATE_LIMIT_EXCEEDED');
  });
});
