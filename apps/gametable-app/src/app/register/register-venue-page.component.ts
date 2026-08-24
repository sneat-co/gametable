import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import {
  clearRegistrationRequestId,
  ManageableSpace,
  RegisteredVenue,
  registrationRequestId,
  slugifyVenueName,
  SneatRegistrationService,
} from './sneat-registration.service';

/**
 * Registers a gaming venue on gametable.space — the unified flow every Sneat
 * product shares (sneat-specs decision 0006), in the shared focused frame:
 * landing-design wordmark header, Ionic form, no app chrome or side bar.
 *
 * Supersedes web/'s front-door registration view; the claim-by-slug flow
 * (/register?slug=...) and the checkout routes (/register/subscribe,
 * /register/return) deliberately stay in web/ — they are different journeys.
 *
 * Sign-in is a step of this page (the Angular app has no app-wide auth yet):
 * registering creates a Space owned by a Sneat account, so there must be one.
 */
@Component({
  selector: 'gametable-register-venue-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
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
    IonButton,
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
        @if (registered(); as venue) {
          <ion-card>
            <ion-card-header>
              <ion-card-title>🎲 {{ registeredTitle() }} is registered</ion-card-title>
              <ion-card-subtitle>Your venue is a Sneat space now</ion-card-subtitle>
            </ion-card-header>
            <ion-card-content>
              <p>Space id: <code>{{ venue.spaceID }}</code></p>
              @if (venue.publicSlug) {
                <p>
                  Public portal:
                  <a [href]="'https://gametable.space/v/' + venue.publicSlug">
                    gametable.space/v/{{ venue.publicSlug }}
                  </a>
                </p>
              }
              <ion-button expand="block" href="https://gametable.space/pricing">
                Choose your plan
              </ion-button>
            </ion-card-content>
          </ion-card>
        } @else if (!signedIn()) {
          <ion-card>
            <ion-card-header>
              <ion-card-title>Sign in to Sneat</ion-card-title>
              <ion-card-subtitle>
                Your venue space is owned by your Sneat account
              </ion-card-subtitle>
            </ion-card-header>
            <ion-card-content>
              <ion-button expand="block" (click)="signInWithGoogle()">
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
                  />
                </ion-item>
                <ion-item>
                  <ion-input
                    label="Password"
                    labelPlacement="stacked"
                    type="password"
                    autocomplete="current-password"
                    [(ngModel)]="password"
                  />
                </ion-item>
              </ion-list>
              @if (error(); as message) {
                <p><ion-note color="danger">{{ message }}</ion-note></p>
              }
              <ion-button expand="block" fill="outline" (click)="signInWithEmail()">
                Sign in
              </ion-button>
            </ion-card-content>
          </ion-card>
        } @else {
          @if (existing().length) {
            <ion-card>
              <ion-card-header>
                <ion-card-title>Venues you manage</ion-card-title>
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
            <ion-card-header>
              <ion-card-title>Your venue</ion-card-title>
              <ion-card-subtitle>
                Staff become members of the venue; players are customers.
              </ion-card-subtitle>
            </ion-card-header>
            <ion-card-content>
              <ion-list>
                <ion-item>
                  <ion-input
                    label="Venue name"
                    labelPlacement="stacked"
                    autocomplete="organization"
                    placeholder="The Gathering"
                    [(ngModel)]="title"
                    (ngModelChange)="onTitleChange($event)"
                    [disabled]="busy()"
                  />
                </ion-item>
                <ion-item>
                  <ion-input
                    label="Public web address"
                    labelPlacement="stacked"
                    placeholder="the-gathering"
                    [(ngModel)]="slug"
                    [disabled]="busy()"
                  />
                </ion-item>
                <ion-item>
                  <ion-input
                    label="Country"
                    labelPlacement="stacked"
                    placeholder="IE"
                    maxlength="2"
                    [(ngModel)]="countryID"
                    [disabled]="busy()"
                  />
                </ion-item>
              </ion-list>

              <p>
                <ion-note>gametable.space/v/{{ slug || 'your-venue' }}</ion-note>
              </p>

              @if (error(); as message) {
                <p><ion-note color="danger">{{ message }}</ion-note></p>
              }

              <ion-button
                expand="block"
                [disabled]="busy() || !title.trim()"
                (click)="register()"
              >
                @if (busy()) {
                  <ion-spinner name="dots" />
                } @else {
                  Register this venue
                }
              </ion-button>
              <ion-button expand="block" fill="clear" size="small" (click)="signOut()">
                Sign out
              </ion-button>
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
  `,
})
export class RegisterVenuePageComponent {
  private readonly registration = inject(SneatRegistrationService);

  protected email = '';
  protected password = '';
  protected title = '';
  protected slug = '';
  protected countryID = '';

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly existing = signal<ManageableSpace[]>([]);
  protected readonly registered = signal<RegisteredVenue | undefined>(undefined);
  protected readonly registeredTitle = signal('');

  protected readonly signedIn = computed(() => Boolean(this.registration.user()));

  constructor() {
    // Offering existing venues is a convenience — a failure must not block
    // registering the first one.
    this.registration
      .listManageableVenues()
      .then((spaces) => this.existing.set(spaces))
      .catch(() => this.existing.set([]));
  }

  protected onTitleChange(value: string): void {
    // Only autofill while the operator has not typed their own slug.
    if (!this.slug || this.slug === slugifyVenueName(this.title)) {
      this.slug = slugifyVenueName(value);
    }
  }

  protected signInWithGoogle(): void {
    this.error.set('');
    this.registration
      .signInWithGoogle()
      .catch((err: unknown) => this.error.set(err instanceof Error ? err.message : String(err)));
  }

  protected signInWithEmail(): void {
    this.error.set('');
    this.registration
      .signInWithEmail(this.email, this.password)
      .catch((err: unknown) => this.error.set(err instanceof Error ? err.message : String(err)));
  }

  protected signOut(): void {
    void this.registration.signOut();
  }

  protected register(): void {
    const title = this.title.trim();
    if (!title || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set('');

    this.registration
      .registerVenue({
        title,
        // Stable across retries — see registrationRequestId.
        requestID: registrationRequestId(),
        countryID: this.countryID.trim().toUpperCase() || undefined,
        slug: this.slug.trim() || undefined,
      })
      .then((venue) => {
        clearRegistrationRequestId();
        this.registeredTitle.set(title);
        this.registered.set(venue);
      })
      .catch((err: unknown) => {
        // A registration that failed must read as failed.
        this.error.set(err instanceof Error ? err.message : String(err));
      })
      .finally(() => this.busy.set(false));
  }
}
