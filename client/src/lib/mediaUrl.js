// Feature 60 slice 3 (15 Dec 2026): one way to turn a stored file address ("/uploads/marketing/x.jpg", or a full
// YouTube / Drive link) into the address a browser or a buyer opens. The server's origin is config.baseURL, the
// same one every API call uses.
import { config } from '@/config/environment';

/** The server's origin, e.g. https://api.example.com (what the server puts in front of a file's address). */
export const mediaOrigin = () => {
  try { return new URL(config.baseURL || window.location.origin, window.location.origin).origin; } catch { return window.location.origin; }
};

/** A stored address → a full one. */
export const mediaUrl = (u) => {
  if (!u) return null;
  if (/^(https?:|data:|blob:)/i.test(u)) return u;
  return `${mediaOrigin()}/${String(u).replace(/^\/+/, '')}`;
};
