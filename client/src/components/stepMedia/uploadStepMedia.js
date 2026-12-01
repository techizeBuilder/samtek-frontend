// Feature 23 (client, 23 Nov 2026): uploads a step's photos / video with a progress bar.
// apiRequest (fetch) can't report upload progress, so this uses XHR with the same token and
// base URL. Resolves with the server's data; rejects with an Error carrying the server's message.
import { config } from '@/config/environment';

export const STEP_MEDIA = { maxPhotos: 5, maxVideos: 1, photoMB: 10, videoMB: 100 };
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
export const kindOfFile = (f) => (PHOTO_TYPES.includes(f.type) ? 'photo' : VIDEO_TYPES.includes(f.type) ? 'video' : null);

export function uploadStepMedia({ orderId, stepIndex, unit = 1, files, onProgress }) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${config.baseURL}/api/production-mfg/orders/${orderId}/processes/${stepIndex}/media?unit=${unit}`);
    const token = localStorage.getItem('token');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let body = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON (e.g. a proxy's size limit page) */ }
      if (xhr.status >= 200 && xhr.status < 300 && body?.success !== false) return resolve(body?.data);
      const message = body?.message || (xhr.status === 413 ? 'The server refused a file this big.' : `Upload failed (${xhr.status}).`);
      reject(Object.assign(new Error(message), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error('The upload could not reach the server. Check the connection and try again.'));
    xhr.send(fd);
  });
}

export const fmtSize = (bytes) => {
  const b = Number(bytes) || 0;
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(2)} GB`;
  if (b >= 1024 ** 2) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  // Nothing is 0 KB (feature 23 browser test, 28 Nov: "Can be deleted now" said 1 KB for 0 files); a tiny file is still 1 KB.
  if (b <= 0) return '0 KB';
  return `${Math.max(1, Math.round(b / 1024))} KB`;
};
export const countText = (photos, videos) => [photos > 0 && `${photos} photo${photos === 1 ? '' : 's'}`, videos > 0 && `${videos} video${videos === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
