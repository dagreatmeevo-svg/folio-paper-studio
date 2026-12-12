import React, { useRef, useState } from 'react';
import {
  BookMarked,
  Brain,
  FilePlus2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ProjectMemory, ReferenceItem } from '../types';
import { importPaperFile } from '../lib/docxIO';

interface ProjectMemoryModalProps {
  open: boolean;
  memory: ProjectMemory;
  onSave: (next: ProjectMemory) => void;
  onClose: () => void;
}

const CITATION_STYLES = [
  'IEEE [1]',
  'APA 7th (Author, Year)',
  'Harvard (Author Year)',
  'Vancouver [1]',
  'Springer / LNCS',
  'Nature',
  'Chicago',
];

export const EMPTY_MEMORY: ProjectMemory = {
  projectName: '',
  objective: '',
  citationStyle: 'IEEE [1]',
  writingRules: '',
  references: [],
};

export const ProjectMemoryModal: React.FC<ProjectMemoryModalProps> = ({
  open,
  memory,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ProjectMemory>(memory);
  const [tab, setTab] = useState<'brief' | 'refs'>('brief');
  const [newLabel, setNewLabel] = useState('');
  const [newCitation, setNewCitation] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const refFileInput = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setDraft({
        ...EMPTY_MEMORY,
        ...memory,
        references: memory.references ? [...memory.references] : [],
      });
      setShowAddForm(false);
    }
  }, [open, memory]);

  if (!open) return null;

  const handleAddReference = () => {
    if (!newLabel.trim() && !newNotes.trim()) return;
    const item: ReferenceItem = {
      id: `ref-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: newLabel.trim() || `Reference ${draft.references.length + 1}`,
      citation: newCitation.trim(),
      notes: newNotes.trim(),
      addedAt: Date.now(),
    };
    setDraft((prev) => ({
      ...prev,
      references: [item, ...prev.references],
    }));
    setNewLabel('');
    setNewCitation('');
    setNewNotes('');
    setShowAddForm(false);
  };

  const handleImportRefFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await importPaperFile(file);
      const item: ReferenceItem = {
        id: `ref-${Date.now()}`,
        label: parsed.title,
        citation: file.name,
        notes: parsed.content.slice(0, 12000),
        addedAt: Date.now(),
      };
      setDraft((prev) => ({
        ...prev,
        references: [item, ...prev.references],
      }));
      setTab('refs');
    } catch {
      // ignore import errors
    }
  };

  const handleDeleteRef = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      references: prev.references.filter((r) => r.id !== id),
    }));
  };

  const handleUpdateRefNotes = (id: string, notes: string) => {
    setDraft((prev) => ({
      ...prev,
      references: prev.references.map((r) =>
        r.id === id ? { ...r, notes } : r
      ),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal-card modal-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={refFileInput}
          type="file"
          accept=".docx,.txt,.md"
          hidden
          onChange={handleImportRefFile}
        />

        <div className="modal-head">
          <div className="modal-title-group">
            <Brain size={18} />
            <h2>Project Memory & References</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close project memory"
          >
            <X size={17} />
          </button>
        </div>

        <div className="memory-tabbar">
          <button
            type="button"
            className={`rail-tab ${tab === 'brief' ? 'active' : ''}`}
            onClick={() => setTab('brief')}
          >
            <Brain size={14} />
            <span>Project Context</span>
          </button>
          <button
            type="button"
            className={`rail-tab ${tab === 'refs' ? 'active' : ''}`}
            onClick={() => setTab('refs')}
          >
            <BookMarked size={14} />
            <span>References</span>
            <span className="rail-count">{draft.references.length}</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {tab === 'brief' ? (
            <>
              <p className="field-help">
                Everything here is automatically shared with the AI whenever you ask
                for synonyms, rephrasing, tense shifts, or Arabic translation — so
                it understands your paper, keeps your exact terms, and matches your
                target style.
              </p>

              <div className="field-group">
                <label htmlFor="mem-project">Project / Paper Topic</label>
                <input
                  id="mem-project"
                  type="text"
                  value={draft.projectName}
                  onChange={(e) =>
                    setDraft({ ...draft, projectName: e.target.value })
                  }
                  placeholder="e.g. Deep Learning for Early Detection of Diabetic Retinopathy"
                />
              </div>

              <div className="field-group">
                <label htmlFor="mem-objective">
                  Research Summary, Goals & Methodology
                </label>
                <textarea
                  id="mem-objective"
                  className="modal-textarea"
                  rows={4}
                  value={draft.objective}
                  onChange={(e) =>
                    setDraft({ ...draft, objective: e.target.value })
                  }
                  placeholder="Describe what your paper studies, the dataset/methods you use, and the main contribution you want to emphasize..."
                />
              </div>

              <div className="field-group">
                <label htmlFor="mem-style">Citation Style</label>
                <select
                  id="mem-style"
                  value={draft.citationStyle}
                  onChange={(e) =>
                    setDraft({ ...draft, citationStyle: e.target.value })
                  }
                >
                  {CITATION_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="mem-rules">
                  Writing Rules & Protected Terminology
                </label>
                <textarea
                  id="mem-rules"
                  className="modal-textarea"
                  rows={3}
                  value={draft.writingRules}
                  onChange={(e) =>
                    setDraft({ ...draft, writingRules: e.target.value })
                  }
                  placeholder='e.g. "Use British English. Keep passive voice in Methods. Never change model names (ResNet-50, F1-score) or dataset names."'
                />
              </div>
            </>
          ) : (
            <>
              <div className="refs-toolbar">
                <p className="field-help">
                  Attach reference papers, abstracts, or key excerpts so the AI
                  knows the background literature and terminology you are building on.
                </p>
                <div className="refs-toolbar-btns">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => refFileInput.current?.click()}
                  >
                    <Upload size={14} />
                    <span>Import .docx / .txt</span>
                  </button>
                  <button
                    type="button"
                    className="apply-btn"
                    onClick={() => setShowAddForm((s) => !s)}
                  >
                    <FilePlus2 size={14} />
                    <span>Paste Reference</span>
                  </button>
                </div>
              </div>

              {showAddForm && (
                <div className="ref-add-box">
                  <div className="field-group">
                    <label htmlFor="ref-label">Reference Label</label>
                    <input
                      id="ref-label"
                      type="text"
                      value={newLabel}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder="e.g. Ref [1] — Chen et al. (2024) Baseline Paper"
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="ref-cite">Full Citation / DOI (optional)</label>
                    <input
                      id="ref-cite"
                      type="text"
                      value={newCitation}
                      onChange={(e) => setNewCitation(e.target.value)}
                      placeholder="Author, Year, Journal, DOI..."
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="ref-notes">
                      Reference Text, Abstract, or Key Notes
                    </label>
                    <textarea
                      id="ref-notes"
                      className="modal-textarea"
                      rows={5}
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Paste the reference paper's abstract, methods, findings, or excerpts..."
                    />
                  </div>
                  <div className="ref-add-actions">
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setShowAddForm(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="apply-btn"
                      onClick={handleAddReference}
                      disabled={!newLabel.trim() && !newNotes.trim()}
                    >
                      Add to Memory
                    </button>
                  </div>
                </div>
              )}

              {draft.references.length === 0 && !showAddForm ? (
                <div className="refs-empty">
                  <BookMarked size={22} className="empty-icon" />
                  <p>
                    No references attached yet. Paste a reference paper or import a{' '}
                    <code>.docx</code> / <code>.txt</code> file so the AI always has
                    your reference context in memory.
                  </p>
                </div>
              ) : (
                <div className="refs-list">
                  {draft.references.map((ref) => (
                    <div key={ref.id} className="ref-card">
                      <div className="ref-card-head">
                        <div>
                          <strong>{ref.label}</strong>
                          {ref.citation && (
                            <span className="ref-citation">{ref.citation}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="icon-btn subtle"
                          title="Remove reference"
                          onClick={() => handleDeleteRef(ref.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <textarea
                        className="ref-notes-edit"
                        rows={3}
                        value={ref.notes}
                        onChange={(e) =>
                          handleUpdateRefNotes(ref.id, e.target.value)
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="modal-foot">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="apply-btn">
              Save Project Memory
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
