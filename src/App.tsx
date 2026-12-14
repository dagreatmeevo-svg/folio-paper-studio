import { WordTray } from './components/WordTray';
import { Planning, Versions } from './components/PaperTools';
import { device, native, pulse } from './lib/device';
import { snapshot } from './lib/storage';
import { Revision } from './components/Revision';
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
  House,
  Sparkles,
  StickyNote,
  History,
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
import { countSentences, countWords } from './lib/diffUtil';
import { SAMPLE_PAPER_CONTENT, SAMPLE_PAPER_TITLE } from './data/samplePaper';
import { clearSession, loadSavedSession, saveSession, type UnlockedVault } from './lib/auth';
import { LoginScreen } from './components/LoginScreen';
import { PaperEditor } from './components/PaperEditor';
import { SelectionBar } from './components/SelectionBar';
import { Workspace, type Project, type Page } from './components/Workspace';
import { ResultPanel, type PanelTab } from './components/ResultPanel';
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
  // Keep local developer credentials out of distributable builds.
  const envKey = import.meta.env.DEV ? import.meta.env.VITE_GEMINI_API_KEY || '' : '';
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
        autoSynonymsOnWord: false,
        ...parsed,
        apiKey:
          sessionStorage.getItem('folio_provider') ||
          parsed.apiKey ||
          (parsed.provider === 'gemini' ? envKey : ''),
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
    autoSynonymsOnWord: false,
  };
}

const phone = window.matchMedia('(max-width:959px)');
function subscribeLayout(callback: () => void) {
  phone.addEventListener('change', callback);
  return () => phone.removeEventListener('change', callback);
}
export function App() {
  const mobile = React.useSyncExternalStore(subscribeLayout, () => phone.matches);
  const [userEmail, setUserEmail] = useState<string | null>(
    () => loadSavedSession()?.email || null,
  );
  const [docs, setDocs] = useState<PaperDoc[]>(loadInitialDocs);
  const [activeDocId, setActiveDocId] = useState<string>(() => {
    try {
      return docs.find((d) => d.id === localStorage.getItem('folio_last'))?.id || docs[0].id;
    } catch {
      return docs[0].id;
    }
  });
  const [trash, bin] = useState<PaperDoc[]>(() =>
    JSON.parse(localStorage.getItem('folio_trash') || '[]'),
  );
  const [shared, share] = useState('');
  const [locked, lock] = useState(native);
  const [keyReady, ready] = useState(!native);
  const [lockError, setLockError] = useState('');
  const [page, navigate] = useState<Page>('Dashboard');
  const [projectId, choose] = useState('');
  const [projects, saveProjects] = useState<Project[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('folio_projects') || '[]') || [];
    } catch {
      return [];
    }
  });
  const [tab, setTab] = useState<PanelTab>('assistant');
  const [focus, setFocus] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const requestId = useRef(0);
  const lastTyping = useRef(0);
  const showPanel = (next: PanelTab) => {
    setTab(next);
    setMobileRailOpen(true);
  };
  const openPaper = (id: string) => {
    setActiveDocId(id);
    navigate('Editor');
    setDocsOpen(false);
    setToast(null);
    setFocus(false);
    setMobileRailOpen(false);
  };
  useEffect(() => {
    requestId.current++;
    lastTyping.current = 0;
    revise(null);
    setSelection(null);
    setLoading(false);
    setLastRequest(null);
    setResult(null);
    setError(null);
    setHistory([]);
    setUndoStack([]);
    setRedoStack([]);
    setMode('edit');
    setTab('assistant');
    setMobileRailOpen(false);
  }, [activeDocId, userEmail]);
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);

  const [mode, setMode] = useState<EditorMode>('edit');
  const [revision, revise] = useState<{ proposal?: string; label: string } | null>(null);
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
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeDoc = docs.find((d) => d.id === activeDocId) || docs[0];

  // Persist docs & settings
  useEffect(() => {
    try {
      localStorage.setItem('folio_trash', JSON.stringify(trash));
      localStorage.setItem(STORAGE_DOCS_KEY, JSON.stringify(docs));
      localStorage.setItem('folio_last', activeDocId);
      localStorage.setItem('folio_projects', JSON.stringify(projects));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [docs, projects, activeDocId, trash]);

  useEffect(() => {
    try {
      if (!keyReady || !userEmail || locked) return;
      const { apiKey, ...publicSettings } = settings;
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(publicSettings));
      if (native)
        void device
          .secure({ value: apiKey })
          .catch(() => setLockError('Cannot store the provider key on this device.'));
      else if (apiKey) sessionStorage.setItem('folio_provider', apiKey);
      else sessionStorage.removeItem('folio_provider');
    } catch {
      // ignore
    }
  }, [settings, keyReady, userEmail, locked]);
  useEffect(() => {
    if (!native) return;
    const check = () =>
      device
        .status()
        .then((s) => lock(s.enabled))
        .catch(() => setLockError('Cannot check device lock.'));
    void check();
    const hide = () => {
      void check();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  useEffect(() => {
    if (!native || locked) return;
    if (!keyReady)
      device
        .read()
        .then(({ value }) => {
          if (value) setSettings((old) => ({ ...old, apiKey: value }));
          ready(true);
        })
        .catch(() => setLockError('Unable to open the Android key store.'));
    if (!userEmail) return;
    const receive = () =>
      device
        .consume()
        .then(({ text }) => {
          if (text) {
            choose('');
            share(text);
            navigate('Rephrase');
          }
        })
        .catch(() => {});
    void receive();
    const listener = device.addListener('resumeFolio', receive);
    return () => {
      void listener.then((l) => l.remove());
    };
  }, [locked, userEmail, keyReady]);
  useEffect(() => {
    if (!userEmail || locked || page !== 'Editor') return;
    const timer = setTimeout(() => {
      void snapshot(activeDoc, 'Autosave').catch(() => showToast('Version storage full'));
    }, 30000);
    return () => clearTimeout(timer);
  }, [activeDoc.id, activeDoc.content, activeDoc.title, userEmail, page, locked]);

  // Capture PWA install prompt on mobile/desktop Chrome & Edge
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(
      () => {
        setToast((curr) => (curr === msg ? null : curr));
      },
      msg === 'Word replaced' ? 4500 : 2600,
    );
  }, []);

  const updateActiveDoc = useCallback(
    (patch: Partial<PaperDoc>, pushUndo = false) => {
      if (pushUndo && patch.content !== undefined && patch.content !== activeDoc.content) {
        lastTyping.current = 0;
        setUndoStack((u) => [...u.slice(-39), activeDoc.content]);
        setRedoStack([]);
      }
      setDocs((prev) =>
        prev.map((d) => (d.id === activeDoc.id ? { ...d, ...patch, updatedAt: Date.now() } : d)),
      );
    },
    [activeDoc.id, activeDoc.content],
  );

  const wordCache = React.useMemo(
    () => new Map<string, AIResult>(),
    [activeDoc.id, activeDoc.memory, settings, userEmail],
  );
  const runAction = useCallback(
    async (
      action: ActionKind,
      opts?: { tone?: RephraseTone; tense?: TenseTarget; customPrompt?: string },
      explicitSel?: SelectionState,
    ) => {
      const target = explicitSel || selection;
      if (!target || !target.text.trim()) return;

      if (action === 'rephrase') {
        revise({ label: 'Guided revision' });
        return;
      }
      const inline = mobile && action === 'synonyms' && target.isSingleWord;
      const cacheKey = JSON.stringify([target.text, target.contextSentence]);
      const token = ++requestId.current;
      if (
        inline &&
        !(
          settings.apiKey.trim() ||
          (settings.provider === 'custom' && settings.customBaseUrl.trim())
        )
      )
        return;
      if (inline && explicitSel && wordCache.has(cacheKey)) {
        setLastRequest({ action });
        setResult(wordCache.get(cacheKey)!);
        setLoading(false);
        setError(null);
        return;
      }
      setTab('assistant');
      if (!inline) setFocus(false);
      setLoading(true);
      setError(null);
      setLastRequest({
        action,
        tone: opts?.tone,
        tense: opts?.tense,
        customPrompt: opts?.customPrompt,
      });

      setMobileRailOpen(mobile && !inline);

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
        if (token !== requestId.current) return;
        if (inline && res.kind === 'synonyms' && !res.isDemo) {
          if (wordCache.size >= 35) wordCache.delete(wordCache.keys().next().value!);
          wordCache.set(cacheKey, res);
        }
        setResult(res);
      } catch (err) {
        if (token !== requestId.current) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Could not reach Gemini API. Check your key and internet connection.',
        );
      } finally {
        if (token === requestId.current) setLoading(false);
      }
    },
    [activeDoc.memory, selection, settings, mobile, wordCache],
  );

  const handleSelectRange = useCallback(
    (sel: SelectionState | null, triggerAutoWord = false) => {
      if (sel?.start !== selection?.start || sel?.end !== selection?.end) {
        requestId.current++;
        setLoading(false);
        setLastRequest(null);
        setResult(null);
        setError(null);
      }
      setSelection(sel);
      if (sel) setToast(null);
      const cached =
        sel && mobile && wordCache.has(JSON.stringify([sel.text, sel.contextSentence]));
      if (
        sel &&
        sel.isSingleWord &&
        ((triggerAutoWord && settings.autoSynonymsOnWord) ||
          (cached && (sel.start !== selection?.start || sel.end !== selection?.end)))
      ) {
        void runAction('synonyms', undefined, sel);
      }
    },
    [runAction, selection, settings.autoSynonymsOnWord, wordCache, mobile],
  );

  const handleApplyReplacement = useCallback(
    (replacement: string, actionLabel: string) => {
      if (!selection) return;
      const prevContent = activeDoc.content;
      if (prevContent.slice(selection.start, selection.end) !== selection.text) return;
      void snapshot(activeDoc, 'Before revision').catch(() => showToast('Version storage full'));
      pulse();
      const matched = replacement;
      const nextContent =
        prevContent.slice(0, selection.start) + matched + prevContent.slice(selection.end);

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
      setResult(null);
      setMobileRailOpen(false);
      requestId.current++;
      setLoading(false);
      setError(null);
      showToast(actionLabel.startsWith('Word choice') ? 'Word replaced' : 'Applied to paper');
    },
    [activeDoc, selection, showToast, updateActiveDoc],
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, activeDoc.content]);
    lastTyping.current = 0;
    updateActiveDoc({ content: prev }, false);
    setSelection(null);
    showToast('Undid last change');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, activeDoc.content]);
    lastTyping.current = 0;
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
        projectId: page === 'Projects' ? projectId : undefined,
        title: imported.title,
        content: imported.content,
        updatedAt: Date.now(),
      };
      setDocs((prev) => [newDoc, ...prev]);
      openPaper(newDoc.id);
      setSelection(null);
      setResult(null);
      setUndoStack([]);
      setRedoStack([]);
      showToast(`Imported "${imported.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? `Import failed: ${err.message}` : 'Failed to import file');
    }
  };

  const handleNewDoc = (content = '') => {
    const newDoc: PaperDoc = {
      id: `doc-${Date.now()}`,
      title: 'Untitled Research Paper',
      projectId: page === 'Projects' ? projectId : undefined,
      content,
      updatedAt: Date.now(),
    };
    setDocs((prev) => [newDoc, ...prev]);
    openPaper(newDoc.id);
    setSelection(null);
    setResult(null);
    setUndoStack([]);
    setRedoStack([]);
  };

  const handleDeleteDoc = (id: string) => {
    const removed = docs.find((d) => d.id === id);
    if (!removed || docs.length < 2 || !confirm('Move this paper and its notes to Trash?')) return;
    const next = docs.filter((d) => d.id !== id);
    bin((items) => [removed, ...items]);
    setDocs(next);
    if (id === activeDocId) setActiveDocId(next[0].id);
    showToast('Moved to Trash');
  };

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(
        `${activeDoc.title ? activeDoc.title + '\n\n' : ''}${activeDoc.content}`,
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
    refCount > 0,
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
      if (hasMsc || trash.some((d) => d.id === vault.initialDoc.id)) return prev;
      const isOnlySample = prev.length === 1 && prev[0].id === 'sample-1';
      return isOnlySample ? [vault.initialDoc] : [vault.initialDoc, ...prev];
    });
    setActiveDocId((prevId) => (prevId === 'sample-1' ? vault.initialDoc.id : prevId));
  };

  const handleSignOut = () => {
    clearSession();
    sessionStorage.removeItem('folio_provider');
    if (!native) setSettings(loadInitialSettings());
    navigate('Dashboard');
    choose('');
    setUserEmail(null);
    setToast(null);
    setSelection(null);
    setResult(null);
  };

  const lockScreen = (
    <main className="lock-screen">
      <section className="tools">
        <h2>Folio is locked</h2>
        <button
          className="accent"
          onClick={() =>
            device
              .unlock()
              .then(() => {
                setLockError('');
                lock(false);
              })
              .catch(() => setLockError('Authentication cancelled. Try again.'))
          }
        >
          Unlock with biometrics
        </button>
        {lockError}
      </section>
    </main>
  );
  if (locked && !userEmail) return lockScreen;
  if (!userEmail) {
    return <LoginScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <>
      {locked && lockScreen}
      <div className="app-shell" hidden={locked}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".docx,.txt,.md"
          hidden
          onChange={handleImportFile}
        />

        {saveFailed && (
          <div role="alert" className="save-error">
            Local save failed. Export your paper before closing Folio.
          </div>
        )}
        {revision && selection && (
          <Revision
            key={selection.start}
            paper={activeDoc}
            settings={settings}
            notify={showToast}
            original={selection.text}
            proposal={revision.proposal}
            apply={(text) => {
              handleApplyReplacement(text, revision.label);
              revise(null);
            }}
            close={() => revise(null)}
          />
        )}
        {lockError && <p role="alert">{lockError}</p>}
        <Workspace
          trash={trash}
          remove={handleDeleteDoc}
          recover={(paper) => {
            bin((items) => items.filter((d) => d.id !== paper.id));
            setDocs((items) => [paper, ...items]);
            showToast('Paper restored');
          }}
          shared={shared}
          clearShared={() => share('')}
          {...{ page, navigate, projects, saveProjects, projectId, choose, docs, settings }}
          active={activeDoc}
          open={openPaper}
          create={handleNewDoc}
          notify={showToast}
          edit={(paper) => setDocs((list) => list.map((d) => (d.id === paper.id ? paper : d)))}
          configure={() => setSettingsOpen(true)}
          exit={handleSignOut}
          upload={() => fileInputRef.current?.click()}
          install={installEvent ? handleInstallPwa : undefined}
        />
        {page === 'Editor' && (
          <div className={focus ? 'studio focused' : 'studio'}>
            {/* TOP BAR */}
            <header className="topbar">
              <div className="topbar-left">
                <button
                  className="icon-btn"
                  aria-label="Dashboard"
                  onClick={() => {
                    choose('');
                    navigate('Dashboard');
                  }}
                >
                  <House size={19} />
                </button>
                <button
                  type="button"
                  className="icon-btn desktop-only"
                  onClick={() => setDocsOpen(true)}
                  title="My Papers"
                  aria-label="Open paper library"
                >
                  <FolderOpen size={17} />
                </button>

                <div className="brand-lockup">
                  <img width="30" src="./icon.svg" alt="" />
                  <span className="brand-name">Folio</span>
                </div>

                <div className="doc-stats desktop-only">
                  <span>{activeDoc.starred ? 'Starred' : 'Paper'}</span>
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
                    {refCount > 0
                      ? `Memory (${refCount} refs)`
                      : hasMemory
                        ? 'Memory On'
                        : 'Memory'}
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
                      <div className="menu-clickaway" onClick={() => setExportMenuOpen(false)} />
                      <div className="dropdown-menu">
                        <button
                          type="button"
                          onClick={async () => {
                            setExportMenuOpen(false);
                            try {
                              await exportPaperDocx(activeDoc.title, activeDoc.content);
                              showToast('Exported .docx file');
                            } catch {
                              showToast('Word export cancelled or unavailable');
                            }
                          }}
                        >
                          <FileDown size={14} />
                          <span>Word Document (.docx)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExportMenuOpen(false);
                            void exportPaperTxt(activeDoc.title, activeDoc.content)
                              .then(() => showToast('Exported .txt file'))
                              .catch(() => showToast('Text export cancelled or unavailable'));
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
              </div>
            </header>

            {/* MAIN WORKBENCH */}
            <main className="workbench">
              <div className="editor-pane">
                {mobile && selection?.isSingleWord ? (
                  <WordTray
                    key={activeDoc.id + ':' + selection.start + ':' + selection.end}
                    content={activeDoc.content}
                    selection={selection}
                    result={result?.kind === 'synonyms' ? result : null}
                    loading={loading && lastRequest?.action === 'synonyms'}
                    error={lastRequest?.action === 'synonyms' ? error : null}
                    canAsk={hasKey}
                    ask={() => void runAction('synonyms')}
                    configure={() => setSettingsOpen(true)}
                    revise={() => void runAction('rephrase')}
                    translate={() => void runAction('translate')}
                    apply={handleApplyReplacement}
                    select={handleSelectRange}
                  />
                ) : (
                  <SelectionBar
                    selection={selection}
                    loading={loading}
                    onRunAction={(action, opts) => void runAction(action, opts)}
                    onClearSelection={() => handleSelectRange(null)}
                  />
                )}

                <PaperEditor
                  key={activeDoc.id}
                  focus={focus}
                  toggleFocus={() => setFocus((v) => !v)}
                  words={words}
                  title={activeDoc.title}
                  onTitleChange={(t) => updateActiveDoc({ title: t }, false)}
                  content={activeDoc.content}
                  onContentChange={(content) => {
                    setToast(null);
                    const now = Date.now();
                    updateActiveDoc({ content }, now - lastTyping.current > 850);
                    lastTyping.current = now;
                    setRedoStack([]);
                  }}
                  mode={mode}
                  onModeChange={(m) => {
                    setMode(m);
                    handleSelectRange(null);
                  }}
                  selection={selection}
                  onSelectRange={handleSelectRange}
                  onQuickShortcut={(act) => void runAction(act)}
                />
              </div>

              <ResultPanel
                planning={
                  <Planning
                    paper={activeDoc}
                    edit={(paper) => updateActiveDoc({ tasks: paper.tasks, goal: paper.goal })}
                    notify={showToast}
                  />
                }
                versions={
                  <Versions
                    paper={activeDoc}
                    edit={(paper) => {
                      updateActiveDoc({ title: paper.title, content: paper.content }, true);
                      handleSelectRange(null);
                    }}
                    notify={showToast}
                  />
                }
                tab={tab}
                setTab={setTab}
                result={result}
                loading={loading}
                error={error}
                selection={selection}
                history={history}
                notes={activeDoc.notes || ''}
                onNotesChange={(n) => updateActiveDoc({ notes: n }, false)}
                mobileOpen={mobileRailOpen}
                onCloseMobile={() => setMobileRailOpen(false)}
                onApplyText={(proposal, label) => revise({ proposal, label })}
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

            <nav className="editor-nav bottom-nav" aria-label="Paper tools">
              <button onClick={() => setDocsOpen(true)}>
                <FolderOpen />
                Papers
              </button>
              <button onClick={() => setMemoryOpen(true)}>
                <Brain />
                Memory
              </button>
              <button onClick={() => showPanel('assistant')}>
                <Sparkles />
                Assistant
              </button>
              <button onClick={() => showPanel('notes')}>
                <StickyNote />
                Notes
              </button>
              <button onClick={() => showPanel('history')}>
                <History />
                History
              </button>
            </nav>
          </div>
        )}
        {/* Modals & Drawers */}
        <ProjectMemoryModal
          open={memoryOpen}
          memory={activeMemory}
          onSave={(nextMemory) => {
            updateActiveDoc({ memory: nextMemory }, false);
            showToast(
              `Saved project memory (${nextMemory.references.length} ref${
                nextMemory.references.length === 1 ? '' : 's'
              })`,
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
              next.apiKey ? `Saved settings (${next.model})` : 'Saved — running in demo mode',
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
            {toast === 'Word replaced' && page === 'Editor' && undoStack.length > 0 && (
              <button onClick={handleUndo}>Undo</button>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export default App;
