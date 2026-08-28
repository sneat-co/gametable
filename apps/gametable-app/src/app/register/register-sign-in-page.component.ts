import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardSubtitle } from '@ionic/angular/ion-card-subtitle';
import { IonCardTitle } from '@ionic/angular/ion-card-title';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonNote } from '@ionic/angular/ion-note';
import { IonSpinner } from '@ionic/angular/ion-spinner';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import {
  loadRegistrationDraft,
  ManageableSpace,
  RegistrationDraft,
  saveRegisteredResult,
  SneatRegistrationService,
} from './sneat-registration.service';

/**
 * Step 2 of registration: the commit point.
 *
 * The visitor's venue — everything they typed on the start step — is previewed
 * at the top while they sign in or sign up, so authentication reads as "one
 * step from creating THIS", not as a wall in front of an empty app. Once
 * signed in, one press creates the venue. Existing venues are offered here —
 * the first step that can know them — as the anti-duplicate check.
 */
@Component({
  selector: 'gametable-register-sign-in-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonList,
    IonItem,
    IonLabel,
    IonInput,
    IonNote,
    IonSpinner,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>
          <a class="wordmark" href="https://gametable.space">GameTable<span>.space</span></a>
        </ion-title>
        <ion-buttons slot="end">
          <ion-button fill="clear" size="small" href="https://gametable.space">
            Back to site
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="focused">
        @if (draft; as d) {
          <ion-card class="preview">
            <ion-card-header>
              <ion-card-title>{{ d.title }}</ion-card-title>
              <ion-card-subtitle>
                gametable.space/v/{{ d.slug || 'your-venue' }}
                @if (d.countryID) {
                  · {{ d.countryID }}
                }
              </ion-card-subtitle>
            </ion-card-header>
            <ion-card-content>
              <ion-button fill="clear" size="small" (click)="edit()">Edit details</ion-button>
            </ion-card-content>
          </ion-card>

          @if (!signedIn()) {
            <ion-card>
              <ion-card-header>
                <ion-card-title>One step left</ion-card-title>
                <ion-card-subtitle>
                  Sign in — your venue will be owned by your Sneat account
                </ion-card-subtitle>
              </ion-card-header>
              <ion-card-content>
                <ion-button expand="block" [disabled]="busy()" (click)="signInWithGoogle()">
                  Continue with Google
                </ion-button>
                <ion-list>
                  <ion-item>
                    <ion-input
                      label="Email"
                      labelPlacement="stacked"
                      type="email"
                      autocomplete="email"
                      [(ngModel)]="email"
                      [disabled]="busy()"
                    />
                  </ion-item>
                  <ion-item>
                    <ion-input
                      label="Password"
                      labelPlacement="stacked"
                      type="password"
                      [autocomplete]="signUpMode() ? 'new-password' : 'current-password'"
                      [(ngModel)]="password"
                      [disabled]="busy()"
                    />
                  </ion-item>
                </ion-list>
                @if (error(); as message) {
                  <p><ion-note color="danger">{{ message }}</ion-note></p>
                }
                <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="continueWithEmail()">
                  {{ signUpMode() ? 'Create account & continue' : 'Sign in & continue' }}
                </ion-button>
                <ion-button expand="block" fill="clear" size="small" (click)="toggleSignUp()">
                  {{ signUpMode() ? 'I already have an account' : "I'm new here — create an account" }}
                </ion-button>
              </ion-card-content>
            </ion-card>
          } @else {
            @if (existing().length) {
              <ion-card>
                <ion-card-header>
                  <ion-card-title>Venues you already manage</ion-card-title>
                  <ion-card-subtitle>Open one instead of registering it again</ion-card-subtitle>
                </ion-card-header>
                <ion-card-content>
                  <ion-list>
                    @for (space of existing(); track space.spaceID) {
                      <ion-item>
                        <ion-label>{{ space.title }}</ion-label>
                      </ion-item>
                    }
                  </ion-list>
                </ion-card-content>
              </ion-card>
            }
            <ion-card>
              <ion-card-content>
                <p><ion-note>Signed in as {{ signedInAs() }}</ion-note></p>
                @if (error(); as message) {
                  <p><ion-note color="danger">{{ message }}</ion-note></p>
                }
                <ion-button expand="block" [disabled]="busy()" (click)="create()">
                  @if (busy()) {
                    <ion-spinner name="dots" />
                  } @else {
                    Create {{ d.title }}
                  }
                </ion-button>
              </ion-card-content>
            </ion-card>
          }
        } @else {
          <ion-card>
            <ion-card-content>
              <ion-button expand="block" (click)="edit()">Start your registration</ion-button>
            </ion-card-content>
          </ion-card>
        }
      </div>
    </ion-content>
  `,
  styles: `
    .focused {
      max-width: 36rem;
      margin: 0 auto;
      padding-top: 1.5rem;
    }
    .wordmark {
      color: var(--ion-text-color);
      text-decoration: none;
      font-weight: 700;
    }
    .wordmark span {
      color: var(--ion-color-primary);
    }
    .preview {
      border-left: 3px solid var(--ion-color-primary);
    }
  `,
})
export class RegisterSignInPageComponent {
  private readonly router = inject(Router);
  private readonly registration = inject(SneatRegistrationService);

  protected readonly draft: RegistrationDraft | undefined = loadRegistrationDraft();

  protected email = '';
  protected password = '';
  protected readonly signUpMode = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly existing = signal<ManageableSpace[]>([]);
  private existingLoaded = false;

  protected readonly signedIn = computed(() => Boolean(this.registration.user()));
  protected readonly signedInAs = computed(() => {
    const user = this.registration.user();
    return user?.displayName || user?.email || user?.uid || '';
  });

  constructor() {
    // The first moment we can know the account's venues is right after
    // sign-in — surface them just before the create button.
    effect(() => {
      if (this.signedIn() && !this.existingLoaded) {
        this.existingLoaded = true;
        this.registration
          .listManageableVenues()
          .then((spaces) => this.existing.set(spaces))
          .catch(() => this.existing.set([]));
      }
    });
  }

  protected edit(): void {
    void this.router.navigate(['/register/start']);
  }

  protected toggleSignUp(): void {
    this.signUpMode.update((v) => !v);
    this.error.set('');
  }

  protected signInWithGoogle(): void {
    this.error.set('');
    this.registration
      .signInWithGoogle()
      .catch((err: unknown) => this.error.set(err instanceof Error ? err.message : String(err)));
  }

  protected continueWithEmail(): void {
    this.error.set('');
    const attempt = this.signUpMode()
      ? this.registration.signUpWithEmail(this.email, this.password)
      : this.registration.signInWithEmail(this.email, this.password);
    attempt.catch((err: unknown) =>
      this.error.set(err instanceof Error ? err.message : String(err)),
    );
  }

  protected create(): void {
    const draft = this.draft;
    if (!draft || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.registration
      .registerVenue({
        title: draft.title,
        // Minted when the draft began; stable across sign-in and retries, so
        // a resubmit replays instead of creating a second venue.
        requestID: draft.requestID,
        countryID: draft.countryID || undefined,
        slug: draft.slug || undefined,
      })
      .then((venue) => {
        this.busy.set(false);
        saveRegisteredResult({
          spaceID: venue.spaceID,
          title: draft.title,
          publicSlug: venue.publicSlug,
        });
        void this.router.navigate(['/register/plan'], { replaceUrl: true });
      })
      .catch((err: unknown) => {
        this.busy.set(false);
        // A registration that failed must read as failed.
        this.error.set(
          err instanceof Error ? err.message : 'We could not register your venue. Please try again.',
        );
      });
  }
}
