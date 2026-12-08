import { useEffect, useRef } from 'react';

interface TawkCustomStyle {
  zIndex?: number;
  visibility?: {
    desktop?: { position?: 'bl' | 'br' | 'tl' | 'tr'; xOffset?: string; yOffset?: string };
    mobile?: { position?: 'bl' | 'br' | 'tl' | 'tr'; xOffset?: string; yOffset?: string };
  };
}

interface TawkApi {
  onLoad?: () => void;
  showWidget?: () => void;
  hideWidget?: () => void;
  isLoaded?: () => boolean;
  customStyle?: TawkCustomStyle;
}

declare global {
  interface Window {
    Tawk_API?: TawkApi;
    Tawk_LoadStart?: Date;
  }
}

export function TawkToChat() {
  const isMounted = useRef(false);
  const propertyId = import.meta.env.VITE_TAWK_PROPERTY_ID?.trim() || '6af6b870e735db3c4728fbe1';
  const widgetId = import.meta.env.VITE_TAWK_WIDGET_ID?.trim() || '1k79s0uur';

  useEffect(() => {
    if (!propertyId || !widgetId) return;

    isMounted.current = true;

    const tawkApi: TawkApi = window.Tawk_API ?? {};
    tawkApi.customStyle = {
      zIndex: 50,
      visibility: {
        desktop: { position: 'bl', xOffset: '20px', yOffset: '20px' },
        mobile: { position: 'bl', xOffset: '10px', yOffset: '10px' },
      },
    };
    const previousOnLoad = tawkApi.onLoad;

    tawkApi.onLoad = () => {
      previousOnLoad?.();
      if (isMounted.current) {
        tawkApi.showWidget?.();
      } else {
        tawkApi.hideWidget?.();
      }
    };
    window.Tawk_API = tawkApi;

    const existingScript = document.getElementById('tawk-to-widget') as HTMLScriptElement | null;
    if (existingScript) {
      if (tawkApi.isLoaded?.()) {
        tawkApi.showWidget?.();
      }
    } else {
      window.Tawk_LoadStart = new Date();
      const script = document.createElement('script');
      script.id = 'tawk-to-widget';
      script.async = true;
      script.src = `https://embed.tawk.to/${encodeURIComponent(propertyId)}/${encodeURIComponent(widgetId)}`;
      script.charset = 'UTF-8';
      script.crossOrigin = 'anonymous';
      document.body.appendChild(script);
    }

    return () => {
      isMounted.current = false;
      if (tawkApi.isLoaded?.()) {
        tawkApi.hideWidget?.();
      }
    };
  }, [propertyId, widgetId]);

  return null;
}