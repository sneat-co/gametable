// Google Analytics 4 & Telemetry for GameTable.space
// Associated with Sneat-Co Google Analytics property (G-RTDZXGH29W)

export const GA_MEASUREMENT_ID = 'G-RTDZXGH29W';

declare global {
  interface Window {
    dataLayer: any[];
    gtag: (...args: any[]) => void;
  }
}

export function initGoogleAnalytics(): void {
  if (typeof window === 'undefined') return;

  // Initialize dataLayer
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
  }

  window.gtag('js', new Date());

  // Privacy & Consent defaults: Deny ad personalization, measure analytics
  window.gtag('config', GA_MEASUREMENT_ID, {
    send_page_view: false, // We handle single-page virtual page views via router
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    site_speed_sample_rate: 100,
  });
}

export function trackPageView(path: string, title?: string): void {
  if (typeof window === 'undefined' || !window.gtag) return;

  window.gtag('event', 'page_view', {
    page_path: path,
    page_title: title || document.title || 'GameTable.space',
    page_location: window.location.href,
  });
}

export function trackEvent(eventName: string, params?: Record<string, any>): void {
  if (typeof window === 'undefined' || !window.gtag) return;

  window.gtag('event', eventName, params || {});
}
