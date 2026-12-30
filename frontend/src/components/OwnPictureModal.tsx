// Add your own picture modal: drop/pick image, choose Someone / Something / A place,
// auto-guess animation strip frame count with + and - buttons (zero number boxes)
import React, { useEffect, useState } from 'react';
import { STRINGS } from '../i18n/strings';
import { CloseIcon, MinusIcon, PlusIcon, UploadIcon } from './Icons';

interface OwnPictureModalProps {
  onUploaded: () => Promise<void>;
  onClose: () => void;
}

type PictureKind = 'Character' | 'Prop' | 'Setting';

export const OwnPictureModal: React.FC<OwnPictureModalProps> = ({ onUploaded, onClose }) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<PictureKind>('Character');
  const [frames, setFrames] = useState(1);
  const [animIdx, setAnimIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (f: File) => {
    setFile(f);
    setError(null);
    if (!label) {
      setLabel(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const url = URL.createObjectURL(f);
    setPreviewUrl(url);
    const img = new Image();
    img.onload = () => {
      // Guess frame count for horizontal strips (e.g. width >> height)
      const ratio = img.width / Math.max(1, img.height);
      const guessed = ratio >= 2.2 ? Math.min(16, Math.max(2, Math.round(ratio))) : 1;
      setFrames(guessed);
    };
    img.src = url;
  };

  useEffect(() => {
    if (frames <= 1) return;
    const id = window.setInterval(() => setAnimIdx((n) => (n + 1) % frames), 160);
    return () => window.clearInterval(id);
  }, [frames]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !label.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('label', label.trim());
      fd.append('category', kind);
      fd.append('frameCount', String(frames));
      const res = await fetch('/api/assets/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Could not add that picture.');
      await onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : STRINGS.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-label={STRINGS.addPictureTitle}>
      <form className="paper-modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2>{STRINGS.addPictureTitle}</h2>
          <button type="button" className="btn-paper" onClick={onClose} aria-label={STRINGS.close}>
            <CloseIcon size={16} />
          </button>
        </div>

        <label
          className="drop-zone-paper"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
        >
          {previewUrl ? (
            <div className="picture-preview-stage">
              <div
                className="picture-strip-window"
                style={{
                  backgroundImage: `url(${previewUrl})`,
                  backgroundSize: `${frames * 100}% 100%`,
                  backgroundPosition: `${frames > 1 ? (animIdx / (frames - 1)) * 100 : 0}% 0%`,
                }}
              />
            </div>
          ) : (
            <div className="drop-zone-empty">
              <UploadIcon size={28} />
              <span>{STRINGS.addPicturePrompt}</span>
            </div>
          )}
          <input
            type="file"
            accept="image/png,image/webp,image/jpeg"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </label>

        <input
          type="text"
          className="modal-text-input"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={STRINGS.addPictureNamePlaceholder}
          required
        />

        <div className="kind-picker">
          {(
            [
              ['Character', STRINGS.kindSomeone],
              ['Prop', STRINGS.kindSomething],
              ['Setting', STRINGS.kindPlace],
            ] as Array<[PictureKind, string]>
          ).map(([k, text]) => (
            <button
              key={k}
              type="button"
              className={`chip-paper ${kind === k ? 'active' : ''}`}
              onClick={() => setKind(k)}
            >
              {text}
            </button>
          ))}
        </div>

        {previewUrl && kind !== 'Setting' && (
          <div className="strip-stepper">
            <span>{STRINGS.stripFramesLabel}: <strong>{frames}</strong></span>
            <div className="stepper-btns">
              <button
                type="button"
                className="btn-paper"
                aria-label="Fewer pictures in strip"
                onClick={() => setFrames((n) => Math.max(1, n - 1))}
              >
                <MinusIcon size={16} />
              </button>
              <button
                type="button"
                className="btn-paper"
                aria-label="More pictures in strip"
                onClick={() => setFrames((n) => Math.min(32, n + 1))}
              >
                <PlusIcon size={16} />
              </button>
            </div>
          </div>
        )}

        {error && <div className="modal-error">{error}</div>}

        <button type="submit" className="btn-paper btn-coral" disabled={!file || !label.trim() || busy}>
          {busy ? 'Adding...' : STRINGS.addToToyBox}
        </button>
      </form>
    </div>
  );
};
