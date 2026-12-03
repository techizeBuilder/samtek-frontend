// Feature 38 (1 Dec 2026): the Platform Branding logo, framed by its shape. Used by the login screen and
// by Platform Branding's "Login screen preview". docs/client-features-2026-12/38-login-logo-logic.md
//   shape 'rectangle' → the whole logo, up to 260 × 72 px (nothing cut)
//   shape 'circle'    → a round frame, 112 px across (the Super Admin chose it, with this preview)
//   shape null        → decided from the picture's own proportions (a logo saved before feature 38)
// No logo, or one that fails to load → the fallback (today's Samtek banner).
import React, { useEffect, useState } from 'react';

export const FALLBACK_LOGO = '/logo Semtek.webp';

/** An /uploads/... path → its full address on the API server (as the sidebar does); data: / http(s) as they are. */
export const brandLogoUrl = (src) => {
  if (!src) return null;
  if (/^(data:|blob:|https?:)/.test(src)) return src;
  return `${(import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/api\/?$/, '')}${src}`;
};

/** The shape a picture suggests from its proportions: wide → rectangle, about square → circle, tall → tall. */
export const suggestShape = (width, height) => {
  const r = width && height ? width / height : 1;
  if (r >= 1.3) return 'rectangle';
  if (r >= 0.77) return 'circle';
  return 'tall';
};

export default function BrandLogo({ src, shape = null, fallback = FALLBACK_LOGO, className = '' }) {
  const url = brandLogoUrl(src) || fallback;
  const [failed, setFailed] = useState(false);
  const [auto, setAuto] = useState(null); // the shape read from the picture when none was chosen
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setFailed(false); setAuto(null); setLoaded(false); }, [url]);

  const shown = failed ? fallback : url;
  const usingFallback = shown === fallback;
  // The fallback banner keeps today's look; a chosen shape wins; otherwise the picture decides on load.
  const kind = usingFallback ? 'rectangle' : (shape || auto || 'rectangle');
  const onLoad = (e) => {
    setLoaded(true);
    if (!shape && !usingFallback) setAuto(suggestShape(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight));
  };
  const onError = () => { if (!usingFallback) setFailed(true); };
  // Hidden until the shape is known, inside a box that keeps its height, so nothing jumps or flashes.
  const hide = !loaded || (!shape && !usingFallback && !auto) ? 'invisible' : '';

  return (
    <div className={`mx-auto flex h-[112px] items-center justify-center ${className}`}>
      {kind === 'circle' ? (
        <div className="h-[112px] w-[112px] overflow-hidden rounded-full border border-slate-200 bg-white">
          <img src={shown} alt="Logo" onLoad={onLoad} onError={onError} className={`h-full w-full object-cover ${hide}`} />
        </div>
      ) : (
        <img src={shown} alt="Logo" onLoad={onLoad} onError={onError}
          className={`${kind === 'tall' ? 'max-h-[112px] max-w-[160px]' : 'max-h-[72px] max-w-[260px]'} object-contain ${hide}`} />
      )}
    </div>
  );
}
