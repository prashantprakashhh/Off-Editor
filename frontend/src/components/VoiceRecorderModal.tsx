// Voice recorder and speech bubble style modal for a spoken line card
import React, { useRef, useState } from 'react';
import type { Beat, BeatAudio, BubbleStyle } from '../engine';
import { STRINGS } from '../i18n/strings';
import { CloseIcon, MicIcon, UploadIcon } from './Icons';

const BUBBLE_STYLES: Array<{ id: BubbleStyle; label: string }> = [
  { id: 'paper', label: 'Paper' },
  { id: 'shout', label: 'Shout' },
  { id: 'thought', label: 'Thought' },
  { id: 'whisper', label: 'Whisper' },
  { id: 'comic', label: 'Comic' },
  { id: 'ribbon', label: 'Ribbon' },
  { id: 'stamp', label: 'Stamp' },
  { id: 'poster', label: 'Poster' },
];

interface VoiceRecorderModalProps {
  beat: Beat;
  actorName: string;
  onUpdateBeat: (patch: Partial<Beat>) => void;
  onClose: () => void;
}

export const VoiceRecorderModal: React.FC<VoiceRecorderModalProps> = ({
  beat,
  actorName,
  onUpdateBeat,
  onClose,
}) => {
  const [text, setText] = useState(beat.text ?? '');
  const [bubbleStyle, setBubbleStyle] = useState<BubbleStyle>(beat.bubbleStyle ?? 'paper');
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const uploadBlob = async (blob: Blob, filename: string) => {
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', blob, filename);
      const res = await fetch('/api/audio/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not use that sound file.');
      }
      const audio: BeatAudio = {
        filename: data.filename,
        duration: data.duration,
        cues: data.lipSyncCues || [],
        volume: 1.0,
      };
      onUpdateBeat({ audio, seconds: data.duration });
    } catch (err) {
      setError(err instanceof Error ? err.message : STRINGS.errorGeneric);
    } finally {
      setUploading(false);
    }
  };

  // Only requests microphone permission when user explicitly clicks Record
  const toggleRecord = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        uploadBlob(blob, 'recording.webm');
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError('Microphone access was not allowed. You can pick a sound file instead.');
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-label={`${actorName} voice and bubble`}>
      <div className="paper-modal">
        <div className="modal-header">
          <h2>{actorName} says...</h2>
          <button type="button" className="btn-paper" onClick={onClose} aria-label={STRINGS.close}>
            <CloseIcon size={16} />
          </button>
        </div>

        <input
          type="text"
          className="modal-text-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onUpdateBeat({ text: e.target.value });
          }}
          placeholder={STRINGS.sayPlaceholder}
        />

        <div className="modal-section-label">Speech bubble style</div>
        <div className="bubble-style-grid">
          {BUBBLE_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`chip-paper ${bubbleStyle === st.id ? 'active' : ''}`}
              onClick={() => {
                setBubbleStyle(st.id);
                onUpdateBeat({ bubbleStyle: st.id });
              }}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="modal-section-label">Voice</div>
        <div className="voice-controls">
          <button
            type="button"
            className={`btn-paper ${recording ? 'btn-coral' : 'btn-blue'}`}
            onClick={toggleRecord}
            disabled={uploading}
          >
            <MicIcon size={18} />
            <span>{recording ? STRINGS.stopRecording : STRINGS.recordVoice}</span>
          </button>

          <label className="btn-paper">
            <UploadIcon size={18} />
            <span>{STRINGS.uploadVoice}</span>
            <input
              type="file"
              accept=".wav,.mp3,.ogg,.m4a,.webm"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadBlob(f, f.name);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {uploading && <div className="modal-note">Listening to your recording...</div>}
        {beat.audio && !uploading && (
          <div className="modal-note">Voice attached ({beat.audio.duration.toFixed(1)}s).</div>
        )}
        {error && <div className="modal-error">{error}</div>}
      </div>
    </div>
  );
};
