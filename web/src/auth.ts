// Sneat Authentication & Identity State Service for GameTable.space
// Powered by real Firebase Auth against project `sneat-eur3-1` (authDomain: sneat.app)

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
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

const AUTH_STORAGE_KEY = 'sneat_gametable_auth_user';
let inMemoryAuthUser: SneatUser | null = null;

export function getSneatAuthUser(): SneatUser | null {
  if (typeof localStorage !== 'undefined') {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored) as SneatUser;
      } catch {
        return null;
      }
    }
  }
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

export function loginWithSneatUser(user: SneatUser): void {
  inMemoryAuthUser = user;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
  }
  updateHeaderAuthState();
}

export async function logoutSneatUser(): Promise<void> {
  inMemoryAuthUser = null;
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
  try {
    const auth = getFirebaseAuth();
    await fbSignOut(auth);
  } catch {
    // ignore
  }
  updateHeaderAuthState();
}

export function initFirebaseAuthListener(onUserChanged?: (user: SneatUser | null) => void): void {
  if (typeof window === 'undefined') return;
  try {
    const auth = getFirebaseAuth();
    onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
      if (fbUser) {
        const user: SneatUser = {
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
          avatarUrl: fbUser.photoURL || undefined,
          role: 'venue_owner',
          spaceIds: [],
        };
        loginWithSneatUser(user);
        onUserChanged?.(user);
      }
    });
  } catch (err) {
    console.warn('Firebase Auth state listener setup notice:', err);
  }
}

export async function signInWithGoogleFirebase(): Promise<SneatUser> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const fbUser = result.user;
  const user: SneatUser = {
    uid: fbUser.uid,
    email: fbUser.email || '',
    displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
    avatarUrl: fbUser.photoURL || undefined,
    role: 'venue_owner',
    spaceIds: [],
  };

  loginWithSneatUser(user);
  return user;
}

export async function signInWithEmailPasswordFirebase(email: string, pass: string): Promise<SneatUser> {
  const auth = getFirebaseAuth();
  let fbUser: FirebaseUser;
  try {
    const result = await signInWithEmailAndPassword(auth, email, pass);
    fbUser = result.user;
  } catch (err: any) {
    if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
      // Try creating new account on Sneat if user doesn't exist
      try {
        const createResult = await createUserWithEmailAndPassword(auth, email, pass);
        fbUser = createResult.user;
      } catch {
        throw err;
      }
    } else {
      throw err;
    }
  }

  const user: SneatUser = {
    uid: fbUser.uid,
    email: fbUser.email || email,
    displayName: fbUser.displayName || email.split('@')[0],
    avatarUrl: fbUser.photoURL || undefined,
    role: 'venue_owner',
    spaceIds: [],
  };

  loginWithSneatUser(user);
  return user;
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
  const subtitle = options?.subtitle || 'Authenticate with your Sneat credentials to manage your venue spaces.';
  const badge = options?.badge || 'Sneat Unified Identity';
  const redirectPath = options?.redirectPath || '/operator';

  return `
    <div class="sneat-login-container" style="max-width: 480px; margin: 4rem auto; padding: 2.5rem; background: var(--bg-card); border: 1px solid var(--border-active); border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);">
      
      <!-- Sneat Brand Header -->
      <div style="text-align: center; margin-bottom: 2rem;">
        <div style="display: inline-flex; align-items: center; justify-content: center; width: 64px; height: 64px; background: linear-gradient(135deg, #10b981, #06b6d4); border-radius: 16px; font-size: 2rem; margin-bottom: 1.25rem; box-shadow: 0 8px 25px rgba(16, 185, 129, 0.35);">
          🎲
        </div>
        <div class="glow-badge" style="margin-bottom: 0.75rem;">${badge}</div>
        <h1 style="font-size: 1.85rem; font-weight: 800; color: #fff; margin-bottom: 0.5rem;">
          ${title}
        </h1>
        <p style="color: var(--text-muted); font-size: 0.9rem; line-height: 1.5;">
          ${subtitle}
        </p>
      </div>

      <!-- Auth Error Banner (Hidden by default) -->
      <div id="auth-error-banner" style="display: none; background: rgba(239, 68, 68, 0.1); border: 1px solid #ef4444; border-radius: 8px; padding: 0.85rem 1rem; margin-bottom: 1.25rem; color: #fca5a5; font-size: 0.85rem;">
        <strong style="color: #fff;">Sign-in error:</strong> <span id="auth-error-message"></span>
      </div>

      <!-- Google Sign-In Primary Button -->
      <button
        type="button"
        id="google-signin-btn"
        data-redirect="${redirectPath}"
        style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 0.75rem; padding: 0.85rem 1rem; background: #ffffff; color: #1f2937; border: 1px solid #e5e7eb; border-radius: 8px; font-weight: 700; font-size: 0.95rem; cursor: pointer; transition: all 0.2s ease; box-shadow: 0 2px 6px rgba(0,0,0,0.15); margin-bottom: 1.5rem;"
      >
        <svg width="20" height="20" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
          <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.93 6.72-4.93z"/>
        </svg>
        <span id="google-btn-text">Sign in with Google</span>
      </button>

      <!-- Divider -->
      <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1.5rem;">
        <div style="flex: 1; height: 1px; background: var(--border-subtle);"></div>
        <span style="font-size: 0.75rem; color: var(--text-dim); text-transform: uppercase; font-family: var(--font-mono);">or continue with email</span>
        <div style="flex: 1; height: 1px; background: var(--border-subtle);"></div>
      </div>

      <!-- Secure Sneat Email / Password Form -->
      <form id="sneat-auth-form" data-redirect="${redirectPath}">
        <div style="display: flex; flex-direction: column; gap: 1.25rem; margin-bottom: 1.5rem;">
          <div>
            <label style="display: block; font-size: 0.85rem; font-weight: 600; color: #cbd5e1; margin-bottom: 0.4rem;">
              Email Address *
            </label>
            <input
              type="email"
              id="login-email-input"
              required
              autocomplete="email"
              placeholder="you@yourdomain.com"
              style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
            />
          </div>

          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.4rem;">
              <label style="font-size: 0.85rem; font-weight: 600; color: #cbd5e1;">
                Password *
              </label>
              <a href="https://sneat.app/auth/forgot-password" target="_blank" rel="noopener" style="font-size: 0.75rem; color: var(--accent-green); text-decoration: underline;">
                Forgot?
              </a>
            </div>
            <input
              type="password"
              id="login-password-input"
              required
              autocomplete="current-password"
              placeholder="••••••••••••"
              style="width: 100%; background: #090d16; border: 1px solid var(--border-subtle); color: #fff; padding: 0.75rem 1rem; border-radius: 8px; font-size: 0.95rem;"
            />
          </div>
        </div>

        <button
          type="submit"
          id="login-submit-btn"
          class="btn btn-primary"
          style="width: 100%; padding: 0.85rem; font-weight: 800; font-size: 1rem; border-radius: 8px; justify-content: center;"
        >
          Sign In with Email →
        </button>
      </form>

      <div style="text-align: center; margin-top: 1.75rem; font-size: 0.85rem; color: var(--text-dim); border-top: 1px solid var(--border-subtle); padding-top: 1.25rem;">
        Don't have a Sneat account? <a href="https://sneat.app/auth/signup" target="_blank" rel="noopener" style="color: var(--accent-green); text-decoration: underline; font-weight: 600;">Create Account on Sneat</a>
      </div>
    </div>
  `;
}

export function attachSneatLoginEvents(onLoginSuccess?: () => void): void {
  const errorBanner = document.getElementById('auth-error-banner');
  const errorMessage = document.getElementById('auth-error-message');

  function showError(msg: string) {
    if (errorBanner && errorMessage) {
      errorBanner.style.display = 'block';
      errorMessage.textContent = msg;
    }
  }

  function clearError() {
    if (errorBanner) errorBanner.style.display = 'none';
  }

  // Google Sign-In with Firebase Authentication
  const googleBtn = document.getElementById('google-signin-btn') as HTMLButtonElement;
  const googleBtnText = document.getElementById('google-btn-text');

  googleBtn?.addEventListener('click', async () => {
    clearError();
    if (googleBtn) googleBtn.disabled = true;
    if (googleBtnText) googleBtnText.textContent = 'Connecting to Google...';

    try {
      await signInWithGoogleFirebase();
      if (onLoginSuccess) {
        onLoginSuccess();
      } else {
        const redirect = googleBtn.getAttribute('data-redirect') || '/operator';
        window.location.href = redirect;
      }
    } catch (err: any) {
      if (googleBtn) googleBtn.disabled = false;
      if (googleBtnText) googleBtnText.textContent = 'Sign in with Google';
      if (err.code === 'auth/popup-closed-by-user') {
        showError('Sign-in popup was closed before completion. Please try again.');
      } else if (err.code === 'auth/popup-blocked') {
        showError('Pop-up was blocked by your browser. Please allow popups for gametable.space.');
      } else {
        showError(err.message || 'Failed to sign in with Google.');
      }
    }
  });

  // Email / Password Form Submit with Firebase Authentication
  const form = document.getElementById('sneat-auth-form') as HTMLFormElement;
  const submitBtn = document.getElementById('login-submit-btn') as HTMLButtonElement;

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const emailInput = document.getElementById('login-email-input') as HTMLInputElement;
    const passInput = document.getElementById('login-password-input') as HTMLInputElement;

    const email = emailInput?.value?.trim() || '';
    const pass = passInput?.value || '';
    if (!email || !pass) return;

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in...';
    }

    try {
      await signInWithEmailPasswordFirebase(email, pass);
      if (onLoginSuccess) {
        onLoginSuccess();
      } else {
        const redirect = form.getAttribute('data-redirect') || '/operator';
        window.location.href = redirect;
      }
    } catch (err: any) {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In with Email →';
      }
      if (err.code === 'auth/wrong-password') {
        showError('Incorrect password. Please try again or click Forgot Password.');
      } else if (err.code === 'auth/invalid-email') {
        showError('Please enter a valid email address.');
      } else {
        showError(err.message || 'Authentication failed. Please check your credentials.');
      }
    }
  });
}
