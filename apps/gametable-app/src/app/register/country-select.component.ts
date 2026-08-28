import { ChangeDetectionStrategy, Component, computed, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonNote } from '@ionic/angular/ion-note';

interface Country {
  id: string;
  title: string;
  emoji?: string;
}

/**
 * A small searchable country picker over assets/data/countries.json — the
 * same data file the shared sneat-country-input uses.
 *
 * Deliberately NOT the shared component: @sneat/components' bundle imports
 * @sneat/auth-core (its user-country component), which would drag the whole
 * firebase/angular-fire stack into this app — the stack it deliberately does
 * not carry. When the app grows @sneat wiring, replace this with
 * sneat-country-input and delete the file.
 */
@Component({
  selector: 'gametable-country-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IonItem, IonInput, IonList, IonLabel, IonNote],
  template: `
    <ion-item>
      @if (selected(); as country) {
        <ion-input
          [label]="label"
          labelPlacement="stacked"
          readonly="true"
          [value]="(country.emoji ? country.emoji + ' ' : '') + country.title"
          (click)="clear()"
        />
      } @else {
        <ion-input
          [label]="label"
          labelPlacement="stacked"
          placeholder="Start typing a country…"
          [(ngModel)]="filter"
          (ngModelChange)="onFilter($event)"
        />
      }
    </ion-item>
    @if (!selected() && matches().length) {
      <ion-list>
        @for (country of matches(); track country.id) {
          <ion-item button (click)="pick(country)">
            <ion-label>{{ country.emoji }} {{ country.title }}</ion-label>
            <ion-note slot="end">{{ country.id }}</ion-note>
          </ion-item>
        }
      </ion-list>
    }
  `,
})
export class CountrySelectComponent {
  @Input() label = 'Country';
  @Input() set countryID(value: string) {
    this.selectedID.set(value || '');
  }
  @Output() readonly countryIDChange = new EventEmitter<string>();

  protected filter = '';
  private readonly selectedID = signal('');
  private readonly countries = signal<Country[]>([]);
  private readonly query = signal('');

  protected readonly selected = computed(() => {
    const id = this.selectedID();
    return id ? this.countries().find((c) => c.id === id) : undefined;
  });

  protected readonly matches = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) {
      return [];
    }
    return this.countries()
      .filter(
        (c) => c.title.toLowerCase().includes(q) || c.id.toLowerCase() === q,
      )
      .slice(0, 8);
  });

  constructor() {
    // Relative URL so it resolves under the app's /app/ base href.
    fetch('assets/data/countries.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { countriesByID: Record<string, Country> }) => {
        this.countries.set(
          Object.values(data.countriesByID).sort((a, b) =>
            a.title.localeCompare(b.title),
          ),
        );
      })
      // Selector degrades to free typing of the 2-letter code — registration
      // must not depend on a lookup asset.
      .catch(() => this.countries.set([]));
  }

  protected onFilter(value: string): void {
    this.query.set(value);
    // A pasted/typed exact 2-letter code works even if the list failed to load.
    if (/^[A-Za-z]{2}$/.test(value.trim()) && !this.matches().length) {
      this.countryIDChange.emit(value.trim().toUpperCase());
    }
  }

  protected pick(country: Country): void {
    this.selectedID.set(country.id);
    this.filter = '';
    this.query.set('');
    this.countryIDChange.emit(country.id);
  }

  protected clear(): void {
    this.selectedID.set('');
    this.countryIDChange.emit('');
  }
}
