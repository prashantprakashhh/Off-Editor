// Opening night curtain reveal playing the finished video right on the stage
import React from 'react';
import { STRINGS } from '../i18n/strings';
import { CloseIcon, SparkleIcon } from './Icons';

interface OpeningNightOverlayProps {
  url: string;
  filename: string;
  format: 'mp4' | 'gif';
  onClose: () => void;
}

export const OpeningNightOverlay: React.FC<OpeningNightOverlayProps> = ({
  url,
  filename,
  format,
  onClose,
}) => {
  return (
    <div className="opening-night" role="dialog" aria-label={STRINGS.openingNightTitle}>
      <div className="curtain curtain-left" aria-hidden="true" />
      <div className="curtain curtain-right" aria-hidden="true" />

      <div className="opening-night-card">
        <div className="opening-night-head">
          <div className="opening-night-title">
            <SparkleIcon size={22} />
            <span>{STRINGS.openingNightTitle}</span>
          </div>
          <button type="button" className="btn-paper" onClick={onClose} aria-label={STRINGS.close}>
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="opening-night-screen">
          {format === 'gif' ? (
            <img src={url} alt={filename} className="opening-night-media" />
          ) : (
            <video src={url} controls autoPlay loop className="opening-night-media" />
          )}
        </div>

        <div className="opening-night-actions">
          <a href={url} download={filename} className="btn-paper btn-coral">
            {STRINGS.saveVideo}
          </a>
          <a href={url} target="_blank" rel="noreferrer" className="btn-paper">
            {STRINGS.showInFolder}
          </a>
        </div>
      </div>
    </div>
  );
};
