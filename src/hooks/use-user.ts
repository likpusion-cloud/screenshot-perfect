import { getRouteApi } from "@tanstack/react-router";

const authed = getRouteApi("/_authenticated");

/** The signed-in user's id; only for components rendered under the /_authenticated gate. */
export function useUserId(): string {
  return authed.useRouteContext({ select: (c) => c.userId });
}
