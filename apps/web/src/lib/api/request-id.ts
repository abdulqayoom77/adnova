export const REQUEST_ID_HEADER = "x-request-id";

const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * Reuse an inbound correlation id (e.g. from a load balancer) when it is well-formed;
 * otherwise generate one. Untrusted ids are never echoed back unvalidated.
 */
export function resolveRequestId(headers: Pick<Headers, "get">): string {
  const incoming = headers.get(REQUEST_ID_HEADER);
  return incoming !== null && SAFE_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
}
