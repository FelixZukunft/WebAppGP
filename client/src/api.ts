// Every call to the back end goes through this file.
import type {
  AdminActionEntry,
  AdminGroup,
  AdminOverview,
  AdminReport,
  AdminRoom,
  AdminStudent,
  BlockedUser,
  MatchingSummary,
  ReportInput,
  MeetupInput,
  MeetupList,
  MeetupResponseInput,
  MeetupView,
  ApiFailure,
  ChatMessage,
  Group,
  Invitation,
  JoinRequestInput,
  Me,
  MessagePage,
  MyRequest,
  Options,
  ProfileInput,
  Room,
  SessionInput,
} from "@buju/shared";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import { closeLiveConnection, liveConnection } from "./realtime";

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
    // suspended while using the site: start again, so the app shows the suspension notice
    if (error?.code === "account_suspended" && path !== "/me" && path !== "/login-codes" && path !== "/session") {
      window.location.assign("/");
    }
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

export function useGroup(groupId: number) {
  return useQuery({ queryKey: ["groups", groupId], queryFn: () => call<Group>("GET", `/groups/${groupId}`) });
}

// ---------- chat ----------

type MessagePages = InfiniteData<MessagePage, number | undefined>;

/** The chat history. pages[0] holds the newest messages; each further page is older. */
export function useMessages(groupId: number) {
  return useInfiniteQuery({
    queryKey: ["messages", groupId],
    queryFn: ({ pageParam }) =>
      call<MessagePage>("GET", `/groups/${groupId}/messages${pageParam ? `?before=${pageParam}` : ""}`),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) => (lastPage.hasOlder ? lastPage.messages[0]?.id : undefined),
    staleTime: Infinity, // new messages arrive live, see useLiveMessages
  });
}

/** Adds a message to the newest page, unless it is there already (the sender gets it twice: answer and live). */
function addMessage(queryClient: QueryClient, message: ChatMessage): void {
  queryClient.setQueryData<MessagePages>(["messages", message.groupId], (data) => {
    if (!data) return data;
    if (data.pages.some((page) => page.messages.some((m) => m.id === message.id))) return data;
    const [newest, ...older] = data.pages;
    if (!newest) return data;
    return { ...data, pages: [{ ...newest, messages: [...newest.messages, message] }, ...older] };
  });
}

/** While the chat is open: receive new messages live. After a lost connection, reload what was missed. */
export function useLiveMessages(groupId: number, myUserId: number) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const socket = liveConnection();
    const watch = () => {
      socket.emit("watch", groupId, () => undefined);
      void queryClient.invalidateQueries({ queryKey: ["messages", groupId] });
    };
    const onMessage = (message: Omit<ChatMessage, "isMine">) => {
      if (message.groupId === groupId) addMessage(queryClient, { ...message, isMine: message.sender.userId === myUserId });
    };
    if (socket.connected) socket.emit("watch", groupId, () => undefined);
    const onMeetup = (event: { groupId: number }) => {
      if (event.groupId === groupId) void queryClient.invalidateQueries({ queryKey: ["meetups", groupId] });
    };
    socket.on("connect", watch); // also after every reconnect
    socket.on("message", onMessage);
    socket.on("meetup", onMeetup);
    return () => {
      socket.off("connect", watch);
      socket.off("message", onMessage);
      socket.off("meetup", onMeetup);
      socket.emit("unwatch", groupId);
    };
  }, [groupId, myUserId, queryClient]);
}

export function useSendMessage(groupId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => call<ChatMessage>("POST", `/groups/${groupId}/messages`, { text }),
    onSuccess: (message) => addMessage(queryClient, message),
  });
}

// ---------- changing ----------

export function useRequestCode() {
  return useMutation({
    mutationFn: (studentId: string) =>
      call<{ email: string; expiresInMinutes: number; testAccount?: boolean }>("POST", "/login-codes", { studentId }),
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
      closeLiveConnection();
      // "nobody is signed in" switches the app to the sign-in screen; then forget everything else that was loaded
      queryClient.setQueryData(["me"], null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    },
  });
}

/** Deletes the account for good and lands on the sign-in screen, like signing out. */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => call<void>("DELETE", "/me"),
    onSuccess: () => {
      closeLiveConnection();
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

// ---------- invitations from a friend ----------

/** An answer to an invitation changes the invitations and the rooms the student waits in: load both again. */
function refreshInvitations(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["invitations"] });
  void queryClient.invalidateQueries({ queryKey: ["rooms"] });
}

/** Students who named the signed-in student as the friend to bring, and wait for an answer. */
export function useInvitations() {
  return useQuery({ queryKey: ["invitations"], queryFn: () => call<Invitation[]>("GET", "/invitations") });
}

/** While a screen that shows invitations is open: hear at once when one is made, answered or withdrawn. */
export function useLiveInvitations() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const socket = liveConnection();
    const reload = () => refreshInvitations(queryClient);
    socket.on("connect", reload); // also after every reconnect, to catch up on what was missed
    socket.on("invitations", reload);
    return () => {
      socket.off("connect", reload);
      socket.off("invitations", reload);
    };
  }, [queryClient]);
}

/** "Join with Mei": joins the room's matching together with the friend who invited. */
export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: number) => call<MyRequest>("POST", `/invitations/${invitationId}/accept`),
    onSettled: () => refreshInvitations(queryClient),
  });
}

export function useDeclineInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: number) => call<void>("POST", `/invitations/${invitationId}/decline`),
    onSettled: () => refreshInvitations(queryClient),
  });
}

// ---------- safety ----------

/** After a block, leave or report the group data, the chat and the invitations change: load them again. */
function refreshGroups(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["groups"] });
  void queryClient.invalidateQueries({ queryKey: ["messages"] });
  void queryClient.invalidateQueries({ queryKey: ["blocks"] });
  void queryClient.invalidateQueries({ queryKey: ["invitations"] });
}

export function useReport() {
  return useMutation({ mutationFn: (input: ReportInput) => call<{ id: number }>("POST", "/reports", input) });
}

export function useBlocks() {
  return useQuery({ queryKey: ["blocks"], queryFn: () => call<BlockedUser[]>("GET", "/blocks") });
}

export function useBlock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => call<void>("POST", "/blocks", { userId }),
    onSuccess: () => refreshGroups(queryClient),
  });
}

export function useUnblock() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => call<void>("DELETE", `/blocks/${userId}`),
    onSuccess: () => refreshGroups(queryClient),
  });
}

export function useLeaveGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: number) => call<void>("POST", `/groups/${groupId}/leave`),
    onSuccess: () => refreshGroups(queryClient),
  });
}

// ---------- admin (BUJU team only) ----------

export function useAdmin<T>(path: string) {
  return useQuery({ queryKey: ["admin", path], queryFn: () => call<T>("GET", `/admin${path}`) });
}

/** Any admin decision. Afterwards every admin list is loaded again, so all tabs show the new state. */
export function useAdminAction<R = void>() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ method, path, body }: { method: "POST" | "PATCH"; path: string; body: unknown }) =>
      call<R>(method, `/admin${path}`, body),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });
}

export type { AdminActionEntry, AdminGroup, AdminOverview, AdminReport, AdminRoom, AdminStudent, MatchingSummary };

// ---------- meetup plan ----------

export function useMeetups(groupId: number) {
  return useQuery({ queryKey: ["meetups", groupId], queryFn: () => call<MeetupList>("GET", `/groups/${groupId}/meetups`) });
}

/** All meetup changes answer with the changed plan; the list is then loaded again. */
function useMeetupChange<V>(groupId: number, send: (vars: V) => Promise<MeetupView>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["meetups", groupId] }),
  });
}

export function useProposeMeetup(groupId: number) {
  return useMeetupChange(groupId, (input: MeetupInput) => call<MeetupView>("POST", `/groups/${groupId}/meetups`, input));
}

export function useVoteMeetup(groupId: number) {
  return useMeetupChange(groupId, ({ meetupId, optionIds }: { meetupId: number; optionIds: number[] }) =>
    call<MeetupView>("PUT", `/meetups/${meetupId}/votes`, { optionIds }),
  );
}

export function useFixMeetup(groupId: number) {
  return useMeetupChange(groupId, ({ meetupId, optionId }: { meetupId: number; optionId: number }) =>
    call<MeetupView>("POST", `/meetups/${meetupId}/fix`, { optionId }),
  );
}

export function useCancelMeetup(groupId: number) {
  return useMeetupChange(groupId, (meetupId: number) => call<MeetupView>("POST", `/meetups/${meetupId}/cancel`));
}

export function useRespondMeetup(groupId: number) {
  return useMeetupChange(groupId, ({ meetupId, ...input }: MeetupResponseInput & { meetupId: number }) =>
    call<MeetupView>("PUT", `/meetups/${meetupId}/response`, input),
  );
}
