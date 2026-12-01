import * as z from 'zod';

// Where a short link may send people. Only http(s): javascript:, data: and file: URLs turn a
// trusted short link into a script-injection or phishing vector. 2048 characters is the
// practical limit many browsers and proxies support.
const OriginalUrl = z
  .string()
  .trim()
  .max(2048, 'Must be at most 2048 characters')
  .pipe(z.url({ protocol: /^https?$/, error: 'Must be an http or https URL' }));

export const CreateLink = z.object({
  originalUrl: OriginalUrl,

  shortCode: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Short code can only contain letters, numbers, hyphens and underscores'
    )
    .optional(),

  expiresAt: z.string().datetime().optional().nullable(),
});

export const ListLinks = z.object({
  page: z.coerce.number().int().min(1).default(1),

  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export const LinkId = z.object({
  id: z.string().uuid('Invalid link ID'),
});

export const UpdateLink = z
  .object({
    originalUrl: OriginalUrl.optional(),

    shortCode: z
      .string()
      .trim()
      .min(3, 'Short code must be at least 3 characters')
      .max(50, 'Short code must not exceed 50 characters')
      .regex(
        /^[A-Za-z0-9_-]+$/,
        'Short code can only contain letters, numbers, hyphens and underscores'
      )
      .optional(),

    expiresAt: z.string().datetime().nullable().optional(),

    isActive: z.boolean().optional(),
  })
  .refine(data => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });
