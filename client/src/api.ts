// Every call to the back end goes through this file.
import type {
  ApiFailure,
  Group,
  JoinRequestInput,
  Me,
  MyRequest,
  Options,
  ProfileInput,
  Room,
  SessionInput,
} from "@buju/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/** A failed call. `code` and `fields` come from the server's { error: { code, message, fields } }. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin", // sends the session cookie
  });
  if (response.status === 204) return undefined as T;

  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (json as ApiFailure | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? "server_error",
      error?.message ?? "The server did not answer. Try again in a moment.",
      error?.fields,
    );
  }
  return (json as { data: T }).data;
}

// ---------- reading ----------

/** The signed-in student, or null if nobody is signed in. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await call<Me>("GET", "/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });
}

export function useOptions() {
  return useQuery({ queryKey: ["options"], queryFn: () => call<Options>("GET", "/options"), staleTime: Infinity });
}

export function useRooms() {
  return useQuery({ queryKey: ["rooms"], queryFn: () => call<Room[]>("GET", "/rooms") });
}

export function useGroups() {
  return useQuery({ queryKey: ["groups"], queryFn: () => call<Group[]>("GET", "/groups") });
}

// ---------- changing ----------

export function useRequestCode() {
  return useMutation({
    mutationFn: (studentId: string) =>
      call<{ email: string; expiresInMinutes: number }>("POST", "/login-codes", { studentId }),
  });
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SessionInput) => call<Me>("POST", "/session", input),
    onSuccess: (me) => queryClient.setQueryData(["me"], me),
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => call<void>("DELETE", "/session"),
    onSuccess: () => {
      // "nobody is signed in" switches the app to the sign-in screen; then forget everything else that was loaded
      queryClient.setQueryData(["me"], null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    },
  });
}

export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileInput) => call<Me>("PUT", "/me/profile", input),
    onSuccess: (me) => queryClient.setQueryData(["me"], me),
  });
}

export function useJoinRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ roomId, ...input }: JoinRequestInput & { roomId: number }) =>
      call<MyRequest>("POST", `/rooms/${roomId}/requests`, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["rooms"] }),
  });
}

export function useCancelRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (requestId: number) => call<void>("DELETE", `/requests/${requestId}`),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["rooms"] }),
  });
}
