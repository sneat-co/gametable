import type { SneatSignInActions } from "@sneat/auth-ui/web-component/browser";
import { afterEach, expect, it, vi } from "vitest";
import {
  attachSneatLoginEvents,
  attachSneatLogoutEvents,
  getSneatAuthUser,
  initFirebaseAuthListener,
  renderSneatLoginView,
} from "./auth";

const firebase = vi.hoisted(() => ({
  auth: { currentUser: null as object | null },
  beforeAuthStateChanged: vi.fn(),
  onAuthStateChanged: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("firebase/app", () => ({
  getApps: () => [],
  initializeApp: () => ({}),
  getApp: () => ({}),
}));

vi.mock("firebase/auth", () => ({
  beforeAuthStateChanged: firebase.beforeAuthStateChanged,
  onAuthStateChanged: firebase.onAuthStateChanged,
  getAuth: () => firebase.auth,
  signInWithEmailAndPassword: firebase.signInWithEmailAndPassword,
  signOut: firebase.signOut,
  GoogleAuthProvider: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
}));

vi.mock("@sneat/auth-ui/web-component/browser", () => ({
  defineSneatSignIn: vi.fn(),
}));

afterEach(() => {
  firebase.auth.currentUser = null;
  firebase.onAuthStateChanged.mock.lastCall?.[1](null);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("blocks an abandoned sign-in and clears its session if Firebase already began committing it", async () => {
  const form: { actions?: SneatSignInActions; isConnected: boolean } = {
    isConnected: true,
  };
  const success = vi.fn();
  const unsubscribe = vi.fn();
  const user = { uid: "fixture-operator" };
  let release!: (result: { user: object }) => void;
  firebase.beforeAuthStateChanged.mockReturnValue(unsubscribe);
  firebase.signInWithEmailAndPassword.mockImplementation(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  firebase.signOut.mockImplementation(() => {
    firebase.auth.currentUser = null;
  });
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    querySelector: () => form,
    getElementById: () => null,
  });

  initFirebaseAuthListener();
  attachSneatLoginEvents(success);
  const attempt = form.actions?.signInWithEmail?.(
    "fixture@example.invalid",
    "fixture-password",
    new AbortController().signal,
  );

  const beforeCommit = firebase.beforeAuthStateChanged.mock.calls[0][1];
  expect(() => beforeCommit(user)).not.toThrow();
  form.isConnected = false;
  expect(() => beforeCommit(user)).toThrow("Sign-in view left");

  // Model the narrower race where the widget leaves while Firebase is
  // persisting a user that has already passed the blocking callback.
  firebase.auth.currentUser = user;
  firebase.onAuthStateChanged.mock.calls[0][1](user);
  release({ user });
  await attempt;

  expect(firebase.signOut).toHaveBeenCalledWith(firebase.auth);
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(success).not.toHaveBeenCalled();
  expect(getSneatAuthUser()).toBeNull();
});

it("sends credentials to Firebase and keeps only its display profile in memory", async () => {
  const form: { actions?: SneatSignInActions; isConnected: boolean } = {
    isConnected: true,
  };
  vi.stubGlobal("document", {
    querySelector: () => form,
    getElementById: () => null,
  });
  const storage = {
    getItem: vi.fn(() => null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  };
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("localStorage", storage);
  initFirebaseAuthListener();
  firebase.onAuthStateChanged.mock.lastCall?.[1](null);

  const loginEmail = "Fixture@EXAMPLE.INVALID";
  const password = "fixture-password";
  const user = {
    uid: "fixture-operator",
    email: "fixture@example.invalid",
    displayName: "Fixture Operator",
    photoURL: null,
  };
  firebase.beforeAuthStateChanged.mockReturnValue(vi.fn());
  firebase.signInWithEmailAndPassword.mockImplementation(async () => {
    firebase.auth.currentUser = user;
    return { user, token: "fixture-token" };
  });
  const success = vi.fn();
  attachSneatLoginEvents(success);
  await form.actions?.signInWithEmail?.(
    loginEmail,
    password,
    new AbortController().signal,
  );

  expect(firebase.signInWithEmailAndPassword).toHaveBeenCalledWith(
    firebase.auth,
    loginEmail,
    password,
  );
  expect(getSneatAuthUser()).toStrictEqual({
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: undefined,
    role: "venue_owner",
    spaceIds: [],
  });
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.removeItem).not.toHaveBeenCalled();
  expect(success).toHaveBeenCalledOnce();
});

it("discards the legacy profile, restores the Firebase session, and clears it on a cross-tab sign-out", () => {
  const legacyKey = "sneat_gametable_auth_user";
  const storage = {
    getItem: vi.fn(() => JSON.stringify({ uid: "stale-operator" })),
    removeItem: vi.fn(),
    setItem: vi.fn(),
  };
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("localStorage", storage);
  const onUserChanged = vi.fn();
  initFirebaseAuthListener(onUserChanged);
  const observe = firebase.onAuthStateChanged.mock.lastCall?.[1];

  expect(storage.getItem).toHaveBeenCalledExactlyOnceWith(legacyKey);
  expect(storage.removeItem).toHaveBeenCalledExactlyOnceWith(legacyKey);
  expect(getSneatAuthUser()).toBeNull();
  expect(renderSneatLoginView()).toContain("Checking your sign-in…");
  expect(renderSneatLoginView()).not.toContain("<sneat-sign-in");

  const user = { uid: "restored-operator", displayName: "Restored Operator" };
  firebase.auth.currentUser = user;
  observe(user);
  const profile = getSneatAuthUser();
  expect(profile?.uid).toBe(user.uid);
  expect(onUserChanged).toHaveBeenLastCalledWith(profile, null);

  firebase.auth.currentUser = null;
  observe(null);
  expect(getSneatAuthUser()).toBeNull();
  expect(onUserChanged).toHaveBeenLastCalledWith(null, profile);
  expect(renderSneatLoginView()).toContain("<sneat-sign-in");
  expect(storage.setItem).not.toHaveBeenCalled();
});

it("announces failed sign-out and allows the same control to retry", async () => {
  const buttonAttributes = new Map<string, string>();
  const button = {
    onclick: null as (() => Promise<void>) | null,
    getAttribute: (name: string) => buttonAttributes.get(name),
    setAttribute: (name: string, value: string) =>
      buttonAttributes.set(name, value),
    removeAttribute: (name: string) => buttonAttributes.delete(name),
  };
  const error = { textContent: "" };
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {
    querySelector: () => button,
    getElementById: (id: string) => (id === "sign-out-error" ? error : null),
  });
  initFirebaseAuthListener();
  const observe = firebase.onAuthStateChanged.mock.lastCall?.[1];
  const user = { uid: "fixture-operator", displayName: "Fixture Operator" };
  firebase.auth.currentUser = user;
  observe(user);

  firebase.signOut
    .mockImplementationOnce(async () => {
      // Firebase can clear its in-memory user before the durable session
      // removal fails, and only notifies listeners after both steps succeed.
      firebase.auth.currentUser = null;
      throw new Error("fixture browser persistence detail");
    })
    .mockImplementationOnce(async () => observe(null));

  attachSneatLogoutEvents();
  const failingSignOut = button.onclick?.();
  expect(buttonAttributes.get("aria-disabled")).toBe("true");
  attachSneatLogoutEvents();
  await button.onclick?.();
  expect(firebase.signOut).toHaveBeenCalledOnce();
  await failingSignOut;
  expect(error.textContent).toBe(
    "Sign-out didn’t finish. You may still be signed in. Try again.",
  );
  expect(buttonAttributes.has("aria-disabled")).toBe(false);
  expect(getSneatAuthUser()?.uid).toBe(user.uid);

  await button.onclick?.();
  expect(firebase.signOut).toHaveBeenCalledTimes(2);
  expect(error.textContent).toBe("");
  expect(getSneatAuthUser()).toBeNull();
});
