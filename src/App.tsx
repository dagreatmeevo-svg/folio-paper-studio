import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brain,
  Check,
  Copy,
  Download,
  FileDown,
  FolderOpen,
  KeyRound,
  LogOut,
  PanelRightOpen,
  Redo2,
  Settings,
  Smartphone,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  AIResult,
  ActionKind,
  AppSettings,
  EditorMode,
  HistoryItem,
  PaperDoc,
  RephraseTone,
  SelectionState,
  TenseTarget,
} from './types';
import { DEFAULT_MODEL, runPaperAction } from './lib/gemini';
import { exportPaperDocx, exportPaperTxt, importPaperFile } from './lib/docxIO';
import {
  countSentences,
  countWords,
  smartMatchReplacement,
} from './lib/diffUtil';
import {
  SAMPLE_PAPER_CONTENT,
  SAMPLE_PAPER_TITLE,
} from './data/samplePaper';
import {
  clearSession,
  loadSavedSession,
  saveSession,
  type UnlockedVault,
} from './lib/auth';
import { LoginScreen } from './components/LoginScreen';
import { PaperEditor } from './components/PaperEditor';
import { SelectionBar } from './components/SelectionBar';
import { ResultPanel } from './components/ResultPanel';
import { SettingsModal } from './components/SettingsModal';
import { DocsDrawer } from './components/DocsDrawer';
import { EMPTY_MEMORY, ProjectMemoryModal } from './components/ProjectMemoryModal';

const STORAGE_DOCS_KEY = 'folio_docs_v4';
const STORAGE_SETTINGS_KEY = 'folio_settings_v2';

interface LastRequest {
  action: ActionKind;
  tone?: RephraseTone;
  tense?: TenseTarget;
  customPrompt?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function loadInitialDocs(): PaperDoc[] {
  try {
    const raw = localStorage.getItem(STORAGE_DOCS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage read errors
  }
  return [
    {
      id: 'sample-1',
      title: SAMPLE_PAPER_TITLE,
      content: SAMPLE_PAPER_CONTENT,
      updatedAt: Date.now(),
    },
  ];
}

function loadInitialSettings(): AppSettings {
  const envKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || '';
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const savedModel = parsed.model || DEFAULT_MODEL;
      const migratedModel =
        savedModel === 'gemini-2.5-flash-lite' || savedModel === 'gemini-3-flash-preview'
          ? DEFAULT_MODEL
          : savedModel;
      return {
        provider: 'gemini',
        customBaseUrl: '',
        discipline: 'Engineering & Physics',
        autoSynonymsOnWord: true,
        ...parsed,
        apiKey: parsed.apiKey || envKey,
        model: migratedModel,
      };
    }
  } catch {
    // ignore
  }
  return {
    provider: 'gemini',
    apiKey: envKey,
    model: DEFAULT_MODEL,
    customBaseUrl: '',
    discipline: 'Engineering & Physics',
    autoSynonymsOnWord: true,
  };
}

export function App() {
  const [userEmail, setUserEmail] = useState<string | null>(
    () => loadSavedSession()?.email || null
  );
  const [docs, setDocs] = useState<PaperDoc[]>(loadInitialDocs);
  const [activeDocId, setActiveDocId] = useState<string>(() => loadInitialDocs()[0].id);
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);

  const [mode, setMode] = useState<EditorMode>('edit');
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [result, setResult] = useState<AIResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRequest, setLastRequest] = useState<LastRequest | null>(null);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [copiedPaper, setCopiedPaper] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeDoc = docs.find((d) => d.id === activeDocId) || docs[0];

  // Persist docs & settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(docs));
    } catch {
      // ignore quota
    }
  }, [docs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Capture PWA install prompt on mobile/desktop Chrome & Edge
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const updateActiveDoc = useCallback(
    (patch: Partial<PaperDoc>, pushUndo = false) => {
      setDocs((prev) =>
        prev.map((d) => {
          if (d.id !== activeDoc.id) return d;
          if (pushUndo && patch.content !== undefined && patch.content !== d.content) {
            setUndoStack((u) => [...u.slice(-39), d.content]);
            setRedoStack([]);
          }
          return { ...d, ...patch, updatedAt: Date.now() };
        })
      );
    },
    [activeDoc.id]
  );

  const runAction = useCallback(
    async (
      action: ActionKind,
      opts?: { tone?: RephraseTone; tense?: TenseTarget; customPrompt?: string },
      explicitSel?: SelectionState
    ) => {
      const target = explicitSel || selection;
      if (!target || !target.text.trim()) return;

      setLoading(true);
      setError(null);
      setLastRequest({
        action,
        tone: opts?.tone,
        tense: opts?.tense,
        customPrompt: opts?.customPrompt,
      });

      // Open slide-up bottom sheet on mobile automatically
      if (window.innerWidth < 960) {
        setMobileRailOpen(true);
      }

      try {
        const res = await runPaperAction({
          provider: settings.provider || 'gemini',
          apiKey: settings.apiKey,
          model: settings.model,
          customBaseUrl: settings.customBaseUrl || '',
          discipline: settings.discipline,
          memory: activeDoc.memory,
          action,
          selectedText: target.text,
          contextSentence: target.contextSentence,
          tone: opts?.tone,
          tense: opts?.tense,
          customPrompt: opts?.customPrompt,
        });
        setResult(res);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not reach Gemini API. Check your key and internet connection.'
        );
      } finally {
        setLoading(false);
      }
    },
    [activeDoc.memory, selection, settings]
  );

  const handleSelectRange = useCallback(
    (sel: SelectionState | null, triggerAutoWord = false) => {
      setSelection(sel);
      if (sel && triggerAutoWord && settings.autoSynonymsOnWord && sel.isSingleWord) {
        void runAction('synonyms', undefined, sel);
      }
    },
    [runAction, settings.autoSynonymsOnWord]
  );

  const handleApplyReplacement = useCallback(
    (replacement: string, actionLabel: string) => {
      if (!selection) return;
      const prevContent = activeDoc.content;
      const matched = smartMatchReplacement(selection.text, replacement);
      const nextContent =
        prevContent.slice(0, selection.start) +
        matched +
        prevContent.slice(selection.end);

      updateActiveDoc({ content: nextContent }, true);

      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
          actionLabel,
          original: selection.text,
          replacement: matched,
          start: selection.start,
          end: selection.start + matched.length,
          prevContent,
        },
        ...prev.slice(0, 49),
      ]);

      setSelection(null);
      setMobileRailOpen(false);
      showToast('Applied to paper');
    },
    [activeDoc.content, selection, showToast, updateActiveDoc]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, activeDoc.content]);
    updateActiveDoc({ content: prev }, false);
    setSelection(null);
    showToast('Undid last change');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, activeDoc.content]);
    updateActiveDoc({ content: next }, false);
    setSelection(null);
    showToast('Redid change');
  };

  const handleRevertHistory = (item: HistoryItem) => {
    updateActiveDoc({ content: item.prevContent }, true);
    setSelection(null);
    showToast('Reverted to snapshot before edit');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const imported = await importPaperFile(file);
      const newDoc: PaperDoc = {
        id: `doc-${Date.now()}`,
        title: imported.title,
        content: imported.content,
        updatedAt: Date.now(),
      };
      setDocs((prev) => [newDoc, ...prev]);
      setActiveDocId(newDoc.id);
      setSelection(null);
      setResult(null);
      setUndoStack([]);
      setRedoStack([]);
      showToast(`Imported "${imported.title}"`);
    } catch (err) {
      showToast(
        err instanceof Error ? `Import failed: ${err.message}` : 'Failed to import file'
      );
    }
  };

  const handleNewDoc = () => {
    const newDoc: PaperDoc = {
      id: `doc-${Date.now()}`,
      title: 'Untitled Research Paper',
      content: '',
      updatedAt: Date.now(),
    };
    setDocs((prev) => [newDoc, ...prev]);
    setActiveDocId(newDoc.id);
    setSelection(null);
    setResult(null);
    setUndoStack([]);
    setRedoStack([]);
  };

  const handleDeleteDoc = (id: string) => {
    setDocs((prev) => {
      const filtered = prev.filter((d) => d.id !== id);
      if (filtered.length === 0) return prev;
      if (id === activeDocId) {
        setActiveDocId(filtered[0].id);
        setSelection(null);
        setResult(null);
      }
      return filtered;
    });
  };

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(
        `${activeDoc.title ? activeDoc.title + '\n\n' : ''}${activeDoc.content}`
      );
      setCopiedPaper(true);
      setTimeout(() => setCopiedPaper(false), 1600);
      showToast('Copied full paper to clipboard');
    } catch {
      showToast('Could not access clipboard');
    }
  };

  const handleInstallPwa = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallEvent(null);
      showToast('App installed');
    }
  };

  const words = countWords(activeDoc.content);
  const sentences = countSentences(activeDoc.content);
  const activeMemory = activeDoc.memory || EMPTY_MEMORY;
  const refCount = activeMemory.references.length;
  const hasMemory = Boolean(
    activeMemory.projectName.trim() ||
      activeMemory.objective.trim() ||
      activeMemory.writingRules.trim() ||
      refCount > 0
  );
  const hasKey =
    settings.apiKey.trim().length > 0 ||
    (settings.provider === 'custom' && settings.customBaseUrl.trim().length > 0);

  const handleAuthenticated = (vault: UnlockedVault, remember: boolean) => {
    setUserEmail(vault.email);
    if (remember) {
      saveSession(vault.email);
    } else {
      clearSession();
    }

    setSettings((prev) => ({
      ...prev,
      provider: prev.apiKey ? prev.provider : vault.provider,
      apiKey: prev.apiKey || vault.apiKey,
      model: prev.apiKey ? prev.model : vault.model,
      discipline: vault.discipline || prev.discipline,
    }));

    setDocs((prev) => {
      const hasMsc = prev.some((d) => d.id === vault.initialDoc.id);
      if (hasMsc) return prev;
      const isOnlySample = prev.length === 1 && prev[0].id === 'sample-1';
      return isOnlySample ? [vault.initialDoc] : [vault.initialDoc, ...prev];
    });
    setActiveDocId((prevId) =>
      prevId === 'sample-1' ? vault.initialDoc.id : prevId
    );
    showToast('Welcome back — workspace & project memory unlocked');
  };

  const handleSignOut = () => {
    clearSession();
    setUserEmail(null);
    setSelection(null);
    setResult(null);
  };

  if (!userEmail) {
    return <LoginScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.txt,.md"
        hidden
        onChange={handleImportFile}
      />

      {/* TOP BAR */}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setDocsOpen(true)}
            title="My Papers"
            aria-label="Open paper library"
          >
            <FolderOpen size={17} />
          </button>

          <div className="brand-lockup">
            <span className="brand-mark">F</span>
            <span className="brand-name">Folio</span>
          </div>

          <div className="doc-stats desktop-only">
            <span>{words} words</span>
            <span className="stat-sep">/</span>
            <span>{sentences} sentences</span>
          </div>
        </div>

        <div className="topbar-right">
          <div className="toolbar-cluster">
            <button
              type="button"
              className="icon-btn"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              aria-label="Undo"
            >
              <Undo2 size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              aria-label="Redo"
            >
              <Redo2 size={16} />
            </button>
          </div>

          <button
            type="button"
            className={`top-btn ${hasMemory ? 'memory-active-btn' : ''}`}
            onClick={() => setMemoryOpen(true)}
            title="Project Memory & References"
          >
            <Brain size={15} />
            <span className="hide-xs">
              {refCount > 0 ? `Memory (${refCount} refs)` : hasMemory ? 'Memory On' : 'Memory'}
            </span>
          </button>

          <button
            type="button"
            className="top-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Import .docx or .txt"
          >
            <Upload size={15} />
            <span className="hide-xs">Import</span>
          </button>

          <div className="export-wrap">
            <button
              type="button"
              className="top-btn"
              onClick={() => setExportMenuOpen((o) => !o)}
              title="Export paper"
            >
              <Download size={15} />
              <span className="hide-xs">Export</span>
            </button>

            {exportMenuOpen && (
              <>
                <div
                  className="menu-clickaway"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div className="dropdown-menu">
                  <button
                    type="button"
                    onClick={async () => {
                      setExportMenuOpen(false);
                      await exportPaperDocx(activeDoc.title, activeDoc.content);
                      showToast('Exported .docx file');
                    }}
                  >
                    <FileDown size={14} />
                    <span>Word Document (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      exportPaperTxt(activeDoc.title, activeDoc.content);
                      showToast('Exported .txt file');
                    }}
                  >
                    <FileDown size={14} />
                    <span>Plain Text (.txt)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      void handleCopyAll();
                    }}
                  >
                    {copiedPaper ? <Check size={14} /> : <Copy size={14} />}
                    <span>Copy Full Paper</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {installEvent && (
            <button
              type="button"
              className="top-btn install-btn"
              onClick={handleInstallPwa}
              title="Install as mobile/desktop app"
            >
              <Smartphone size={15} />
              <span className="hide-xs">Install App</span>
            </button>
          )}

          <button
            type="button"
            className={`api-pill ${hasKey ? 'connected' : 'demo'}`}
            onClick={() => setSettingsOpen(true)}
            title="AI Provider & Model Settings"
          >
            {hasKey ? <Settings size={14} /> : <KeyRound size={14} />}
            <span className="hide-xs">
              {hasKey
                ? `${settings.provider.toUpperCase()} · ${settings.model.split('/').pop()?.slice(0, 26)}`
                : 'Add Free API Key'}
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={handleSignOut}
            title={`Sign out (${userEmail})`}
            aria-label="Sign out"
          >
            <LogOut size={16} />
          </button>

          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileRailOpen(true)}
            aria-label="Open editorial panel"
          >
            <PanelRightOpen size={17} />
          </button>
        </div>
      </header>

      {/* MAIN WORKBENCH */}
      <main className="workbench">
        <div className="editor-pane">
          <SelectionBar
            selection={selection}
            loading={loading}
            onRunAction={(action, opts) => void runAction(action, opts)}
            onClearSelection={() => setSelection(null)}
          />

          <PaperEditor
            title={activeDoc.title}
            onTitleChange={(t) => updateActiveDoc({ title: t }, false)}
            content={activeDoc.content}
            onContentChange={(c) => updateActiveDoc({ content: c }, false)}
            mode={mode}
            onModeChange={(m) => {
              setMode(m);
              setSelection(null);
            }}
            selection={selection}
            onSelectRange={handleSelectRange}
            onQuickShortcut={(act) => void runAction(act)}
          />
        </div>

        <ResultPanel
          result={result}
          loading={loading}
          error={error}
          selection={selection}
          history={history}
          notes={activeDoc.notes || ''}
          onNotesChange={(n) => updateActiveDoc({ notes: n }, false)}
          mobileOpen={mobileRailOpen}
          onCloseMobile={() => setMobileRailOpen(false)}
          onApplyText={handleApplyReplacement}
          onRegenerate={() => {
            if (lastRequest) {
              void runAction(lastRequest.action, {
                tone: lastRequest.tone,
                tense: lastRequest.tense,
                customPrompt: lastRequest.customPrompt,
              });
            }
          }}
          onRevertHistory={handleRevertHistory}
          onOpenSettings={() => {
            setMobileRailOpen(false);
            setSettingsOpen(true);
          }}
        />
      </main>

      {/* Modals & Drawers */}
      <ProjectMemoryModal
        open={memoryOpen}
        memory={activeMemory}
        onSave={(nextMemory) => {
          updateActiveDoc({ memory: nextMemory }, false);
          showToast(
            `Saved project memory (${nextMemory.references.length} ref${
              nextMemory.references.length === 1 ? '' : 's'
            })`
          );
        }}
        onClose={() => setMemoryOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onSave={(next) => {
          setSettings(next);
          showToast(
            next.apiKey
              ? `Saved settings (${next.model})`
              : 'Saved — running in demo mode'
          );
        }}
        onClose={() => setSettingsOpen(false)}
      />

      <DocsDrawer
        open={docsOpen}
        docs={docs}
        activeId={activeDoc.id}
        onSelectDoc={(id) => {
          setActiveDocId(id);
          setSelection(null);
          setResult(null);
          setUndoStack([]);
          setRedoStack([]);
        }}
        onNewDoc={handleNewDoc}
        onDeleteDoc={handleDeleteDoc}
        onTriggerImport={() => fileInputRef.current?.click()}
        onClose={() => setDocsOpen(false)}
      />

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
