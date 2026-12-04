import { z } from "zod";

import { displayNameSchema, slugSchema } from "@adnova/validation";

export const createOrganizationInputSchema = z.object({
  name: displayNameSchema,
  slug: slugSchema.optional(),
});

export type CreateOrganizationInput = z.output<typeof createOrganizationInputSchema>;
