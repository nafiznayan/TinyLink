import * as z from 'zod';

export const CreateLink = z.object({
  originalUrl: z.string().trim().url('Invalid URL'),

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
    originalUrl: z.string().trim().url('Invalid URL').optional(),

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
