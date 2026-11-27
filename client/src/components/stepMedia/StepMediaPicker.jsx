import React, { useEffect, useMemo, useRef } from 'react';
import { Camera, Video, ImagePlus, X, Film } from 'lucide-react';
import { STEP_MEDIA, kindOfFile, fmtSize } from './uploadStepMedia';

// Feature 23 (client, 23 Nov 2026): optional photos / video when a step is finished.
// On a phone, Take photo / Record video open the camera; Choose files opens the gallery.
// Up to 5 photos (10 MB each) and 1 video (100 MB); the server checks again.
// `files` = File[]; `have` = what this finish already has ({ photos, videos }).
export default function StepMediaPicker({ files, onChange, onError, have = { photos: 0, videos: 0 }, label = 'Photos / video (optional)' }) {
  const previews = useMemo(() => files.map((f) => (kindOfFile(f) === 'photo' ? URL.createObjectURL(f) : null)), [files]);
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews]);
  const photoIn = useRef(null), videoIn = useRef(null), anyIn = useRef(null);

  const photos = files.filter((f) => kindOfFile(f) === 'photo').length + (have.photos || 0);
  const videos = files.filter((f) => kindOfFile(f) === 'video').length + (have.videos || 0);
  const add = (list) => {
    const next = [...files];
    for (const f of [...list]) {
      const kind = kindOfFile(f);
      if (!kind) { onError?.(`"${f.name}": photos (JPG, PNG, WEBP) or a video (MP4, MOV, WEBM) only.`); continue; }
      if (kind === 'photo' && f.size > STEP_MEDIA.photoMB * 1024 * 1024) { onError?.(`"${f.name}" is ${fmtSize(f.size)}: a photo can be up to ${STEP_MEDIA.photoMB} MB.`); continue; }
      if (kind === 'video' && f.size > STEP_MEDIA.videoMB * 1024 * 1024) { onError?.(`"${f.name}" is ${fmtSize(f.size)}: a video can be up to ${STEP_MEDIA.videoMB} MB (about a minute).`); continue; }
      const p = next.filter((x) => kindOfFile(x) === 'photo').length + (have.photos || 0);
      const v = next.filter((x) => kindOfFile(x) === 'video').length + (have.videos || 0);
      if (kind === 'photo' && p >= STEP_MEDIA.maxPhotos) { onError?.(`Up to ${STEP_MEDIA.maxPhotos} photos.`); continue; }
      if (kind === 'video' && v >= STEP_MEDIA.maxVideos) { onError?.(`Up to ${STEP_MEDIA.maxVideos} video.`); continue; }
      next.push(f);
    }
    onChange(next);
  };
  const pick = (e) => { add(e.target.files || []); e.target.value = ''; };
  const btn = 'inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-40';

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-slate-500">{label} <span className="text-slate-400">· up to {STEP_MEDIA.maxPhotos} photos and {STEP_MEDIA.maxVideos} video</span></p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={btn} disabled={photos >= STEP_MEDIA.maxPhotos} onClick={() => photoIn.current?.click()}><Camera className="h-3.5 w-3.5" /> Take photo</button>
        <button type="button" className={btn} disabled={videos >= STEP_MEDIA.maxVideos} onClick={() => videoIn.current?.click()}><Video className="h-3.5 w-3.5" /> Record video</button>
        <button type="button" className={btn} disabled={photos >= STEP_MEDIA.maxPhotos && videos >= STEP_MEDIA.maxVideos} onClick={() => anyIn.current?.click()}><ImagePlus className="h-3.5 w-3.5" /> Choose files</button>
        <input ref={photoIn} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} />
        <input ref={videoIn} type="file" accept="video/*" capture="environment" className="hidden" onChange={pick} />
        <input ref={anyIn} type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple className="hidden" onChange={pick} />
      </div>
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="relative h-16 w-16 rounded-md overflow-hidden border border-slate-200 bg-slate-50" title={`${f.name} · ${fmtSize(f.size)}`}>
              {previews[i]
                ? <img src={previews[i]} alt={f.name} className="h-full w-full object-cover" />
                : <div className="h-full w-full flex flex-col items-center justify-center text-slate-500"><Film className="h-5 w-5" /><span className="text-[9px] mt-0.5">{fmtSize(f.size)}</span></div>}
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} title="Remove"
                className="absolute top-0.5 right-0.5 h-5 w-5 rounded-full bg-white/90 text-slate-600 hover:text-red-600 flex items-center justify-center">
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
