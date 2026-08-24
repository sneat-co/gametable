import { Injectable, signal } from '@angular/core';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

/** The extension id GameTable registers Spaces under (sneat-specs decision 0006). */
export const GAMETABLE_EXTENSION_ID = 'gametable';

export const SNEAT_API_BASE_URL = 'https://api.sneat.cloud';

// Same Sneat identity as web/src/auth.ts, so a venue registered here is owned
// by the operator's existing Sneat account.
const FIREBASE_CONFIG = {
  projectId: 'sneat-eur3-1',
  appId: '1:588648831063:web:303af7e0c5f8a7b10d6b12',
  apiKey: 'AIzaSyCeQu1WC182yD0VHrRm4nHUxVf27fY-MLQ',
  authDomain: 'auth.sneat.co',
  messagingSenderId: '588648831063',
  measurementId: 'G-TYBDTV738R',
};

export interface RegisterVenueRequest {
  title: string;
  /**
   * Stable for one registration attempt, minted when the form is opened. The
   * backend hashes `userID + requestID` into the space id, so resubmitting
   * after a failure resolves to the same venue instead of registering a second.
   */
  requestID?: string;
  countryID?: string;
  slug?: string;
}

export interface RegisteredVenue {
  spaceID: string;
  /** Module markers on the venue — contains `gametable` after registering. */
  modules: string[];
  publicSlug?: string;
}

export interface ManageableSpace {
  spaceID: string;
  title: string;
  spaceType: string;
}

/**
 * Registers gaming venues through the platform's unified space-registration
 * endpoints, shared by every Sneat product (school-portal.app, gametable.space,
 * noticeboard.cc, sneat.club). GameTable owns no registration logic of its own
 * — only which fields a venue is asked for.
 *
 * Auth is self-contained (Firebase JS SDK, the same project web/'s client
 * uses) because this Angular app has no app-wide auth wiring yet; when it
 * gains one, this service's auth surface collapses into it.
 */
@Injectable({ providedIn: 'root' })
export class SneatRegistrationService {
  private cachedApp?: FirebaseApp;
  private cachedAuth?: Auth;

  public readonly user = signal<User | null>(null);

  constructor() {
    onAuthStateChanged(this.auth(), (user) => this.user.set(user));
  }

  private auth(): Auth {
    if (!this.cachedAuth) {
      this.cachedApp = getApps().length ? getApp() : initializeApp(FIREBASE_CONFIG);
      this.cachedAuth = getAuth(this.cachedApp);
    }
    return this.cachedAuth;
  }

  public signInWithGoogle(): Promise<unknown> {
    return signInWithPopup(this.auth(), new GoogleAuthProvider());
  }

  public signInWithEmail(email: string, password: string): Promise<unknown> {
    return signInWithEmailAndPassword(this.auth(), email, password);
  }

  public signUpWithEmail(email: string, password: string): Promise<unknown> {
    return createUserWithEmailAndPassword(this.auth(), email, password);
  }

  public signOut(): Promise<void> {
    return signOut(this.auth());
  }

  private async headers(): Promise<Record<string, string>> {
    const user = this.auth().currentUser;
    if (!user) {
      throw new Error('Sign in to register your venue.');
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await user.getIdToken()}`,
    };
  }

  private userRecordEnsured = false;

  /**
   * Creates the users/{uid} record if it does not exist yet.
   *
   * The full Sneat apps do this reactively after sign-in; this wizard's
   * audience is precisely NEW accounts, whose first ever API call would
   * otherwise be register_space — which requires the record and 500s without
   * it. The endpoint is idempotent (create-if-missing).
   */
  public async ensureUserRecord(): Promise<void> {
    if (this.userRecordEnsured) {
      return;
    }
    const user = this.auth().currentUser;
    if (!user) {
      throw new Error('Sign in to register your venue.');
    }
    const request: Record<string, unknown> = {
      email: user.email || undefined,
      emailIsVerified: user.emailVerified,
      authProvider: user.providerData[0]?.providerId || undefined,
    };
    if (user.displayName) {
      request['names'] = { fullName: user.displayName };
    }
    const response = await fetch(`${SNEAT_API_BASE_URL}/v0/users/init_user_record`, {
      method: 'POST',
      headers: await this.headers(),
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => response.statusText);
      throw new Error(`Could not prepare your account: ${response.status} ${detail}`);
    }
    this.userRecordEnsured = true;
  }

  /**
   * Registers a venue. One call creates the Space (type `company` — staff are
   * members, players are customers — taken from GameTable's registration
   * profile server-side, never named here), records the `gametable` marker,
   * stores the country and claims the public slug.
   */
  public async registerVenue(request: RegisterVenueRequest): Promise<RegisteredVenue> {
    // A brand-new account's users/{uid} record must exist first.
    await this.ensureUserRecord();
    const response = await fetch(`${SNEAT_API_BASE_URL}/v0/spaces/register_space`, {
      method: 'POST',
      headers: await this.headers(),
      body: JSON.stringify({ ...request, extensionID: GAMETABLE_EXTENSION_ID }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => response.statusText);
      throw new Error(`Could not register your venue: ${response.status} ${detail}`);
    }
    return response.json() as Promise<RegisteredVenue>;
  }

  /**
   * Lists venues the signed-in user already manages, so registration can offer
   * them instead of pushing someone into registering a duplicate. The role
   * filter is server-side, never a parameter here.
   */
  public async listManageableVenues(): Promise<ManageableSpace[]> {
    const response = await fetch(`${SNEAT_API_BASE_URL}/v0/spaces/list_manageable`, {
      method: 'POST',
      headers: await this.headers(),
      body: JSON.stringify({ extensionID: GAMETABLE_EXTENSION_ID }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => response.statusText);
      throw new Error(`Could not list your venues: ${response.status} ${detail}`);
    }
    const body = (await response.json()) as { spaces?: ManageableSpace[] };
    return body.spaces ?? [];
  }
}

/**
 * The registration draft: what the visitor typed BEFORE being asked to sign
 * in. Sign-in happens at the commit point, with the draft still on screen.
 * Kept in sessionStorage so the draft — and its requestID, which makes a
 * retried create replay instead of registering a second venue — survives the
 * sign-in round trip and a reload.
 */
export interface RegistrationDraft {
  title: string;
  slug: string;
  countryID: string;
  requestID: string;
}

/** What the wizard remembers once the venue exists — feeds plan/welcome. */
export interface RegisteredResult {
  spaceID: string;
  title: string;
  publicSlug?: string;
}

const DRAFT_KEY = 'gametable_registration_draft';
const RESULT_KEY = 'gametable_registration_result';

export function loadRegistrationDraft(): RegistrationDraft | undefined {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as RegistrationDraft) : undefined;
  } catch {
    return undefined;
  }
}

export function saveRegistrationDraft(draft: RegistrationDraft): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage disabled: the wizard still works within one navigation.
  }
}

export function newDraftRequestID(): string {
  return `gt-venue-${globalThis.crypto.randomUUID()}`;
}

export function clearRegistrationDraft(): void {
  sessionStorage.removeItem(DRAFT_KEY);
}

export function loadRegisteredResult(): RegisteredResult | undefined {
  try {
    const raw = sessionStorage.getItem(RESULT_KEY);
    return raw ? (JSON.parse(raw) as RegisteredResult) : undefined;
  } catch {
    return undefined;
  }
}

export function saveRegisteredResult(result: RegisteredResult): void {
  try {
    sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
  } catch {
    // See saveRegistrationDraft.
  }
}

/** Turns a venue name into a candidate public slug. */
export function slugifyVenueName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
