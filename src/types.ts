export type ActionKind = 'synonyms' | 'rephrase' | 'tense' | 'grammar' | 'translate' | 'custom';

export type RephraseTone = 'academic' | 'concise' | 'clear' | 'formal' | 'expand';

export type TenseTarget = 'past' | 'present' | 'future' | 'passive' | 'active';

export type EditorMode = 'edit' | 'polish' | 'read';

export interface SelectionState {
  start: number;
  end: number;
  text: string;
  contextSentence: string;
  isSingleWord: boolean;
  isArabic: boolean;
}

export interface SynonymItem {
  word: string;
  nuance: string;
  arabicGloss: string;
  register: 'academic' | 'formal' | 'neutral';
}

export interface RewriteOption {
  label: string;
  text: string;
  note: string;
}

export interface KeyTerm {
  en: string;
  ar: string;
}

export interface SynonymsResult {
  kind: 'synonyms';
  word: string;
  partOfSpeech: string;
  contextNote: string;
  items: SynonymItem[];
  isDemo?: boolean;
}

export interface RewriteResult {
  kind: 'rewrite';
  action: Exclude<ActionKind, 'synonyms' | 'translate'>;
  actionLabel: string;
  original: string;
  options: RewriteOption[];
  isDemo?: boolean;
}

export interface TranslateResult {
  kind: 'translate';
  direction: 'en-to-ar' | 'ar-to-en';
  original: string;
  translated: string;
  alternative?: string;
  keyTerms: KeyTerm[];
  note?: string;
  isDemo?: boolean;
}

export type AIResult = SynonymsResult | RewriteResult | TranslateResult;

export interface HistoryItem {
  id: string;
  timestamp: number;
  actionLabel: string;
  original: string;
  replacement: string;
  start: number;
  end: number;
  prevContent: string;
}

export interface ReferenceItem {
  doi?: string;
  method?: string;
  finding?: string;
  gap?: string;
  id: string;
  label: string;
  citation: string;
  notes: string;
  addedAt: number;
}

export interface ProjectMemory {
  projectName: string;
  objective: string;
  citationStyle: string;
  writingRules: string;
  references: ReferenceItem[];
}

export interface PaperDoc {
  goal?: number;
  tasks?: { id: string; title: string; due: string; done: boolean }[];
  projectId?: string;
  starred?: boolean;
  id: string;
  title: string;
  content: string;
  updatedAt: number;
  memory?: ProjectMemory;
  notes?: string;
}

export type AIProvider = 'gemini' | 'groq' | 'openrouter' | 'custom';

export interface AppSettings {
  provider: AIProvider;
  apiKey: string;
  model: string;
  customBaseUrl: string;
  discipline: string;
  autoSynonymsOnWord: boolean;
}
