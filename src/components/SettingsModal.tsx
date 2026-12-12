import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  X,
} from 'lucide-react';
import type { AIProvider, AppSettings } from '../types';
import {
  PROVIDER_PRESETS,
  fetchAvailableModels,
  type AvailableModel,
} from '../lib/gemini';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
  onClose: () => void;
}

const DISCIPLINES = [
  'General Academic Research',
  'Computer Science & AI',
  'Medicine & Biomedical Sciences',
  'Engineering & Physics',
  'Social Sciences & Economics',
  'Humanities & Law',
];

const PROVIDER_ORDER: AIProvider[] = ['gemini', 'groq', 'openrouter', 'custom'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [liveModels, setLiveModels] = useState<AvailableModel[]>([]);
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<string | null>(null);
  const [fetchErr, setFetchErr] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setDraft(settings);
      setLiveModels([]);
      setFetchMsg(null);
      setFetchErr(null);
    }
  }, [open, settings]);

  if (!open) return null;

  const preset = PROVIDER_PRESETS[draft.provider || 'gemini'];

  const handleProviderChange = (nextProvider: AIProvider) => {
    const nextPreset = PROVIDER_PRESETS[nextProvider];
    setLiveModels([]);
    setFetchMsg(null);
    setFetchErr(null);
    setDraft((prev) => ({
      ...prev,
      provider: nextProvider,
      model: nextPreset.defaultModel,
      customBaseUrl:
        nextProvider === 'custom'
          ? prev.customBaseUrl || nextPreset.baseUrl
          : prev.customBaseUrl,
    }));
  };

  const handleFetchModels = async () => {
    setFetching(true);
    setFetchMsg(null);
    setFetchErr(null);
    try {
      const models = await fetchAvailableModels(
        draft.provider,
        draft.apiKey,
        draft.customBaseUrl
      );
      setLiveModels(models);
      if (models.length > 0) {
        setFetchMsg(`Connected — found ${models.length} models on ${preset.name}.`);
        const hasCurrent = models.some((m) => m.id === draft.model);
        if (!hasCurrent) {
          const preferred =
            models.find((m) => /flash|70b|free/i.test(m.id)) || models[0];
          setDraft((prev) => ({ ...prev, model: preferred.id }));
        }
      } else {
        setFetchMsg('Connected, but no chat models were returned.');
      }
    } catch (err) {
      setFetchErr(err instanceof Error ? err.message : 'Failed to fetch models.');
    } finally {
      setFetching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      apiKey: draft.apiKey.trim(),
      model: draft.model.trim() || preset.defaultModel,
      customBaseUrl: draft.customBaseUrl.trim(),
    });
    onClose();
  };

  const modelChoices =
    liveModels.length > 0
      ? liveModels.map((m) => ({
          id: m.id,
          label: m.displayName === m.id ? m.id : `${m.displayName} (${m.id})`,
        }))
      : preset.suggestedModels;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="modal-title-group">
            <KeyRound size={18} />
            <h2>AI Provider & Writing Settings</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {/* Provider Switcher */}
          <div className="field-group">
            <label htmlFor="ai-provider">Free API Provider</label>
            <select
              id="ai-provider"
              value={draft.provider}
              onChange={(e) => handleProviderChange(e.target.value as AIProvider)}
            >
              {PROVIDER_ORDER.map((id) => (
                <option key={id} value={id}>
                  {PROVIDER_PRESETS[id].name}
                </option>
              ))}
            </select>
          </div>

          {draft.provider === 'custom' && (
            <div className="field-group">
              <label htmlFor="custom-base-url">OpenAI-Compatible Base URL</label>
              <input
                id="custom-base-url"
                type="text"
                value={draft.customBaseUrl}
                onChange={(e) =>
                  setDraft({ ...draft, customBaseUrl: e.target.value })
                }
                placeholder="https://api.cerebras.ai/v1 or http://localhost:11434/v1"
              />
            </div>
          )}

          {/* API Key */}
          <div className="field-group">
            <label htmlFor="provider-key">API Key</label>
            <div className="input-with-btn">
              <input
                id="provider-key"
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder={preset.keyPlaceholder}
                autoComplete="off"
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <p className="field-help">
              Stored locally in your browser only — sent directly to {preset.name}.
            </p>
            <div className="key-guide-box">
              <a
                href={preset.keyUrl}
                target="_blank"
                rel="noreferrer"
                className="guide-link"
              >
                <span>{preset.keyHint}</span>
                <ExternalLink size={13} />
              </a>
              <p>{preset.note}</p>
            </div>
          </div>

          {/* Model Selection */}
          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="provider-model">Model</label>
              <button
                type="button"
                className="text-action-btn"
                disabled={fetching || (!draft.apiKey.trim() && draft.provider !== 'custom')}
                onClick={handleFetchModels}
              >
                <RefreshCw size={13} className={fetching ? 'spin' : ''} />
                <span>{fetching ? 'Checking...' : 'Test Key & Fetch Models'}</span>
              </button>
            </div>

            <select
              id="provider-model"
              value={
                modelChoices.some((m) => m.id === draft.model)
                  ? draft.model
                  : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setDraft({ ...draft, model: e.target.value });
                }
              }}
            >
              {modelChoices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              {!modelChoices.some((m) => m.id === draft.model) && (
                <option value="__custom__">Custom ({draft.model})</option>
              )}
            </select>

            <input
              type="text"
              className="model-custom-input"
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder={`Or enter exact model ID (e.g. ${preset.defaultModel})`}
            />

            {fetchMsg && (
              <p className="status-ok">
                <CheckCircle2 size={14} />
                <span>{fetchMsg}</span>
              </p>
            )}
            {fetchErr && <p className="status-err">{fetchErr}</p>}
          </div>

          {/* Research Discipline */}
          <div className="field-group">
            <label htmlFor="paper-discipline">Research Field</label>
            <select
              id="paper-discipline"
              value={draft.discipline}
              onChange={(e) => setDraft({ ...draft, discipline: e.target.value })}
            >
              {DISCIPLINES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <p className="field-help">
              Tailors vocabulary, academic register, and Arabic technical terminology to your domain.
            </p>
          </div>

          {/* Auto-synonyms toggle */}
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={draft.autoSynonymsOnWord}
              onChange={(e) =>
                setDraft({ ...draft, autoSynonymsOnWord: e.target.checked })
              }
            />
            <span>
              Auto-fetch synonyms when double-clicking or tapping a word in Tap to Polish mode
            </span>
          </label>

          <div className="modal-foot">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="apply-btn">
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
