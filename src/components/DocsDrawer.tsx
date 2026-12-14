import React from 'react';
import { FilePlus2, FileText, Trash2, Upload, X } from 'lucide-react';
import type { PaperDoc } from '../types';
import { countWords } from '../lib/diffUtil';

interface DocsDrawerProps {
  open: boolean;
  docs: PaperDoc[];
  activeId: string;
  onSelectDoc: (id: string) => void;
  onNewDoc: () => void;
  onDeleteDoc: (id: string) => void;
  onTriggerImport: () => void;
  onClose: () => void;
}

export const DocsDrawer: React.FC<DocsDrawerProps> = ({
  open,
  docs,
  activeId,
  onSelectDoc,
  onNewDoc,
  onDeleteDoc,
  onTriggerImport,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h2>My Papers</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close library"
          >
            <X size={17} />
          </button>
        </div>

        <div className="drawer-actions">
          <button
            type="button"
            className="apply-btn"
            onClick={() => {
              onNewDoc();
              onClose();
            }}
          >
            <FilePlus2 size={15} />
            <span>New Paper</span>
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              onTriggerImport();
              onClose();
            }}
          >
            <Upload size={15} />
            <span>Import .docx</span>
          </button>
        </div>

        <div className="drawer-list">
          {docs.map((doc) => {
            const isActive = doc.id === activeId;
            return (
              <div
                key={doc.id}
                className={`doc-row ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onSelectDoc(doc.id);
                  onClose();
                }}
              >
                <FileText size={16} className="doc-row-icon" />
                <div className="doc-row-meta">
                  <strong>{doc.title || 'Untitled Paper'}</strong>
                  <span>
                    {countWords(doc.content)} words ·{' '}
                    {new Date(doc.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                {docs.length > 1 && (
                  <button
                    type="button"
                    className="icon-btn subtle"
                    title="Move to trash"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDoc(doc.id);
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
