import type { SneatSignInActions } from "@sneat/auth-ui/web-component/browser";
import { afterEach, expect, it, vi } from "vitest";
import {
  attachSneatLoginEvents,
  getSneatAuthUser,
  initFirebaseAuthListener,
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
  vi.unstubAllGlobals();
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
  vi.stubGlobal("document", { querySelector: () => form });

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
