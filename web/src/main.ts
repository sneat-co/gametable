// Main Entrypoint for GameTable.space Client Web App
import { defineCustomElements } from '@ionic/core/loader';
import '@ionic/core/css/core.css';
import '@ionic/core/css/typography.css';
import { initRouter } from './router.ts';

// Register Ionic Custom Elements (ion-app, ion-grid, ion-card, etc.)
defineCustomElements(window);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initRouter());
} else {
  initRouter();
}

