import type { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { getPrismaClient } from '../src/config/prisma';
import * as emailService from '../src/modules/email/email.service';
import { leadsRateLimiter } from '../src/modules/leads/leads.routes';
import { submitLead } from '../src/modules/leads/leads.service';
import type { CreateLeadInput } from '../src/modules/leads/leads.validation';

const validPayload: CreateLeadInput = {
  name: 'Alice Rivera',
  email: 'alice@acme.example.com',
  company: 'Acme Corp',
  jobTitle: 'VP Engineering',
  consent: true,
};

function createMockPrisma(options?: {
  existingLead?: { id: string; emailStatus: 'pending' | 'sent' | 'failed' } | null;
  analysis?: { id: string; resultSnapshot: unknown } | null;
  throwUniqueOnCreate?: boolean;
}) {
  const leadCreate = vi.fn().mockImplementation(async () => {
    if (options?.throwUniqueOnCreate) {
      const err = new Error('Unique constraint failed') as Error & { code: string };
      err.code = 'P2002';
      throw err;
    }
    return { id: 'lead-uuid-1' };
  });

  const leadFindUnique = vi.fn().mockResolvedValue(options?.existingLead ?? null);
  const leadUpdate = vi.fn().mockResolvedValue({ id: 'lead-uuid-1' });
  const analysisFindUnique = vi.fn().mockResolvedValue(options?.analysis ?? null);

  return {
    prisma: {
      lead: {
        create: leadCreate,
        findUnique: leadFindUnique,
        update: leadUpdate,
      },
      analysis: {
        findUnique: analysisFindUnique,
      },
    } as unknown as PrismaClient,
    spies: { leadCreate, leadFindUnique, leadUpdate, analysisFindUnique },
  };
}

describe('Leads service & API', () => {
  const app = createApp();

  afterEach(() => {
    leadsRateLimiter.reset();
    vi.restoreAllMocks();
  });

  it('1 & 8. stores valid lead, sends confirmation email, and omits internal IDs from response', async () => {
    const { prisma, spies } = createMockPrisma();
    const sendEmail = vi.fn().mockResolvedValue({ ok: true, messageId: 'msg-1', attempts: 1 });

    const result = await submitLead(validPayload, { prisma, sendEmail });

    expect(spies.leadCreate).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(spies.leadUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'lead-uuid-1' },
        data: expect.objectContaining({ emailStatus: 'sent', emailAttempts: 1 }),
      }),
    );
    expect(result.received).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(result.emailStatus).toBe('sent');
    expect(result.consentTimestamp).toBeTruthy();
    expect(result).not.toHaveProperty('id');
  });

  it('9. keeps lead saved and returns emailStatus=failed when email delivery fails', async () => {
    const { prisma, spies } = createMockPrisma();
    const sendEmail = vi
      .fn()
      .mockResolvedValue({ ok: false, errorCode: 'RESEND_ERROR', retryable: false, attempts: 1 });

    const result = await submitLead(validPayload, { prisma, sendEmail });

    expect(spies.leadCreate).toHaveBeenCalledTimes(1);
    expect(spies.leadUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          emailStatus: 'failed',
          emailErrorCode: 'RESEND_ERROR',
        }),
      }),
    );
    expect(result.received).toBe(true);
    expect(result.emailStatus).toBe('failed');
    expect(result.message).toMatch(/inquiry has been saved/i);
  });

  it('6. handles duplicate submissions without overwriting existing lead or leaking PII', async () => {
    const { prisma, spies } = createMockPrisma({
      throwUniqueOnCreate: true,
      existingLead: { id: 'lead-existing-1', emailStatus: 'sent' },
    });
    const sendEmail = vi.fn();

    const result = await submitLead(validPayload, { prisma, sendEmail });

    expect(sendEmail).not.toHaveBeenCalled();
    expect(spies.leadUpdate).not.toHaveBeenCalled();
    expect(result.duplicate).toBe(true);
    expect(result.received).toBe(true);
    expect(result).not.toHaveProperty('name');
    expect(result).not.toHaveProperty('email');
    expect(result).not.toHaveProperty('company');
  });

  it('11. rejects nonexistent analysisId with 404 ANALYSIS_NOT_FOUND and loads verified analysis when present', async () => {
    const { prisma } = createMockPrisma({ analysis: null });

    await expect(
      submitLead(
        { ...validPayload, analysisId: '11111111-1111-4111-8111-111111111111' },
        { prisma },
      ),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'ANALYSIS_NOT_FOUND',
    });

    const withAnalysis = createMockPrisma({
      analysis: {
        id: '22222222-2222-4222-8222-222222222222',
        resultSnapshot: {
          totals: {
            workloadCount: 1,
            baselineMonthlyCostUsd: 2070,
            optimizedMonthlyCostUsd: 1665,
            monthlySavingsUsd: 405,
          },
        },
      },
    });
    const sendEmail = vi.fn().mockResolvedValue({ ok: true, attempts: 1 });
    await submitLead(
      { ...validPayload, analysisId: '22222222-2222-4222-8222-222222222222' },
      { prisma: withAnalysis.prisma, sendEmail },
    );

    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        analysisSummary: {
          workloadCount: 1,
          baselineMonthlyCostUsd: 2070,
          optimizedMonthlyCostUsd: 1665,
          monthlySavingsUsd: 405,
        },
      }),
    );
  });

  it('2-5 & 12. validates required fields, email format, consent, lengths, HTML, and unexpected fields on POST /api/leads', async () => {
    const missingFields = await request(app).post('/api/leads').send({});
    expect(missingFields.status).toBe(400);
    expect(missingFields.body.error.code).toBe('VALIDATION_ERROR');

    const badEmail = await request(app)
      .post('/api/leads')
      .send({ ...validPayload, email: 'not-an-email' });
    expect(badEmail.status).toBe(400);

    const noConsent = await request(app)
      .post('/api/leads')
      .send({ ...validPayload, consent: false });
    expect(noConsent.status).toBe(400);

    const oversized = await request(app)
      .post('/api/leads')
      .send({ ...validPayload, name: 'A'.repeat(101) });
    expect(oversized.status).toBe(400);

    const htmlInjection = await request(app)
      .post('/api/leads')
      .send({ ...validPayload, company: '<script>alert(1)</script>' });
    expect(htmlInjection.status).toBe(400);

    leadsRateLimiter.reset();
    const extraField = await request(app)
      .post('/api/leads')
      .send({ ...validPayload, monthlySavingsUsd: 999999 });
    expect(extraField.status).toBe(400);

    // Ensure no public GET /api/leads endpoint exposes leads
    const publicList = await request(app).get('/api/leads');
    expect(publicList.status).toBe(404);
  });

  it('10. enforces per-IP rate limiting on POST /api/leads with 429 LEADS_RATE_LIMIT_EXCEEDED', async () => {
    vi.spyOn(emailService, 'sendLeadConfirmationEmail').mockResolvedValue({
      ok: true,
      attempts: 1,
    });

    for (let i = 0; i < env.LEADS_RATE_LIMIT_MAX_REQUESTS; i += 1) {
      // Send invalid email? Rate limiter runs before validation, so any POST counts toward bucket.
      const res = await request(app).post('/api/leads').send({});
      expect(res.status).toBe(400);
    }

    const limited = await request(app).post('/api/leads').send({});
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('LEADS_RATE_LIMIT_EXCEEDED');
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('7. handles concurrent duplicate PostgreSQL submissions safely without duplicate rows', async () => {
    const prisma = getPrismaClient();
    const testEmail = `concurrent-${Date.now()}@meterline-test.example.com`;
    const sendEmail = vi.fn().mockResolvedValue({ ok: true, messageId: 'pg-msg', attempts: 1 });

    try {
      const results = await Promise.all(
        Array.from({ length: 5 }, (_, idx) =>
          submitLead(
            {
              ...validPayload,
              email: testEmail,
              name: `Concurrent User ${idx}`,
            },
            { prisma, sendEmail },
          ),
        ),
      );

      const createdCount = results.filter((r) => !r.duplicate).length;
      const duplicateCount = results.filter((r) => r.duplicate).length;

      expect(createdCount).toBe(1);
      expect(duplicateCount).toBe(4);
      expect(sendEmail).toHaveBeenCalledTimes(1);

      const rows = await prisma.lead.findMany({ where: { email: testEmail } });
      expect(rows).toHaveLength(1);
    } finally {
      await prisma.lead.deleteMany({ where: { email: testEmail } });
    }
  });
});
