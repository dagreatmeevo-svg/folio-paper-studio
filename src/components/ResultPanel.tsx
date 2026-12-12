import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  BookOpen,
  Check,
  Copy,
  History,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
import type { AIResult, HistoryItem, SelectionState } from '../types';
import { computeWordDiff } from '../lib/diffUtil';

interface ResultPanelProps {
  result: AIResult | null;
  loading: boolean;
  error: string | null;
  selection: SelectionState | null;
  history: HistoryItem[];
  notes: string;
  onNotesChange: (next: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onApplyText: (replacement: string, actionLabel: string) => void;
  onRegenerate: () => void;
  onRevertHistory: (item: HistoryItem) => void;
  onOpenSettings: () => void;
}

export const ResultPanel: React.FC<ResultPanelProps> = ({
  result,
  loading,
  error,
  selection,
  history,
  notes,
  onNotesChange,
  mobileOpen,
  onCloseMobile,
  onApplyText,
  onRegenerate,
  onRevertHistory,
  onOpenSettings,
}) => {
  const [tab, setTab] = useState<'assistant' | 'notes' | 'history'>('assistant');
  const [showDiff, setShowDiff] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="mobile-sheet-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`margin-rail ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Editorial assistant"
      >
        <div className="mobile-sheet-handle" onClick={onCloseMobile}>
          <span />
        </div>

        <div className="rail-header">
          <div className="rail-tabs">
            <button
              type="button"
              className={`rail-tab ${tab === 'assistant' ? 'active' : ''}`}
              onClick={() => setTab('assistant')}
            >
              <Sparkles size={14} />
              <span>AI Margin</span>
            </button>
            <button
              type="button"
              className={`rail-tab ${tab === 'notes' ? 'active' : ''}`}
              onClick={() => setTab('notes')}
            >
              <StickyNote size={14} />
              <span>Notes</span>
            </button>
            <button
              type="button"
              className={`rail-tab ${tab === 'history' ? 'active' : ''}`}
              onClick={() => setTab('history')}
            >
              <History size={14} />
              <span>History</span>
              {history.length > 0 && (
                <span className="rail-count">{history.length}</span>
              )}
            </button>
          </div>

          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={onCloseMobile}
            aria-label="Close panel"
          >
            <X size={16} />
          </button>
        </div>

        <div className="rail-body">
          {tab === 'notes' ? (
            <div className="notes-pane">
              <div className="notes-head">
                <strong>Paper Scratchpad & Supervisor Notes</strong>
                <span>Auto-saved locally per paper (supports Arabic & English)</span>
              </div>
              <textarea
                className="notes-textarea"
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                placeholder="Jot down supervisor comments, TODOs, figures to add, Arabic outlines, or revision reminders for this paper..."
                dir="auto"
              />
            </div>
          ) : tab === 'history' ? (
            history.length === 0 ? (
              <div className="rail-empty">
                <History size={24} className="empty-icon" />
                <h3>No edits applied yet</h3>
                <p>
                  Every synonym swap or sentence rephrase you apply appears here so
                  you can revert any change in one click.
                </p>
              </div>
            ) : (
              <div className="history-list">
                {history.map((item) => (
                  <div key={item.id} className="history-card">
                    <div className="history-card-head">
                      <span className="history-tag">{item.actionLabel}</span>
                      <span className="history-time">
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="history-old" dir="auto">
                      {item.original}
                    </p>
                    <p className="history-new" dir="auto">
                      {item.replacement}
                    </p>
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={() => onRevertHistory(item)}
                    >
                      <RotateCcw size={13} />
                      <span>Revert to before this edit</span>
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : (
            <>
              {/* Demo banner if result came from offline preview */}
              {result?.isDemo && (
                <div className="demo-callout">
                  <KeyRound size={15} />
                  <div>
                    <strong>Demo preview active.</strong> Connect your free Gemini
                    API key for real academic rewrites & Arabic translation.
                  </div>
                  <button
                    type="button"
                    className="demo-callout-btn"
                    onClick={onOpenSettings}
                  >
                    Add Key
                  </button>
                </div>
              )}

              {error && (
                <div className="error-callout" role="alert">
                  <AlertCircle size={16} />
                  <div>
                    <strong>Request failed</strong>
                    <p>{error}</p>
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={onOpenSettings}
                    >
                      Check API key & model settings
                    </button>
                  </div>
                </div>
              )}

              {loading && (
                <div className="loading-card">
                  <div className="spinner" />
                  <div>
                    <strong>Analyzing excerpt...</strong>
                    <p>
                      Checking academic register and surrounding sentence context.
                    </p>
                  </div>
                </div>
              )}

              {!loading && !result && !error && (
                <div className="rail-empty">
                  <BookOpen size={26} className="empty-icon" />
                  <h3>Select text in your paper</h3>
                  <p>
                    Highlight or double-click any <strong>word</strong> to browse
                    context-aware academic synonyms with Arabic meanings.
                  </p>
                  <p>
                    Select a <strong>sentence</strong> to rephrase, shift tense
                    (past, present, passive, active), fix grammar, or translate
                    between English and Arabic.
                  </p>
                  <div className="shortcut-grid">
                    <div>
                      <kbd>Alt + S</kbd>
                      <span>Synonyms</span>
                    </div>
                    <div>
                      <kbd>Alt + R</kbd>
                      <span>Rephrase</span>
                    </div>
                    <div>
                      <kbd>Alt + G</kbd>
                      <span>Grammar</span>
                    </div>
                    <div>
                      <kbd>Alt + T</kbd>
                      <span>Translate</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SYNONYMS RESULT */}
              {!loading && result?.kind === 'synonyms' && (
                <div className="result-stack">
                  <div className="result-head">
                    <div>
                      <div className="synonym-title-row">
                        <h3>{result.word}</h3>
                        <span className="pos-pill">{result.partOfSpeech}</span>
                      </div>
                      <p className="result-subtitle">{result.contextNote}</p>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Regenerate"
                      onClick={onRegenerate}
                    >
                      <RefreshCw size={15} />
                    </button>
                  </div>

                  <p className="tap-hint">Click any synonym to replace it in your paper:</p>

                  <div className="synonym-list">
                    {result.items.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="synonym-card"
                        onClick={() =>
                          onApplyText(item.word, `Synonym: ${result.word} → ${item.word}`)
                        }
                      >
                        <div className="synonym-card-top">
                          <span className="synonym-word">{item.word}</span>
                          <span className={`reg-badge reg-${item.register}`}>
                            {item.register}
                          </span>
                        </div>
                        <p className="synonym-nuance">{item.nuance}</p>
                        {item.arabicGloss && (
                          <span className="synonym-arabic" dir="rtl">
                            {item.arabicGloss}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* REWRITE RESULT (Rephrase / Tense / Grammar / Custom) */}
              {!loading && result?.kind === 'rewrite' && (
                <div className="result-stack">
                  <div className="result-head">
                    <div>
                      <h3>{result.actionLabel}</h3>
                      <p className="result-subtitle">
                        Choose a variation to replace your selection
                      </p>
                    </div>
                    <div className="result-head-actions">
                      <button
                        type="button"
                        className={`diff-toggle-btn ${showDiff ? 'active' : ''}`}
                        onClick={() => setShowDiff((d) => !d)}
                        title="Toggle word diff"
                      >
                        <ArrowRightLeft size={13} />
                        <span>Diff</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Regenerate"
                        onClick={onRegenerate}
                      >
                        <RefreshCw size={15} />
                      </button>
                    </div>
                  </div>

                  {result.options.map((opt, idx) => {
                    const diffParts = showDiff
                      ? computeWordDiff(result.original, opt.text)
                      : null;
                    const copyKey = `opt-${idx}`;

                    return (
                      <div key={idx} className="rewrite-card">
                        <div className="rewrite-card-head">
                          <span className="rewrite-label">{opt.label}</span>
                          <button
                            type="button"
                            className="icon-btn subtle"
                            onClick={() => copyText(opt.text, copyKey)}
                            title="Copy option"
                          >
                            {copiedId === copyKey ? (
                              <Check size={14} />
                            ) : (
                              <Copy size={14} />
                            )}
                          </button>
                        </div>

                        <div className="rewrite-body" dir="auto">
                          {diffParts
                            ? diffParts.map((part, pIdx) =>
                                part.removed ? (
                                  <del key={pIdx} className="diff-del">
                                    {part.value}
                                  </del>
                                ) : part.added ? (
                                  <ins key={pIdx} className="diff-add">
                                    {part.value}
                                  </ins>
                                ) : (
                                  <span key={pIdx}>{part.value}</span>
                                )
                              )
                            : opt.text}
                        </div>

                        {opt.note && <p className="rewrite-note">{opt.note}</p>}

                        <div className="rewrite-card-foot">
                          <button
                            type="button"
                            className="apply-btn"
                            disabled={!selection}
                            onClick={() =>
                              onApplyText(opt.text, `${result.actionLabel} (${opt.label})`)
                            }
                          >
                            <Check size={14} />
                            <span>Replace in Paper</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TRANSLATE RESULT */}
              {!loading && result?.kind === 'translate' && (
                <div className="result-stack">
                  <div className="result-head">
                    <div>
                      <h3>
                        {result.direction === 'en-to-ar'
                          ? 'Arabic Translation'
                          : 'Academic English Translation'}
                      </h3>
                      <p className="result-subtitle">
                        {result.direction === 'en-to-ar'
                          ? 'Scholarly Arabic meaning & key terminology'
                          : 'Publication-grade English ready to insert'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Regenerate"
                      onClick={onRegenerate}
                    >
                      <RefreshCw size={15} />
                    </button>
                  </div>

                  <div className="translate-card">
                    <div
                      className={`translate-main ${
                        result.direction === 'en-to-ar' ? 'is-arabic' : ''
                      }`}
                      dir={result.direction === 'en-to-ar' ? 'rtl' : 'ltr'}
                    >
                      {result.translated}
                    </div>

                    {result.alternative && (
                      <div
                        className={`translate-alt ${
                          result.direction === 'en-to-ar' ? 'is-arabic' : ''
                        }`}
                        dir={result.direction === 'en-to-ar' ? 'rtl' : 'ltr'}
                      >
                        <span className="translate-alt-label">
                          {result.direction === 'en-to-ar'
                            ? 'صياغة بديلة:'
                            : 'Concise alternative:'}
                        </span>{' '}
                        {result.alternative}
                      </div>
                    )}

                    <div className="translate-actions">
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => copyText(result.translated, 'tr-main')}
                      >
                        {copiedId === 'tr-main' ? (
                          <Check size={14} />
                        ) : (
                          <Copy size={14} />
                        )}
                        <span>
                          {copiedId === 'tr-main' ? 'Copied' : 'Copy Translation'}
                        </span>
                      </button>

                      {selection && (
                        <button
                          type="button"
                          className="apply-btn"
                          onClick={() =>
                            onApplyText(
                              result.translated,
                              result.direction === 'ar-to-en'
                                ? 'Translate Arabic → English'
                                : 'Replace with Arabic'
                            )
                          }
                        >
                          <Check size={14} />
                          <span>
                            {result.direction === 'ar-to-en'
                              ? 'Insert English'
                              : 'Replace in Paper'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {result.keyTerms.length > 0 && (
                    <div className="terms-box">
                      <h4>Key Terminology</h4>
                      <div className="terms-list">
                        {result.keyTerms.map((term, i) => (
                          <div key={i} className="term-row">
                            <span className="term-en">{term.en}</span>
                            <span className="term-ar" dir="rtl">
                              {term.ar}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.note && (
                    <p
                      className={`translate-note ${
                        result.direction === 'en-to-ar' ? 'is-arabic' : ''
                      }`}
                      dir={result.direction === 'en-to-ar' ? 'rtl' : 'ltr'}
                    >
                      {result.note}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
};
