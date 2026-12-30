// Story ribbon: readable sentence cards with tiny live thumbnails, drag-to-reorder,
// stretch-to-lengthen, stack-together toggle, playback bead, and + prompt button
import React, { useEffect, useRef, useState } from 'react';
import { beatToSentence, draw, evaluate } from '../engine';
import type {
  AssetImageMap,
  Beat,
  Canvas2DLike,
  CompiledStory,
  RulesBundle,
  Scene,
} from '../engine';
import { STRINGS } from '../i18n/strings';
import {
  MicIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  StackIcon,
  TrashIcon,
} from './Icons';

interface CardThumbProps {
  story: CompiledStory;
  time: number;
  assets: AssetImageMap;
}

const CardThumb: React.FC<CardThumbProps> = ({ story, time, assets }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const frame = evaluate(story, time);
    draw(ctx as unknown as Canvas2DLike, frame, assets, canvas.width, canvas.height);
  }, [story, time, assets]);
  return <canvas ref={ref} width={96} height={54} className="ribbon-thumb" aria-hidden="true" />;
};

interface StoryRibbonProps {
  scene: Scene;
  story: CompiledStory | null;
  rules: RulesBundle | null;
  assets: AssetImageMap;
  isPlaying: boolean;
  currentTime: number;
  selectedBeatId: string | null;
  onTogglePlay: () => void;
  onScrub: (time: number) => void;
  onSelectBeat: (beat: Beat | null) => void;
  onReorderBeats: (fromIdx: number, toIdx: number) => void;
  onToggleStack: (beatId: string) => void;
  onResizeBeat: (beatId: string, newSeconds: number) => void;
  onRemoveBeat: (beatId: string) => void;
  onOpenTypePrompt: () => void;
  onRecordBeatAudio?: (beat: Beat) => void;
}

export const StoryRibbon: React.FC<StoryRibbonProps> = ({
  scene,
  story,
  rules,
  assets,
  isPlaying,
  currentTime,
  selectedBeatId,
  onTogglePlay,
  onScrub,
  onSelectBeat,
  onReorderBeats,
  onToggleStack,
  onResizeBeat,
  onRemoveBeat,
  onOpenTypePrompt,
  onRecordBeatAudio,
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const resizeRef = useRef<{ beatId: string; startX: number; startSec: number } | null>(null);

  const compiledScene = story?.scenes.find((s) => s.sceneId === scene.id);
  const totalDur = story?.totalDuration ?? 1;
  const beadPercent = Math.max(0, Math.min(100, (currentTime / Math.max(0.1, totalDur)) * 100));

  // Compute approximate midpoint time for each beat's thumbnail
  const beatTimes = new Map<string, { start: number; end: number }>();
  if (compiledScene) {
    for (const segs of Object.values(compiledScene.bodyTracks)) {
      for (const seg of segs) {
        if (!beatTimes.has(seg.beatId)) {
          beatTimes.set(seg.beatId, {
            start: compiledScene.startTime + seg.startTime,
            end: compiledScene.startTime + seg.endTime,
          });
        }
      }
    }
    for (const segs of Object.values(compiledScene.mouthTracks)) {
      for (const seg of segs) {
        beatTimes.set(seg.beatId, {
          start: compiledScene.startTime + seg.startTime,
          end: compiledScene.startTime + seg.endTime,
        });
      }
    }
  }

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const r = resizeRef.current;
      if (!r) return;
      const dx = e.clientX - r.startX;
      const nextSec = Math.max(0.6, Math.min(15, Number((r.startSec + dx / 45).toFixed(1))));
      onResizeBeat(r.beatId, nextSec);
    };
    const onUp = () => {
      resizeRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [onResizeBeat]);

  return (
    <section className="story-ribbon" aria-label="Story strip">
      <button
        type="button"
        className="btn-paper btn-blue ribbon-play-btn"
        onClick={onTogglePlay}
        aria-label={isPlaying ? STRINGS.pause : STRINGS.play}
      >
        {isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>

      <div className="ribbon-track-wrap">
        <div
          className="ribbon-string"
          role="slider"
          aria-label="Story playback position"
          aria-valuemin={0}
          aria-valuemax={Number(totalDur.toFixed(1))}
          aria-valuenow={Number(currentTime.toFixed(1))}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onScrub(ratio * totalDur);
          }}
        >
          <div className="ribbon-string-fill" style={{ width: `${beadPercent}%` }} />
          <div className="ribbon-bead" style={{ left: `${beadPercent}%` }} />
        </div>

        <div className="ribbon-cards" role="list">
          {scene.beats.map((beat, idx) => {
            const sentence = rules ? beatToSentence(beat, scene, rules) : beat.do;
            const span = beatTimes.get(beat.id);
            const midTime = span ? (span.start + span.end) / 2 : 0;
            const cardDur = span ? Math.max(0.8, span.end - span.start) : beat.seconds ?? 2;
            const isSelected = selectedBeatId === beat.id;
            const isStacked = beat.with === 'previous' && idx > 0;
            const isActiveNow = span ? currentTime >= span.start && currentTime <= span.end : false;

            return (
              <div
                key={beat.id}
                role="listitem"
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropIdx(idx);
                }}
                onDragEnd={() => {
                  if (dragIdx !== null && dropIdx !== null && dragIdx !== dropIdx) {
                    onReorderBeats(dragIdx, dropIdx);
                  }
                  setDragIdx(null);
                  setDropIdx(null);
                }}
                onClick={() => {
                  onSelectBeat(beat);
                  if (span) onScrub(span.start + 0.05);
                }}
                className={`story-card ${isSelected ? 'selected' : ''} ${isStacked ? 'stacked' : ''} ${isActiveNow ? 'playing-now' : ''} ${dropIdx === idx ? 'drop-target' : ''}`}
                style={{ minWidth: `${Math.min(270, Math.max(155, Math.round(cardDur * 62)))}px` }}
              >
                {story && <CardThumb story={story} time={midTime} assets={assets} />}
                <div className="story-card-body">
                  <div className="story-card-text">{sentence}</div>
                  {beat.audio && (
                    <div className="card-waveform" aria-label="Voice recording attached">
                      {Array.from({ length: 14 }).map((_, i) => (
                        <span
                          key={i}
                          style={{ height: `${25 + ((i * 37 + 13) % 70)}%` }}
                        />
                      ))}
                    </div>
                  )}
                  <div className="story-card-actions">
                    {idx > 0 && (
                      <button
                        type="button"
                        className="card-mini-btn"
                        title={isStacked ? STRINGS.unstackCard : STRINGS.stackWithPrevious}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStack(beat.id);
                        }}
                      >
                        <StackIcon size={13} />
                        <span>{isStacked ? 'Together' : 'After'}</span>
                      </button>
                    )}
                    {beat.do === 'say' && onRecordBeatAudio && (
                      <button
                        type="button"
                        className="card-mini-btn"
                        title={STRINGS.recordVoice}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRecordBeatAudio(beat);
                        }}
                      >
                        <MicIcon size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="card-mini-btn card-mini-del"
                      title={STRINGS.removeCard}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveBeat(beat.id);
                      }}
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                </div>
                <div
                  className="card-stretch-handle"
                  title="Drag to make longer or shorter"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    resizeRef.current = { beatId: beat.id, startX: e.clientX, startSec: cardDur };
                  }}
                />
              </div>
            );
          })}

          <button
            type="button"
            className="btn-paper ribbon-add-btn"
            onClick={onOpenTypePrompt}
            aria-label={STRINGS.addAction}
            title={STRINGS.addAction}
          >
            <PlusIcon size={22} />
          </button>
        </div>
      </div>
    </section>
  );
};
