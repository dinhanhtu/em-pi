// Records the microphone and returns a 16 kHz mono 16-bit WAV, the one format the server's speech recogniser takes.
// The browser records in whatever it likes (WebM, MP4); decoding and resampling happen here so the server needs no ffmpeg.

import { RATE, encodeWav } from "./wav.ts";

export const MAX_SECONDS = 110; // under the server's 120 s cap

async function toWav(clip: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await clip.arrayBuffer());
    // Rendering through an offline context at 16 kHz resamples and mixes the channels down to one.
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start();
    return encodeWav((await offline.startRendering()).getChannelData(0));
  } finally {
    void ctx.close();
  }
}

export const canRecord = (): boolean => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export interface Recording {
  /** Ends the recording and resolves with the clip as WAV. */
  finish: () => Promise<Blob>;
  /** Throws the clip away. */
  cancel: () => void;
}

/** Words for a microphone failure that a person can act on. */
export function micError(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone blocked. Allow it for this site (in the app: Android Settings, Apps, em-pi, Permissions).";
  if (name === "NotFoundError") return "No microphone found.";
  return err instanceof Error && err.message ? err.message : "Could not record.";
}

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const release = () => stream.getTracks().forEach((t) => t.stop());
  const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((done) => (rec.onstop = () => done()));
  rec.start();
  return {
    finish: async () => {
      if (rec.state !== "inactive") rec.stop();
      await stopped;
      release();
      if (chunks.length === 0) throw new Error("Nothing was recorded.");
      return toWav(new Blob(chunks, { type: rec.mimeType }));
    },
    cancel: () => {
      rec.ondataavailable = null;
      if (rec.state !== "inactive") rec.stop();
      release();
    },
  };
}
