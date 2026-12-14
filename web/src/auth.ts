// Sneat Authentication & Identity State Service for GameTable.space
// Powered by real Firebase Auth against project `sneat-eur3-1` (authDomain: sneat.app)

import type { SneatSignInActions } from '@sneat/auth-ui/web-component/browser';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  beforeAuthStateChanged,
  User as FirebaseUser,
  type UserCredential,
  Auth,
} from 'firebase/auth';

export interface SneatUser {
  uid: string;
  email: string;
  displayName: string;
  role: 'venue_owner' | 'operator' | 'staff' | 'arbiter' | 'member';
  avatarUrl?: string;
  spaceIds: string[];
}

export const FIREBASE_CONFIG = {
  projectId: 'sneat-eur3-1',
  appId: '1:588648831063:web:303af7e0c5f8a7b10d6b12',
  apiKey: 'AIzaSyCeQu1WC182yD0VHrRm4nHUxVf27fY-MLQ',
  authDomain: 'auth.sneat.co',
  messagingSenderId: '588648831063',
  measurementId: 'G-TYBDTV738R',
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let signInPending = false;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  cachedApp = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getFirebaseApp());
  return cachedAuth;
}

let inMemoryAuthUser: SneatUser | null = null;
let restoringSession = false;

export function getSneatAuthUser(): SneatUser | null {
  return inMemoryAuthUser;
}

export function isSneatAuthenticated(): boolean {
  return getSneatAuthUser() !== null;
}

/**
 * Returns a real Firebase ID token for the currently signed-in user, or null
 * if nobody is signed in. The sneat-go backend (api.sneat.cloud) verifies
 * this token via `Authorization: Bearer <token>` — it does not trust any
 * client-supplied user-id header. Every authenticated call to
 * `api/sneat-api.ts` must await this before sending a request.
 */
export async function getSneatIdToken(): Promise<string | null> {
  try {
    const auth = getFirebaseAuth();
    const current = auth.currentUser;
    if (!current) return null;
    return await current.getIdToken();
  } catch (err) {
    console.warn('Failed to obtain Firebase ID token:', err);
    return null;
  }
}

export function renderHeaderAuthButtonHtml(user: SneatUser | null): string {
  if (user) {
    const nameOrEmail = user.displayName || user.email;
    return `
      <a href="/manage/venue/the-gathering" class="btn btn-secondary btn-sm" id="header-user-chip" style="display: flex; align-items: center; gap: 0.5rem; border-color: var(--accent-green); padding: 0.35rem 0.85rem;">
        <span style="width: 20px; height: 20px; background: rgba(16, 185, 129, 0.2); border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 0.75rem; color: var(--accent-green);">👤</span>
        <span style="font-weight: 600; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${nameOrEmail}</span>
      </a>
    `;
  }
  return `
    <a href="/manage/venue/the-gathering" class="btn btn-primary btn-sm" id="header-signin-btn">Sign In</a>
  `;
}

export function updateHeaderAuthState(): void {
  if (typeof document === 'undefined') return;
  const container = document.getElementById('header-auth-container');
  if (!container) return;

  const user = getSneatAuthUser();
  container.innerHTML = renderHeaderAuthButtonHtml(user);
}

function setSneatAuthUser(user: FirebaseUser | null): SneatUser | null {
  inMemoryAuthUser = user ? fromFirebaseUser(user) : null;
  updateHeaderAuthState();
  return inMemoryAuthUser;
}

export function attachSneatLogoutEvents(): void {
  const button = document.querySelector<HTMLButtonElement>('[data-sign-out]');
  const feedback = document.getElementById('sign-out-error');
  if (!button || !feedback) return;

  button.onclick = async () => {
    if (button.getAttribute('aria-disabled') === 'true') return;
    button.setAttribute('aria-disabled', 'true');
    feedback.textContent = '';
    try {
      await fbSignOut(getFirebaseAuth());
    } catch {
      feedback.textContent = 'Sign-out didn’t finish. You may still be signed in. Try again.';
    } finally {
      button.removeAttribute('aria-disabled');
    }
  };
}

function removeLegacyBrowserProfile(): void {
  try {
    const storage = window.localStorage;
    const key = 'sneat_gametable_auth_user';
    if (storage.getItem(key) !== null) storage.removeItem(key);
  } catch {
    // Firebase can still restore a session when localStorage is unavailable.
  }
}

export function initFirebaseAuthListener(
  onUserChanged?: (user: SneatUser | null, previousUser: SneatUser | null) => void,
): void {
  if (typeof window === 'undefined') return;
  removeLegacyBrowserProfile();
  restoringSession = true;

  const publish = (user: FirebaseUser | null): void => {
    const previousUser = inMemoryAuthUser;
    if (!restoringSession && !user && !previousUser) return;
    restoringSession = false;
    const profile = setSneatAuthUser(user);
    onUserChanged?.(profile, previousUser);
  };

  try {
    const auth = getFirebaseAuth();
    onAuthStateChanged(auth, (user) => {
      if (!signInPending && auth.currentUser === user) publish(user);
    });
  } catch (err) {
    publish(null);
    console.warn('Firebase Auth state listener setup notice:', err);
  }
}

function fromFirebaseUser(user: FirebaseUser): SneatUser {
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'User',
    avatarUrl: user.photoURL || undefined,
    role: 'venue_owner',
    spaceIds: [],
  };
}

function signInWithGoogleFirebase(auth: Auth): Promise<UserCredential> {
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  provider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, provider);
}

export function renderSneatLoginView(redirectPathOrOptions?: string | {
  title?: string;
  subtitle?: string;
  badge?: string;
  redirectPath?: string;
}): string {
  const options = typeof redirectPathOrOptions === 'string'
    ? { redirectPath: redirectPathOrOptions }
    : redirectPathOrOptions;

  const title = options?.title || 'Sign in to Venue Dashboard';
  const subtitle = options?.subtitle || 'Sign in with your Sneat account to manage your venue.';
  const redirectPath = options?.redirectPath || '/operator';

  return `
    <section class="sneat-login-container" aria-labelledby="sneat-login-title">
      <header>
        ${options?.badge ? `<div class="glow-badge">${options.badge}</div>` : ''}
        <h1 id="sneat-login-title">${title}</h1>
        <p>${subtitle}</p>
      </header>
      ${restoringSession
        ? '<p data-session-restoring role="status">Checking your sign-in…</p>'
        : `
          <p data-sign-in-loading role="status">Loading sign-in…</p>
          <sneat-sign-in providers="google.com" email data-redirect="${redirectPath}"></sneat-sign-in>
          <a class="sneat-login-recovery" href="https://sneat.app/auth/forgot-password" target="_blank" rel="noopener">
            Forgot password?
          </a>
        `}
    </section>
  `;
}

export function attachSneatLoginEvents(onLoginSuccess?: () => void): void {
  const form = document.querySelector('sneat-sign-in');
  if (!form) return;

  const complete = async (
    attempt: (auth: Auth) => Promise<UserCredential>,
    signal: AbortSignal,
  ): Promise<void> => {
    if (signInPending) throw new Error('A sign-in attempt is still in progress.');

    const isCurrent = () => !signal.aborted && form.isConnected;
    if (!isCurrent()) return;

    const auth = getFirebaseAuth();
    // The SPA can replace the form while Firebase still owns the request. Stop
    // an abandoned attempt before Firebase commits the resulting local session.
    const unsubscribe = beforeAuthStateChanged(auth, (user) => {
      if (user && !isCurrent()) throw new DOMException('Sign-in view left', 'AbortError');
    });

    signInPending = true;
    try {
      const { user } = await attempt(auth);
      if (!isCurrent()) {
        // The form may also disconnect while Firebase persists the new user,
        // after the blocking callback ran. Only clear this attempt's session.
        if (auth.currentUser === user) await fbSignOut(auth);
        return;
      }

      if (auth.currentUser !== user) return;
      setSneatAuthUser(user);
      if (onLoginSuccess) {
        onLoginSuccess();
      } else {
        window.location.assign(form.dataset.redirect || '/operator');
      }
    } finally {
      unsubscribe();
      signInPending = false;
    }
  };

  form.actions = {
    signInWithProvider: (_provider, signal) =>
      complete(signInWithGoogleFirebase, signal),
    signInWithEmail: (email, password, signal) =>
      complete((auth) => signInWithEmailAndPassword(auth, email, password), signal),
    signUpWithEmail: (email, password, signal) =>
      complete((auth) => createUserWithEmailAndPassword(auth, email, password), signal),
  } satisfies SneatSignInActions;

  // This page renders the host before importing the component. The component
  // upgrades properties set on the host as part of custom element definition.
  const loading = form.parentElement?.querySelector('[data-sign-in-loading]');
  void import('@sneat/auth-ui/web-component/browser')
    .then(({ defineSneatSignIn }) => {
      defineSneatSignIn();
      loading?.remove();
    })
    .catch(() => {
      if (loading) {
        loading.setAttribute('role', 'alert');
        loading.textContent = 'Sign-in could not load. Reload the page to try again.';
      }
    });
}
