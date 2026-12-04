import { z } from "zod";

import { displayNameSchema, slugSchema } from "@adnova/validation";

export const createWorkspaceInputSchema = z.object({
  name: displayNameSchema,
  slug: slugSchema,
});

export type CreateWorkspaceInput = z.output<typeof createWorkspaceInputSchema>;
