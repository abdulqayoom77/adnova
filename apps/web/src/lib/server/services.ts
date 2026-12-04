import "server-only";

import { EMAIL_VERIFICATION_REQUIRED } from "@/modules/auth";
import {
  PrismaInvitationRepository,
  PrismaMemberRepository,
  PrismaOrganizationRepository,
  createInvitationService,
  createMemberService,
  createOrganizationService,
  type InvitationService,
  type MemberService,
  type OrganizationService,
} from "@/modules/organizations";
import {
  PrismaWorkspaceRepository,
  createWorkspaceService,
  type WorkspaceService,
} from "@/modules/workspaces";

import { getDb } from "./db";
import { createEmailSender } from "./email/email-sender";
import { getServerEnv } from "./env";
import { getLogger } from "./logger";
import { createInMemoryRateLimiter, type RateLimiter } from "./rate-limit";

/**
 * Composition root: the one place infrastructure adapters are wired into
 * application services. Route handlers and pages ask for services here; tests
 * construct services directly with fakes or a test database.
 */
let organizations: OrganizationService | undefined;
let workspaces: WorkspaceService | undefined;
let invitations: InvitationService | undefined;
let members: MemberService | undefined;
let invitationIssueLimiter: RateLimiter | undefined;
let invitationAcceptLimiter: RateLimiter | undefined;

export function getOrganizationService(): OrganizationService {
  organizations ??= createOrganizationService({
    repository: new PrismaOrganizationRepository(getDb()),
  });
  return organizations;
}

export function getWorkspaceService(): WorkspaceService {
  workspaces ??= createWorkspaceService({
    repository: new PrismaWorkspaceRepository(getDb()),
    organizations: getOrganizationService(),
  });
  return workspaces;
}

/**
 * Invite links are built from the validated APP_URL (never request headers, which a client can
 * spoof). The token goes in the fragment, so browsers never send it to any server: it stays out
 * of request logs, proxies and Referer headers (ADR 0007).
 */
export function buildInviteUrl(appUrl: string, token: string): string {
  const url = new URL("/invite", appUrl);
  url.hash = `token=${token}`;
  return url.toString();
}

export function getInvitationService(): InvitationService {
  if (invitations === undefined) {
    const env = getServerEnv();
    invitations = createInvitationService({
      repository: new PrismaInvitationRepository(getDb()),
      organizations: getOrganizationService(),
      email: createEmailSender(env, getLogger()),
      buildInviteUrl: (token) => buildInviteUrl(env.APP_URL, token),
      requireVerifiedEmail: EMAIL_VERIFICATION_REQUIRED,
    });
  }
  return invitations;
}

export function getMemberService(): MemberService {
  members ??= createMemberService({
    repository: new PrismaMemberRepository(getDb()),
    organizations: getOrganizationService(),
  });
  return members;
}

/** Creating and re-issuing invitations (and sending their emails): 30 per hour per user. */
export function getInvitationIssueRateLimiter(): RateLimiter {
  invitationIssueLimiter ??= createInMemoryRateLimiter({ limit: 30, windowMs: 60 * 60 * 1000 });
  return invitationIssueLimiter;
}

/** Accepting invitations: 10 attempts per 15 minutes per user. */
export function getInvitationAcceptRateLimiter(): RateLimiter {
  invitationAcceptLimiter ??= createInMemoryRateLimiter({ limit: 10, windowMs: 15 * 60 * 1000 });
  return invitationAcceptLimiter;
}
