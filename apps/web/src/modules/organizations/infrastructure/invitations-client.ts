import type { OrganizationRole } from "@adnova/permissions";
import type { EmailDeliveryStatus } from "@adnova/shared";

/*
 * Browser-safe adapter for the invitation endpoints. Used by the module's client components;
 * it holds no secrets and never stores the invite link anywhere.
 */

/** An invitation as serialized by the API (dates are ISO strings). */
export interface InvitationDto {
  readonly id: string;
  readonly email: string;
  readonly role: OrganizationRole;
  readonly status: "PENDING" | "ACCEPTED" | "REVOKED";
  readonly expiresAt: string;
  readonly createdAt: string;
}

/** Create / re-issue response. `inviteUrl` is shown once and cannot be fetched again. */
export interface IssuedInvitationDto {
  readonly invitation: InvitationDto;
  readonly inviteUrl: string;
  readonly emailDelivery: EmailDeliveryStatus;
}

export interface AcceptedInvitationDto {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly role: OrganizationRole;
}

/** A failed API call, carrying the envelope's safe, user-facing message. */
export class InvitationRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "InvitationRequestError";
  }
}

interface Envelope<T> {
  readonly success: boolean;
  readonly data?: T;
  readonly error?: {
    readonly code: string;
    readonly message: string;
    readonly details?: readonly { readonly message: string }[];
  };
}

const NETWORK_ERROR = "Network error. Please try again.";

async function post<T>(url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      cache: "no-store",
      ...(body === undefined
        ? {}
        : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new InvitationRequestError(NETWORK_ERROR, "NETWORK_ERROR");
  }

  let envelope: Envelope<T>;
  try {
    envelope = (await response.json()) as Envelope<T>;
  } catch {
    throw new InvitationRequestError(NETWORK_ERROR, "INVALID_RESPONSE");
  }
  if (!response.ok || envelope.data === undefined) {
    const error = envelope.error;
    throw new InvitationRequestError(
      error?.details?.[0]?.message ?? error?.message ?? NETWORK_ERROR,
      error?.code ?? "UNKNOWN",
    );
  }
  return envelope.data;
}

export function createInvitation(
  organizationId: string,
  input: { email: string; role: string },
): Promise<IssuedInvitationDto> {
  return post(`/api/v1/organizations/${encodeURIComponent(organizationId)}/invitations`, input);
}

export function reissueInvitation(
  organizationId: string,
  invitationId: string,
): Promise<IssuedInvitationDto> {
  return post(
    `/api/v1/organizations/${encodeURIComponent(organizationId)}/invitations/${encodeURIComponent(invitationId)}/reissue`,
  );
}

export function acceptInvitation(token: string): Promise<AcceptedInvitationDto> {
  return post("/api/v1/invitations/accept", { token });
}
