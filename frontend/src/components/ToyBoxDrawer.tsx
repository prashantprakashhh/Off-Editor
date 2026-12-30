// Sliding paper toy box drawer with People, Things, Places, Stories, Your pictures, and Packs
import React, { useState } from 'react';
import type { ActorAssetRule, Project, RulesBundle, SettingRule } from '../engine';
import { STRINGS } from '../i18n/strings';
import { CloseIcon, PackIcon, ToyBoxIcon, UploadIcon } from './Icons';

export type ToyBoxTab = 'people' | 'things' | 'places' | 'stories' | 'pictures' | 'packs';

interface ToyBoxDrawerProps {
  open: boolean;
  rules: RulesBundle | null;
  activeSettingId: string;
  templates?: Array<{ id: string; title: string; tagline: string; project: Project }>;
  onToggle: () => void;
  onAddActor: (asset: ActorAssetRule) => void;
  onSelectSetting: (setting: SettingRule) => void;
  onApplyTemplate?: (project: Project) => void;
  onOpenPictureModal?: () => void;
  onSavePack?: () => void;
  onOpenPackFile?: (file: File) => void;
}

export const ToyBoxDrawer: React.FC<ToyBoxDrawerProps> = ({
  open,
  rules,
  activeSettingId,
  templates = [],
  onToggle,
  onAddActor,
  onSelectSetting,
  onApplyTemplate,
  onOpenPictureModal,
  onSavePack,
  onOpenPackFile,
}) => {
  const [tab, setTab] = useState<ToyBoxTab>('people');

  return (
    <div className={`toybox-shell ${open ? 'open' : ''}`}>
      <button
        type="button"
        className="toybox-handle"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={STRINGS.toyBox}
      >
        <ToyBoxIcon size={18} />
        <span>{STRINGS.toyBox}</span>
      </button>

      {open && (
        <div className="toybox-tray" role="region" aria-label={STRINGS.toyBox}>
          <div className="toybox-tabs">
            <button type="button" className={`toybox-tab ${tab === 'people' ? 'active' : ''}`} onClick={() => setTab('people')}>
              {STRINGS.people}
            </button>
            <button type="button" className={`toybox-tab ${tab === 'things' ? 'active' : ''}`} onClick={() => setTab('things')}>
              {STRINGS.things}
            </button>
            <button type="button" className={`toybox-tab ${tab === 'places' ? 'active' : ''}`} onClick={() => setTab('places')}>
              {STRINGS.places}
            </button>
            {templates.length > 0 && (
              <button type="button" className={`toybox-tab ${tab === 'stories' ? 'active' : ''}`} onClick={() => setTab('stories')}>
                {STRINGS.stories}
              </button>
            )}
            {onOpenPictureModal && (
              <button type="button" className={`toybox-tab ${tab === 'pictures' ? 'active' : ''}`} onClick={() => setTab('pictures')}>
                {STRINGS.ownPictures}
              </button>
            )}
            {onSavePack && (
              <button type="button" className={`toybox-tab ${tab === 'packs' ? 'active' : ''}`} onClick={() => setTab('packs')}>
                {STRINGS.packs}
              </button>
            )}
            <button type="button" className="toybox-close" onClick={onToggle} aria-label={STRINGS.close}>
              <CloseIcon size={16} />
            </button>
          </div>

          <div className="toybox-grid">
            {tab === 'people' &&
              rules?.characters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-sg-actor', JSON.stringify(ch));
                  }}
                  onClick={() => onAddActor(ch)}
                  className="toy-tile"
                >
                  <span
                    className="toy-swatch"
                    style={{ background: ch.primaryColor, borderColor: ch.accentColor }}
                  />
                  <span className="toy-label">{ch.label}</span>
                </button>
              ))}

            {tab === 'things' &&
              rules?.props.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-sg-actor', JSON.stringify(pr));
                  }}
                  onClick={() => onAddActor(pr)}
                  className="toy-tile"
                >
                  <span
                    className="toy-swatch"
                    style={{ background: pr.primaryColor, borderColor: pr.accentColor }}
                  />
                  <span className="toy-label">{pr.label}</span>
                </button>
              ))}

            {tab === 'places' &&
              rules?.settings.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectSetting(st)}
                  className={`toy-tile ${activeSettingId === st.id ? 'active' : ''}`}
                >
                  <span
                    className="toy-swatch"
                    style={{
                      background: `linear-gradient(180deg, ${st.wallColor} 55%, ${st.floorColor} 55%)`,
                    }}
                  />
                  <span className="toy-label">{st.label}</span>
                </button>
              ))}

            {tab === 'stories' &&
              templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApplyTemplate?.(tpl.project)}
                  className="toy-tile toy-tile-wide"
                >
                  <span className="toy-label">{tpl.title}</span>
                  <span className="toy-sub">{tpl.tagline}</span>
                </button>
              ))}

            {tab === 'pictures' && onOpenPictureModal && (
              <button type="button" className="toy-tile toy-tile-wide" onClick={onOpenPictureModal}>
                <UploadIcon size={20} />
                <span className="toy-label">{STRINGS.addPictureTitle}</span>
                <span className="toy-sub">{STRINGS.addPicturePrompt}</span>
              </button>
            )}

            {tab === 'packs' && (
              <div className="toybox-pack-row">
                {onSavePack && (
                  <button type="button" className="btn-paper btn-blue" onClick={onSavePack}>
                    <PackIcon size={18} />
                    <span>{STRINGS.savePack}</span>
                  </button>
                )}
                {onOpenPackFile && (
                  <label className="btn-paper">
                    <UploadIcon size={18} />
                    <span>{STRINGS.openPack}</span>
                    <input
                      type="file"
                      accept=".json,.sgpack.json"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onOpenPackFile(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
