import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const apiMock = vi.fn();
vi.mock("@/lib/api", () => ({ api: (...args: unknown[]) => apiMock(...args) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));

import { useDeleteMeetup, useLeaveMeetup, useMeetupsList, type MeetupRow } from "@/hooks/useMeetups";

const list = [{ id: "a", name: "Keep" }, { id: "b", name: "Remove" }] as MeetupRow[];

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  qc.setQueryData(["meetups", "u1"], list);
  qc.setQueryData(["meetup", "b"], list[1]);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, wrapper };
}

describe("deleting or leaving a meetup", () => {
  beforeEach(() => {
    apiMock.mockReset();
    toastError.mockReset();
  });

  it("takes the meetup off the dashboard list before the server answers", async () => {
    let finish: () => void = () => {};
    apiMock.mockImplementation((path: string) =>
      path === "/meetups" ? Promise.resolve([list[0]]) : new Promise<void>((r) => { finish = r; }),
    );
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => ({ del: useDeleteMeetup(), list: useMeetupsList() }), { wrapper });

    act(() => result.current.del.mutate("b"));
    await waitFor(() => expect(result.current.list.data?.map((m) => m.id)).toEqual(["a"]));
    expect(qc.getQueryData(["meetup", "b"])).toBeUndefined();
    expect(apiMock).toHaveBeenCalledWith("/meetups/b", { method: "DELETE" });

    act(() => finish());
    await waitFor(() => expect(result.current.del.isSuccess).toBe(true));
    expect(result.current.list.data?.map((m) => m.id)).toEqual(["a"]);
  });

  it("does the same when leaving a meetup", async () => {
    apiMock.mockImplementation((path: string) => (path === "/meetups" ? Promise.resolve([list[0]]) : Promise.resolve()));
    const { qc, wrapper } = setup();
    const { result } = renderHook(() => useLeaveMeetup(), { wrapper });

    act(() => result.current.mutate("b"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(qc.getQueryData<MeetupRow[]>(["meetups", "u1"])?.map((m) => m.id)).toEqual(["a"]);
    expect(apiMock).toHaveBeenCalledWith("/meetups/b/participants/me", { method: "DELETE" });
  });

  it("fetches the list again if the delete fails, so the meetup comes back", async () => {
    apiMock.mockImplementation((path: string) =>
      path === "/meetups" ? Promise.resolve(list) : Promise.reject(new Error("boom")),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ del: useDeleteMeetup(), list: useMeetupsList() }), { wrapper });

    act(() => result.current.del.mutate("b"));
    await waitFor(() => expect(result.current.del.isError).toBe(true));
    await waitFor(() => expect(result.current.list.data?.map((m) => m.id)).toEqual(["a", "b"]));
    // The message comes from the hook itself, so it still shows after the page has moved on.
    expect(toastError).toHaveBeenCalledWith("Could not delete the meetup. Please try again.");
  });
});
