// Main Entrypoint for GameTable.space Client Web App
import { defineCustomElements } from '@ionic/core/loader';
import '@ionic/core/css/core.css';
import '@ionic/core/css/typography.css';
// Must be imported AFTER the two Ionic stylesheets above — see the file's
// own header comment for why load order matters here.
import './styles/ionic-bridge.css';
import { initRouter } from './router.ts';

// Register Ionic Custom Elements (ion-app, ion-grid, ion-card, etc.)
defineCustomElements(window);

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initRouter());
} else {
  initRouter();
}

