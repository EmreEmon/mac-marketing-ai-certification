import { act, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthProvider";

type AuthChangeCallback = (event: string, session: Session | null) => void;

const auth = {
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
};

vi.mock("../lib/supabase", () => ({
  supabase: { auth },
}));

function sessionFor(id: string, email = `${id}@example.test`): Session {
  const user = {
    id,
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: {},
    user_metadata: {},
    identities: [],
    created_at: "2026-01-01T00:00:00.000Z",
  } as unknown as User;

  return {
    access_token: `access-token-${id}`,
    refresh_token: `refresh-token-${id}`,
    expires_in: 3600,
    expires_at: 1_900_000_000,
    token_type: "bearer",
    user,
  } as Session;
}

let authCallback: AuthChangeCallback | undefined;
let unsubscribe: ReturnType<typeof vi.fn>;
const activeSubscriptions = new Set<AuthChangeCallback>();
const subscriptions: Array<ReturnType<typeof vi.fn>> = [];
const renderObserver = vi.fn();

function setAuthStateListener() {
  auth.onAuthStateChange.mockImplementation((callback: AuthChangeCallback) => {
    activeSubscriptions.add(callback);
    unsubscribe = vi.fn(() => { activeSubscriptions.delete(callback); });
    subscriptions.push(unsubscribe);
    authCallback = callback;
    return { data: { subscription: { unsubscribe } } };
  });
}

function Consumer() {
  const { session, user, isLoading, error } = useAuth();
  renderObserver({ session, user, isLoading, error });
  return (
    <div>
      <div data-testid="children">
        session: {session?.access_token ?? "none"}; user: {user?.id ?? "none"}
      </div>
      <div data-testid="loading-value">{String(isLoading)}</div>
      <div data-testid="error-value">{error ?? "none"}</div>
    </div>
  );
}

function renderProvider() {
  return render(
    <AuthProvider>
      <Consumer />
    </AuthProvider>,
  );
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("AuthProvider", () => {
  beforeEach(() => {
    auth.getSession.mockReset();
    auth.onAuthStateChange.mockReset();
    authCallback = undefined;
    activeSubscriptions.clear();
    subscriptions.length = 0;
    renderObserver.mockClear();
    setAuthStateListener();
  });

  it("resolves in StrictMode and cleans up the active subscription", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const view = render(<StrictMode><AuthProvider><Consumer /></AuthProvider></StrictMode>);
    await waitFor(() => expect(screen.getByTestId("children")).toBeInTheDocument());
    expect(screen.getByTestId("children")).toHaveTextContent("session: none; user: none");
    expect(activeSubscriptions.size).toBe(1);
    view.unmount();
    expect(activeSubscriptions.size).toBe(0);
    for (const stop of subscriptions) expect(stop).toHaveBeenCalledTimes(1);
  });

  it("keeps children hidden and shows a loading status while the initial read is pending", () => {
    auth.getSession.mockReturnValue(new Promise(() => undefined));

    renderProvider();

    expect(screen.getByRole("status")).toHaveTextContent("Loading your session…");
    expect(screen.queryByTestId("children")).not.toBeInTheDocument();
  });

  it("reveals children with a null session when no session exists", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });

    renderProvider();
    await settle();

    expect(screen.getByTestId("children")).toHaveTextContent("session: none; user: none");
    expect(screen.getByTestId("loading-value")).toHaveTextContent("false");
  });

  it("exposes the authenticated session and its user", async () => {
    const session = sessionFor("user-1");
    auth.getSession.mockResolvedValue({ data: { session }, error: null });

    renderProvider();
    await settle();

    expect(screen.getByTestId("children")).toHaveTextContent("session: access-token-user-1; user: user-1");
  });

  it("updates the session and user for auth state changes", async () => {
    const first = sessionFor("user-1");
    const second = sessionFor("user-2");
    auth.getSession.mockResolvedValue({ data: { session: first }, error: null });

    renderProvider();
    await settle();
    expect(authCallback).toBeDefined();

    act(() => authCallback?.("SIGNED_IN", second));
    expect(screen.getByTestId("children")).toHaveTextContent("session: access-token-user-2; user: user-2");

    act(() => authCallback?.("SIGNED_OUT", null));
    expect(screen.getByTestId("children")).toHaveTextContent("session: none; user: none");
  });

  it("shows a generic error with page reload recovery for a returned initialization error", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: new Error("secret backend detail") });

    renderProvider();
    await settle();

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent("secret backend detail");
    expect(screen.getByRole("button", { name: "Sayfayı yenile" })).toBeInTheDocument();
    expect(screen.queryByTestId("children")).not.toBeInTheDocument();
  });

  it("requests a page reload after failure without starting an internal retry", async () => {
    auth.getSession.mockRejectedValue(new Error("secret thrown detail"));

    renderProvider();
    await settle();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("alert")).not.toHaveTextContent("secret thrown detail");
    expect(activeSubscriptions.size).toBe(0);

    const reload = vi.fn();
    // jsdom's Location.reload is non-configurable. Replace only the global
    // window reference during the click, and restore it before cleanup.
    const button = screen.getByRole("button", { name: "Sayfayı yenile" });
    vi.stubGlobal("window", { location: { reload } });
    try {
      act(() => button.click());
      expect(reload).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }

    expect(auth.getSession).toHaveBeenCalledTimes(1);
    expect(auth.onAuthStateChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByTestId("children")).not.toBeInTheDocument();
  });

  it("does not let a newer auth event get overwritten by a stale initial read", async () => {
    let resolveInitial!: (value: unknown) => void;
    const initial = sessionFor("stale");
    const newer = sessionFor("newer");
    auth.getSession.mockReturnValue(new Promise((resolve) => { resolveInitial = resolve; }));

    renderProvider();
    await waitFor(() => expect(authCallback).toBeDefined());
    expect(auth.onAuthStateChange.mock.invocationCallOrder[0]).toBeLessThan(
      auth.getSession.mock.invocationCallOrder[0],
    );
    act(() => authCallback?.("SIGNED_IN", newer));
    expect(screen.queryByTestId("children")).not.toBeInTheDocument();

    await act(async () => {
      resolveInitial({ data: { session: initial }, error: null });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId("children")).toHaveTextContent("session: access-token-newer; user: newer");
  });

  it("unsubscribes on unmount and ignores late reads and events", async () => {
    let resolveInitial!: (value: unknown) => void;
    auth.getSession.mockReturnValue(new Promise((resolve) => { resolveInitial = resolve; }));

    const view = renderProvider();
    await waitFor(() => expect(authCallback).toBeDefined());
    const callback = authCallback;
    view.unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(activeSubscriptions.size).toBe(0);
    expect(view.container).toBeEmptyDOMElement();

    // A fresh provider must not be affected by the old instance's work.
    auth.getSession.mockResolvedValue({ data: { session: sessionFor("current") }, error: null });
    renderProvider();
    await screen.findByTestId("children");
    const rendersBeforeLateWork = renderObserver.mock.calls.length;
    await act(async () => {
      resolveInitial({ data: { session: sessionFor("late") }, error: null });
      callback?.("SIGNED_IN", sessionFor("late-event"));
      await Promise.resolve();
    });
    expect(renderObserver).toHaveBeenCalledTimes(rendersBeforeLateWork);
    expect(view.container).toBeEmptyDOMElement();
    expect(screen.getByTestId("children")).toHaveTextContent("session: access-token-current; user: current");
    expect(activeSubscriptions.size).toBe(1);
  });

});
