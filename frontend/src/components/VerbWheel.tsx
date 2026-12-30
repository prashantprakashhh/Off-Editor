// Radial verb wheel opening around a tapped character on stage
import React, { useState } from 'react';
import type { VerbWheelOption } from '../engine';
import { STRINGS } from '../i18n/strings';
import { CloseIcon } from './Icons';

interface VerbWheelProps {
  actorName: string;
  screenX: number;
  screenY: number;
  options: VerbWheelOption[];
  onHoverOption: (opt: VerbWheelOption | null) => void;
  onSelectOption: (opt: VerbWheelOption, spokenText?: string) => void;
  onClose: () => void;
}

export const VerbWheel: React.FC<VerbWheelProps> = ({
  actorName,
  screenX,
  screenY,
  options,
  onHoverOption,
  onSelectOption,
  onClose,
}) => {
  const [sayingOpt, setSayingOpt] = useState<VerbWheelOption | null>(null);
  const [speechText, setSpeechText] = useState('');

  const radius = 112;
  const count = Math.max(1, options.length);

  const handleSaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sayingOpt || !speechText.trim()) return;
    onSelectOption(sayingOpt, speechText.trim());
    setSpeechText('');
    setSayingOpt(null);
  };

  return (
    <div
      className="verb-wheel-layer"
      style={{ left: `${screenX}%`, top: `${screenY}%` }}
      role="dialog"
      aria-label={`Things ${actorName} can do`}
    >
      <div className="verb-wheel-hub">
        <span className="verb-wheel-name">{actorName}</span>
        <button
          type="button"
          className="verb-wheel-close"
          onClick={onClose}
          aria-label={STRINGS.close}
        >
          <CloseIcon size={14} />
        </button>
      </div>

      {!sayingOpt ? (
        options.map((opt, idx) => {
          const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
          const dx = Math.round(Math.cos(angle) * radius);
          const dy = Math.round(Math.sin(angle) * radius * 0.82);
          return (
            <button
              key={opt.id}
              type="button"
              className={`verb-tab ${opt.priority === 1 ? 'verb-tab-context' : ''}`}
              style={{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))` }}
              onMouseEnter={() => onHoverOption(opt)}
              onMouseLeave={() => onHoverOption(null)}
              onFocus={() => onHoverOption(opt)}
              onBlur={() => onHoverOption(null)}
              onClick={() => {
                onHoverOption(null);
                if (opt.requiresText) {
                  setSayingOpt(opt);
                } else {
                  onSelectOption(opt);
                }
              }}
            >
              {opt.label}
            </button>
          );
        })
      ) : (
        <form className="verb-say-popover" onSubmit={handleSaySubmit}>
          <input
            type="text"
            autoFocus
            value={speechText}
            onChange={(e) => setSpeechText(e.target.value)}
            placeholder={STRINGS.sayPlaceholder}
            aria-label={STRINGS.sayPlaceholder}
          />
          <button type="submit" className="btn-paper btn-blue">
            {STRINGS.addSpeech}
          </button>
        </form>
      )}
    </div>
  );
};
