// Procedural Web Audio music loops and soft paper UI sounds (off by default)

export interface MusicTrackOption {
  id: string;
  label: string;
  tempoBpm: number;
  notes: number[];
}

export const MUSIC_TRACKS: MusicTrackOption[] = [
  {
    id: 'pizzicato',
    label: 'Playful Pizzicato',
    tempoBpm: 120,
    notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46],
  },
  {
    id: 'marimba',
    label: 'Sunny Marimba',
    tempoBpm: 108,
    notes: [440.0, 554.37, 659.25, 880.0, 659.25, 554.37, 493.88, 587.33],
  },
  {
    id: 'waltz',
    label: 'Cozy Waltz',
    tempoBpm: 96,
    notes: [392.0, 493.88, 587.33, 523.25, 659.25, 587.33],
  },
  {
    id: 'tiptoe',
    label: 'Mystery Tiptoe',
    tempoBpm: 112,
    notes: [329.63, 349.23, 392.0, 440.0, 392.0, 349.23, 329.63, 293.66],
  },
];

let sharedCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) sharedCtx = new Ctx();
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

// Soft paper rustle when dropping items or turning pages (only played when enabled)
export function playPaperPop(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(460, now + 0.08);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

export function playPaperRustle(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const bufferSize = Math.floor(ctx.sampleRate * 0.09);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI) * 0.15;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  src.connect(filter);
  filter.connect(ctx.destination);
  src.start();
}

// Render a procedural music loop to a 16-bit PCM WAV Blob for MP4 export mixing
export function renderMusicToWavBlob(trackId: string, durationSec: number): Blob | null {
  const track = MUSIC_TRACKS.find((t) => t.id === trackId);
  if (!track) return null;
  const sampleRate = 16000;
  const totalSamples = Math.max(1, Math.floor(durationSec * sampleRate));
  const stepSec = 60 / track.tempoBpm / 2;
  const pcm = new Int16Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.floor(t / stepSec);
    const localT = t - stepIdx * stepSec;
    const freq = track.notes[stepIdx % track.notes.length];
    const env = Math.exp(-localT * 9.5);
    const val = Math.sin(2 * Math.PI * freq * t) * 0.35 * env + Math.sin(2 * Math.PI * (freq / 2) * t) * 0.12 * env;
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(val * 24000)));
  }

  const headerSize = 44;
  const dataSize = pcm.length * 2;
  const buf = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  for (let i = 0; i < pcm.length; i++) {
    view.setInt16(44 + i * 2, pcm[i], true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
