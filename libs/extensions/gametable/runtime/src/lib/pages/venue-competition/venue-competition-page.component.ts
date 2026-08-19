import { Component } from '@angular/core';
import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { Button } from 'primeng/button';
import { OrganizationChart } from 'primeng/organizationchart';
import { PrimeTemplate } from 'primeng/api';
import type { TreeNode } from 'primeng/api';

import { FIXTURE_TOURNAMENT, FIXTURE_VENUE } from '../../bracket/bracket.fixtures';
import { buildBracketTree, type BracketNodeData } from '../../bracket/build-bracket-tree';
import type { TournamentRecord, VenueSummary } from '../../bracket/tournament.types';

/**
 * The one real page of this scaffold: Ionic chrome (header/toolbar/card/list)
 * around a PrimeNG `p-organizationchart` single-elimination bracket. Data is
 * a hard-coded fixture (see bracket.fixtures.ts) — there is no service, HTTP
 * client, or Firestore read behind this page yet; see that file's header
 * comment for why.
 */
@Component({
  selector: 'gametable-venue-competition-page',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    Button,
    OrganizationChart,
    PrimeTemplate,
  ],
  templateUrl: './venue-competition-page.component.html',
  styleUrl: './venue-competition-page.component.css',
})
export class VenueCompetitionPageComponent {
  protected readonly venue: VenueSummary = FIXTURE_VENUE;
  protected readonly tournament: TournamentRecord = FIXTURE_TOURNAMENT;
  protected readonly bracketRoots: TreeNode<BracketNodeData>[] = buildBracketTree(
    FIXTURE_TOURNAMENT,
  );

  protected readonly statusLabel: Record<TournamentRecord['status'], string> = {
    draft: 'Draft',
    in_progress: 'In progress',
    completed: 'Completed',
  };

  protected print(): void {
    window.print();
  }
}
