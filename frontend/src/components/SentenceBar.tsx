// Floating paper sentence bar ("Just type it") with live autocomplete and 3 closest fixes
import React, { useMemo, useState } from 'react';
import { getAutocompleteOptions, parseSentence } from '../engine/sentenceParser';
import type { Beat, RulesBundle, Scene } from '../engine';
import { STRINGS } from '../i18n/strings';
import { CloseIcon } from './Icons';

interface SentenceBarProps {
  scene: Scene;
  rules: RulesBundle;
  onAddBeats: (beats: Beat[]) => void;
  onClose: () => void;
}

export const SentenceBar: React.FC<SentenceBarProps> = ({
  scene,
  rules,
  onAddBeats,
  onClose,
}) => {
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  const completions = useMemo(
    () => getAutocompleteOptions(text, scene, rules),
    [text, scene, rules]
  );

  const trySubmit = (line: string) => {
    const res = parseSentence(line, scene, rules);
    if (res.ok) {
      onAddBeats(res.beats);
      setText('');
      setErrorMsg(null);
      setSuggestions([]);
    } else {
      setErrorMsg(res.message);
      setSuggestions(res.suggestions);
    }
  };

  return (
    <div className="sentence-bar-wrap" role="dialog" aria-label={STRINGS.addAction}>
      <form
        className="sentence-form"
        onSubmit={(e) => {
          e.preventDefault();
          trySubmit(text);
        }}
      >
        <input
          type="text"
          autoFocus
          className="sentence-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (errorMsg) {
              setErrorMsg(null);
              setSuggestions([]);
            }
          }}
          placeholder={STRINGS.typePromptPlaceholder}
          aria-label={STRINGS.typePromptPlaceholder}
        />
        <button type="submit" className="btn-paper btn-blue">
          Add
        </button>
        <button type="button" className="btn-paper" onClick={onClose} aria-label={STRINGS.close}>
          <CloseIcon size={16} />
        </button>
      </form>

      {errorMsg && (
        <div className="sentence-error">
          <div className="sentence-error-msg">{errorMsg} {STRINGS.didYouMean}</div>
          <div className="sentence-chips">
            {suggestions.map((s) => (
              <button key={s} type="button" className="chip-paper" onClick={() => trySubmit(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {!errorMsg && completions.length > 0 && (
        <div className="sentence-chips">
          {completions.map((c) => (
            <button key={c} type="button" className="chip-paper" onClick={() => trySubmit(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
