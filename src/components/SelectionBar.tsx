import React, { useState } from 'react';
import {
  BookOpen,
  CheckCheck,
  Clock,
  Languages,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ActionKind,
  RephraseTone,
  SelectionState,
  TenseTarget,
} from '../types';

interface SelectionBarProps {
  selection: SelectionState | null;
  loading: boolean;
  onRunAction: (
    action: ActionKind,
    opts?: { tone?: RephraseTone; tense?: TenseTarget; customPrompt?: string }
  ) => void;
  onClearSelection: () => void;
}

const TONE_ITEMS: { id: RephraseTone; label: string }[] = [
  { id: 'academic', label: 'Academic' },
  { id: 'concise', label: 'Concise' },
  { id: 'clear', label: 'Clearer' },
  { id: 'formal', label: 'Formal' },
  { id: 'expand', label: 'Expand' },
];

const TENSE_ITEMS: { id: TenseTarget; label: string }[] = [
  { id: 'past', label: 'Past' },
  { id: 'present', label: 'Present' },
  { id: 'future', label: 'Future' },
  { id: 'passive', label: 'Passive' },
  { id: 'active', label: 'Active' },
];

export const SelectionBar: React.FC<SelectionBarProps> = ({
  selection,
  loading,
  onRunAction,
  onClearSelection,
}) => {
  const [openMenu, setOpenMenu] = useState<'rephrase' | 'tense' | 'custom' | null>(null);
  const [customText, setCustomText] = useState('');

  if (!selection) return null;

  const snippet =
    selection.text.length > 52
      ? `${selection.text.slice(0, 52).trim()}...`
      : selection.text;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customText.trim() || loading) return;
    onRunAction('custom', { customPrompt: customText.trim() });
    setOpenMenu(null);
  };

  return (
    <div className="selection-dock-wrap" role="region" aria-label="Selection actions">
      <div className="selection-dock">
        <div className="selection-dock-top">
          <div className="selection-pill-meta">
            <span className="selection-badge">
              {selection.isSingleWord ? 'Word' : 'Selection'}
            </span>
            <span className="selection-snippet" dir="auto">
              "{snippet}"
            </span>
          </div>

          <button
            type="button"
            className="icon-btn subtle"
            onClick={() => {
              setOpenMenu(null);
              onClearSelection();
            }}
            aria-label="Clear selection"
          >
            <X size={15} />
          </button>
        </div>

        <div className="selection-actions-row">
          {selection.isSingleWord && (
            <button
              type="button"
              className="action-chip primary"
              disabled={loading}
              onClick={() => {
                setOpenMenu(null);
                onRunAction('synonyms');
              }}
            >
              <BookOpen size={14} />
              <span>Synonyms</span>
            </button>
          )}

          <button
            type="button"
            className={`action-chip ${!selection.isSingleWord ? 'primary' : ''} ${
              openMenu === 'rephrase' ? 'is-open' : ''
            }`}
            disabled={loading}
            onClick={() =>
              setOpenMenu(openMenu === 'rephrase' ? null : 'rephrase')
            }
          >
            <Sparkles size={14} />
            <span>Rephrase</span>
          </button>

          {!selection.isSingleWord && (
            <button
              type="button"
              className={`action-chip ${openMenu === 'tense' ? 'is-open' : ''}`}
              disabled={loading}
              onClick={() => setOpenMenu(openMenu === 'tense' ? null : 'tense')}
            >
              <Clock size={14} />
              <span>Tense / Voice</span>
            </button>
          )}

          {!selection.isSingleWord && (
            <button
              type="button"
              className="action-chip"
              disabled={loading}
              onClick={() => {
                setOpenMenu(null);
                onRunAction('grammar');
              }}
            >
              <CheckCheck size={14} />
              <span>Grammar</span>
            </button>
          )}

          <button
            type="button"
            className="action-chip"
            disabled={loading}
            onClick={() => {
              setOpenMenu(null);
              onRunAction('translate');
            }}
          >
            <Languages size={14} />
            <span>{selection.isArabic ? 'To English' : 'To Arabic'}</span>
          </button>

          {!selection.isSingleWord && (
            <button
              type="button"
              className={`action-chip ${openMenu === 'custom' ? 'is-open' : ''}`}
              disabled={loading}
              onClick={() => setOpenMenu(openMenu === 'custom' ? null : 'custom')}
            >
              <Wand2 size={14} />
              <span>Custom</span>
            </button>
          )}
        </div>

        {/* Sub-menus */}
        {openMenu === 'rephrase' && (
          <div className="selection-subrow">
            <span className="subrow-label">Tone:</span>
            {TONE_ITEMS.map((t) => (
              <button
                key={t.id}
                type="button"
                className="sub-chip"
                disabled={loading}
                onClick={() => {
                  setOpenMenu(null);
                  onRunAction('rephrase', { tone: t.id });
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {openMenu === 'tense' && (
          <div className="selection-subrow">
            <span className="subrow-label">Convert to:</span>
            {TENSE_ITEMS.map((t) => (
              <button
                key={t.id}
                type="button"
                className="sub-chip"
                disabled={loading}
                onClick={() => {
                  setOpenMenu(null);
                  onRunAction('tense', { tense: t.id });
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {openMenu === 'custom' && (
          <form className="custom-prompt-row" onSubmit={handleCustomSubmit}>
            <input
              type="text"
              className="custom-prompt-input"
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder='e.g. "Make this fit IEEE style" or "Hedge this claim cautiously"'
              autoFocus
            />
            <button
              type="submit"
              className="action-chip primary"
              disabled={loading || !customText.trim()}
            >
              <Send size={13} />
              <span>Run</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
