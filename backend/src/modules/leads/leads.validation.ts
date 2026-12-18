import { z } from 'zod';

export const LEAD_CONSENT_TEXT =
  'I agree to let Meterline contact me at the work email provided regarding this cost analysis and relevant optimization services.';

const NO_HTML_OR_CONTROL = /^[^\r\n<>]*$/;

export const createLeadSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters')
      .regex(NO_HTML_OR_CONTROL, 'Full name cannot contain HTML angle brackets or line breaks'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254, 'Work email cannot exceed 254 characters')
      .regex(NO_HTML_OR_CONTROL, 'Work email contains invalid characters')
      .email('Please enter a valid work email address'),
    company: z
      .string()
      .trim()
      .min(2, 'Company name must be at least 2 characters')
      .max(120, 'Company name cannot exceed 120 characters')
      .regex(NO_HTML_OR_CONTROL, 'Company name cannot contain HTML angle brackets or line breaks'),
    jobTitle: z
      .string()
      .trim()
      .max(100, 'Job title cannot exceed 100 characters')
      .regex(NO_HTML_OR_CONTROL, 'Job title cannot contain HTML angle brackets or line breaks')
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    consent: z.literal(true, {
      errorMap: () => ({
        message: 'You must agree to be contacted before submitting this inquiry.',
      }),
    }),
    analysisId: z.string().trim().uuid('Invalid analysis reference ID').optional(),
  })
  .strict();

export type CreateLeadInput = z.infer<typeof createLeadSchema>;
