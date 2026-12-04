import { z } from 'zod';

export const publicCatalogQuerySchema = z.object({
  tenantId: z.string().trim().min(2).max(64),
});
