import { z } from "zod";

import { displayNameSchema, slugSchema } from "@adnova/validation";

import { INVITABLE_ROLES, INVITATION_TOKEN_PATTERN } from "../domain/invitation";

export const createOrganizationInputSchema = z.object({
  name: displayNameSchema,
  slug: slugSchema.optional(),
});

export type CreateOrganizationInput = z.output<typeof createOrganizationInputSchema>;

export const createInvitationInputSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(320, { error: "must be at most 320 characters" })
    .pipe(z.email({ error: "must be a valid email address" })),
  role: z.enum(INVITABLE_ROLES).default("MEMBER"),
});

export type CreateInvitationInput = z.output<typeof createInvitationInputSchema>;

export const acceptInvitationInputSchema = z.object({
  token: z.string().regex(INVITATION_TOKEN_PATTERN, { error: "is not a valid invitation token" }),
});

export type AcceptInvitationInput = z.output<typeof acceptInvitationInputSchema>;
