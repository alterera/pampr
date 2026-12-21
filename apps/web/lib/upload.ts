import type { AdminFile, UploadTicket } from '@pampr/contracts';
import { ApiError, type ApiOptions } from './api';

type Call = <T>(path: string, opts?: ApiOptions) => Promise<T>;

/** What our own server takes. Bigger videos can only go straight to storage. */
const THROUGH_SERVER = 50 * 1024 * 1024;

const formWith = (file: Blob, name = 'file') => {
  const form = new FormData();
  form.append('file', file, name);
  return form;
};

/** An early moment of the video as a picture, and how long it is. */
async function still(file: File): Promise<{ picture: Blob; seconds: number }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const next = (event: string) =>
    new Promise<void>((done, fail) => {
      video.addEventListener(event, () => done(), { once: true });
      video.addEventListener('error', () => fail(new Error()), { once: true });
      setTimeout(() => fail(new Error()), 20_000);
    });
  try {
    const ready = next('loadeddata');
    video.src = url;
    await ready;
    const seeked = next('seeked');
    video.currentTime = Math.min(1, video.duration / 2 || 0);
    await seeked;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
    if (!picture) throw new Error();
    return { picture, seconds: Number.isFinite(video.duration) ? video.duration : 0 };
  } catch {
    throw new ApiError('VIDEO_UNREADABLE', 'This browser can’t play the video. Save it as an MP4 with H.264 and try again.', 0);
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** fetch can't say how far an upload is, so this uses the older way. */
function put(url: string, file: File, onProgress: (share: number) => void) {
  return new Promise<boolean>((done) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => done(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => done(false);
    xhr.send(file);
  });
}

/** Puts a picture or video in storage and gives back what the admin forms save. */
export async function uploadFile(call: Call, file: File, onProgress: (share: number) => void): Promise<AdminFile> {
  if (!file.type.startsWith('video/')) return call<AdminFile>('/admin/files', { form: formWith(file, file.name) });

  const { picture, seconds } = await still(file);
  const ticket = await call<UploadTicket>('/admin/files/start', { body: { type: file.type, size: file.size } });
  let { id } = ticket;
  if (!(await put(ticket.url, file, onProgress))) {
    if (file.size > THROUGH_SERVER)
      throw new ApiError('UPLOAD_FAILED', 'Storage didn’t take the video. Check the connection. If it keeps failing, the storage bucket has to allow uploads from this website first.', 0);
    ({ id } = await call<{ id: string }>('/admin/files', { form: formWith(file, file.name) }));
  }
  onProgress(1);
  const form = formWith(picture, 'still.jpg');
  form.append('seconds', String(Math.round(seconds)));
  return call<AdminFile>(`/admin/files/${id}/finish`, { form });
}
