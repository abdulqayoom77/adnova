import type { OrganizationRole } from "@adnova/permissions";

/*
 * Browser-safe adapter for the member-management endpoints, used by the module's client
 * components. It holds no secrets.
 */

/** A member as serialized by the API. */
export interface MemberDto {
  readonly userId: string;
  readonly name: string;
  readonly email: string;
  readonly role: OrganizationRole;
  readonly status: "ACTIVE" | "SUSPENDED";
}

/** A failed API call, carrying the envelope's safe, user-facing message. */
export class MemberRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "MemberRequestError";
  }
}

interface ErrorEnvelope {
  readonly error?: {
    readonly code: string;
    readonly message: string;
    readonly details?: readonly { readonly message: string }[];
  };
}

const NETWORK_ERROR = "Network error. Please try again.";

async function send(method: "PATCH" | "DELETE" | "POST", url: string, body?: unknown) {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: "no-store",
      ...(body === undefined
        ? {}
        : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new MemberRequestError(NETWORK_ERROR, "NETWORK_ERROR");
  }
  if (response.ok) return response;

  let envelope: ErrorEnvelope = {};
  try {
    envelope = (await response.json()) as ErrorEnvelope;
  } catch {
    // Fall through to the generic message.
  }
  const error = envelope.error;
  throw new MemberRequestError(
    error?.details?.[0]?.message ?? error?.message ?? NETWORK_ERROR,
    error?.code ?? "UNKNOWN",
  );
}

function memberUrl(organizationId: string, userId: string): string {
  return `/api/v1/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(userId)}`;
}

export async function changeMemberRole(
  organizationId: string,
  userId: string,
  role: string,
): Promise<MemberDto> {
  const response = await send("PATCH", memberUrl(organizationId, userId), { role });
  try {
    return ((await response.json()) as { data: MemberDto }).data;
  } catch {
    throw new MemberRequestError(NETWORK_ERROR, "INVALID_RESPONSE");
  }
}

export async function removeMember(organizationId: string, userId: string): Promise<void> {
  await send("DELETE", memberUrl(organizationId, userId));
}

export async function leaveOrganization(organizationId: string): Promise<void> {
  await send("POST", `/api/v1/organizations/${encodeURIComponent(organizationId)}/leave`);
}
