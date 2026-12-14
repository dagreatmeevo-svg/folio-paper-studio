import { Profile } from './Profile';
import { archive } from '../lib/storage';
import { Chapters } from './PaperTools';
import { PdfLibrary, References } from './Research';
import { pulse } from '../lib/device';
import { UserRound } from 'lucide-react';
import { Studio } from './Revision';
import { useState, useRef } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  FileText,
  Folder,
  FolderPlus,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Upload,
  X,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { AppSettings, PaperDoc } from '../types';

import { countWords } from '../lib/diffUtil';
import { Observatory } from './Observatory';

export type Project = { id: string; name: string; order?: string[] };
export type Page = 'Dashboard' | 'Projects' | 'Rephrase' | 'Papers' | 'Profile' | 'Editor';
type Props = {
  trash: PaperDoc[];
  recover: (d: PaperDoc) => void;
  remove: (id: string) => void;
  shared: string;
  clearShared: () => void;
  page: Page;
  navigate: (page: Page) => void;
  docs: PaperDoc[];
  active: PaperDoc;
  projects: Project[];
  saveProjects: (projects: Project[]) => void;
  projectId: string;
  choose: (id: string) => void;
  edit: (doc: PaperDoc) => void;
  open: (id: string) => void;
  create: (content?: string) => void;
  upload: () => void;
  configure: () => void;
  exit: () => void;
  settings: AppSettings;
  notify: (message: string) => void;
  install?: () => void;
};
const tabs = [
  ['Dashboard', LayoutDashboard],
  ['Projects', Folder],
  ['Rephrase', Sparkles],
  ['Papers', FileText],
  ['Profile', UserRound],
] as const;

export function Workspace(props: Props) {
  const {
    page,
    navigate,
    docs,
    active,
    projects,
    saveProjects,
    projectId,
    choose,
    edit,
    open,
    create,
    upload,
    configure,
    exit,
    install,
  } = props;
  const [section, view] = useState('Papers');
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const [query, search] = useState('');
  const [stars, filterStars] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [rename, setRename] = useState(false);
  const [moving, move] = useState<PaperDoc | null>(null);
  const project = projects.find((p) => p.id === projectId);
  const scroll = useRef<HTMLElement>(null);
  const home = page === 'Dashboard';
  const go = (next: Page, id = '') => {
    pulse();
    view('Papers');
    scroll.current?.scrollTo(0, 0);
    choose(id);
    navigate(next);
    search('');
    filterStars(false);
  };
  const matches =
    page === 'Editor' || page === 'Rephrase'
      ? []
      : docs
          .filter(
            (d) =>
              (!project || project.id === d.projectId) &&
              (!stars || d.starred) &&
              (!query.trim() ||
                [
                  d.title,
                  d.content,
                  d.notes,
                  projects.find((p) => p.id === d.projectId)?.name,
                  JSON.stringify(d.memory || {}),
                  ...(d.tasks || []).map((t) => t.title),
                ].some((v) => v?.toLowerCase().includes(query.toLowerCase().trim()))),
          )
          .sort((a, b) => b.updatedAt - a.updatedAt);
  const newProject = () => {
    setRename(false);
    setDraft('');
  };
  const duplicate = projects.some(
    (p) => p.name.toLowerCase() === draft?.trim().toLowerCase() && (!rename || p.id !== projectId),
  );
  const links = tabs.map(([name, Icon]) => (
    <button key={name} aria-current={name === page ? 'page' : undefined} onClick={() => go(name)}>
      <Icon size={19} />
      {name === 'Rephrase'
        ? 'AI Studio'
        : name === 'Papers'
          ? 'Library'
          : name === 'Dashboard'
            ? 'Home'
            : name}
    </button>
  ));
  return (
    <div className="workspace" hidden={page === 'Editor'}>
      <aside className="sidebar">
        <div className="wordmark">
          <img src="./icon.svg" alt="" />
          Folio
        </div>
        <nav>{links}</nav>
        <div className="side-label">
          Projects
          <button aria-label="Create project" onClick={newProject}>
            <Plus size={18} />
          </button>
        </div>
        <div className="side-list">
          {projects.map((p) => (
            <button key={p.id} onClick={() => go('Projects', p.id)}>
              <Folder size={16} />
              <span>{p.name}</span>
            </button>
          ))}
          {!projects.length && (
            <button onClick={newProject}>
              <FolderPlus size={17} />
              New project
            </button>
          )}
        </div>
        <div className="side-base">
          {install && <button onClick={install}>Install Folio</button>}
          <button onClick={configure}>
            <Settings size={18} />
            Settings
          </button>
          <button onClick={exit}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
      <main
        ref={scroll}
        className="home-scroll"
        onTouchStart={(e) => {
          const t = e.touches[0];
          swipe.current = (e.target as HTMLElement).closest(
            'input,textarea,select,button,.matrix,.tools,.modal-backdrop',
          )
            ? null
            : { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0],
            start = swipe.current;
          swipe.current = null;
          if (!start || Math.abs(t.clientY - start.y) > 45 || Math.abs(t.clientX - start.x) < 95)
            return;
          const next =
            tabs[tabs.findIndex(([name]) => name === page) + (t.clientX < start.x ? 1 : -1)];
          if (next) go(next[0]);
        }}
      >
        <div className="home-inner">
          <header className="phone-head">
            <div className="wordmark">
              <img src="./icon.svg" alt="" />
              Folio
            </div>
            {install && <button onClick={install}>Install</button>}
            <button aria-label="Settings" onClick={configure}>
              <Settings size={19} />
            </button>
            <button aria-label="Sign out" onClick={exit}>
              <LogOut size={18} />
            </button>
          </header>
          {project && (
            <button className="back" onClick={() => go('Projects')}>
              <ChevronLeft size={16} />
              All projects
            </button>
          )}
          <div className="home-head">
            <h1>
              {project?.name ||
                (page === 'Rephrase' ? 'AI Studio' : page === 'Papers' ? 'Library' : page)}
            </h1>
            {page === 'Projects' && !project ? (
              <button className="solid" onClick={newProject}>
                <Plus />
                New project
              </button>
            ) : (
              page !== 'Rephrase' &&
              page !== 'Profile' &&
              (page !== 'Papers' || section === 'Papers') && (
                <button className="solid" onClick={() => create()}>
                  <Plus />
                  New paper
                </button>
              )
            )}
          </div>
          <div hidden={page !== 'Profile'}>
            <Profile
              state={{ ...archive(docs, projects, props.trash), active: active.id }}
              configure={configure}
              exit={exit}
            />
          </div>
          {page === 'Papers' && (
            <>
              <div className="tools library-tabs">
                <div className="row">
                  {['Papers', 'PDFs', 'References', 'Trash'].map((t) => (
                    <button key={t} aria-pressed={section === t} onClick={() => view(t)}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              {section === 'PDFs' && <PdfLibrary />}
              {section === 'References' && <References {...props} />}
              {section === 'Trash' && (
                <section className="tools">
                  <h2>Trash</h2>
                  {!props.trash.length && <p>No deleted papers.</p>}
                  {props.trash.map((d) => (
                    <div className="row" key={d.id}>
                      <span>{d.title}</span>
                      <button onClick={() => props.recover(d)}>Restore</button>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
          <div hidden={page !== 'Rephrase'}>
            <Studio {...props} />
          </div>
          {project && (
            <Chapters
              project={project}
              docs={docs.filter((d) => d.projectId === project.id)}
              open={open}
              save={(p) => saveProjects(projects.map((x) => (x.id === p.id ? p : x)))}
            />
          )}
          {home && (
            <>
              <section className="resume">
                <Observatory />
                <div className="resume-text">
                  <span>
                    <FileText size={16} />
                    Last opened
                  </span>
                  <h2 dir="auto">{active.title || 'Untitled paper'}</h2>
                  <p>
                    {countWords(active.content).toLocaleString()} words ·{' '}
                    {active.memory?.references.length || 0} references
                  </p>
                  {!!active.goal && (
                    <progress
                      aria-label="Word goal"
                      value={countWords(active.content)}
                      max={active.goal}
                    />
                  )}
                  <button onClick={() => open(active.id)}>
                    Continue writing <ArrowRight size={17} />
                  </button>
                </div>
              </section>
              <div className="launchers">
                <button onClick={newProject}>
                  <FolderPlus />
                  New project
                </button>
                <button onClick={upload}>
                  <Upload />
                  Import paper
                </button>
                <button onClick={() => go('Rephrase')}>
                  <Sparkles />
                  Guided revision
                </button>
              </div>
            </>
          )}
          {page === 'Projects' && !project ? (
            <div className="project-grid">
              {!projects.length && (
                <section className="blank">
                  <FolderPlus />
                  <h2>Organize your research</h2>
                  <p>
                    Create a project to group related papers. You can move existing papers into it
                    at any time.
                  </p>
                  <button onClick={newProject} className="solid">
                    Create a project
                  </button>
                </section>
              )}
              {projects.map((p) => {
                const papers = docs.filter((d) => d.projectId === p.id);
                return (
                  <button key={p.id} onClick={() => go('Projects', p.id)}>
                    <Folder size={27} />
                    <strong>{p.name}</strong>
                    <span>
                      {papers.length} {papers.length === 1 ? 'paper' : 'papers'} ·{' '}
                      {papers.reduce((n, d) => n + countWords(d.content), 0).toLocaleString()} words
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            page !== 'Rephrase' &&
            page !== 'Profile' &&
            (page !== 'Papers' || section === 'Papers') && (
              <>
                {project && (
                  <div className="project-tools">
                    <button onClick={upload}>
                      <Upload />
                      Import
                    </button>
                    <button
                      onClick={() => {
                        setRename(true);
                        setDraft(project.name);
                      }}
                    >
                      <Pencil />
                      Rename
                    </button>
                    <button
                      onClick={() => {
                        if (confirm('Remove this project? Its papers will stay in All papers.')) {
                          docs
                            .filter((d) => d.projectId === project.id)
                            .forEach((d) => edit({ ...d, projectId: undefined }));
                          saveProjects(projects.filter((p) => p.id !== project.id));
                          go('Projects');
                        }
                      }}
                    >
                      <Trash2 />
                      Remove
                    </button>
                  </div>
                )}
                {home ? (
                  <div className="recent-head">
                    <h2>Recent papers</h2>
                    <button onClick={() => go('Papers')}>
                      View all <ArrowRight size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="filter-row">
                    <label className="search">
                      <Search size={18} />
                      <input
                        type="search"
                        placeholder="Search your library"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    <button
                      aria-pressed={stars}
                      aria-label="Only starred papers"
                      onClick={() => filterStars(!stars)}
                    >
                      <Star fill={stars ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                )}
                <div className="paper-list">
                  {!matches.length && (
                    <p>
                      {query || stars
                        ? 'No papers match these filters.'
                        : 'Create or import a paper, or use the folder button in All papers to move one here.'}
                    </p>
                  )}
                  {matches.slice(0, home ? 5 : undefined).map((d) => (
                    <div className="library-row" key={d.id}>
                      <button className="open-paper" onClick={() => open(d.id)}>
                        <FileText />
                        <span>
                          <strong dir="auto">{d.title || 'Untitled paper'}</strong>
                          <small>
                            {projects.find((p) => p.id === d.projectId)?.name || 'Unfiled'} ·{' '}
                            {countWords(d.content).toLocaleString()} words ·{' '}
                            {new Date(d.updatedAt).toLocaleDateString()}
                          </small>
                        </span>
                      </button>
                      {page === 'Papers' && docs.length > 1 && (
                        <button aria-label="Move to trash" onClick={() => props.remove(d.id)}>
                          <Trash2 size={17} />
                        </button>
                      )}
                      <button
                        title="Move to project"
                        aria-label="Move to project"
                        onClick={() => move(d)}
                      >
                        <Folder size={18} />
                      </button>
                      <button
                        title="Star paper"
                        aria-label="Star paper"
                        aria-pressed={!!d.starred}
                        onClick={() => edit({ ...d, starred: !d.starred })}
                      >
                        <Star size={18} fill={d.starred ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )
          )}
        </div>
      </main>
      <nav className="bottom-nav">{links}</nav>
      {(draft !== null || moving) && (
        <div className="modal-backdrop">
          <div
            className="project-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={moving ? 'Move paper' : 'Project name'}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                move(null);
                setDraft(null);
              }
            }}
          >
            <button
              className="close"
              aria-label="Close"
              onClick={() => {
                move(null);
                setDraft(null);
              }}
            >
              <X />
            </button>
            {moving && draft === null ? (
              <>
                <h2>Move to project</h2>
                {[{ id: '', name: 'Unfiled' }, ...projects].map((p) => (
                  <button
                    className="destination"
                    key={p.id}
                    onClick={() => {
                      edit({ ...moving, projectId: p.id || undefined });
                      move(null);
                      props.notify('Paper moved');
                    }}
                  >
                    <Folder size={18} />
                    {p.name}
                  </button>
                ))}
                <button className="destination" onClick={newProject}>
                  <Plus size={18} />
                  New project
                </button>
              </>
            ) : null}
            {draft !== null && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim() || duplicate) return;
                  const entry = {
                    id: rename ? projectId : 'project-' + Date.now(),
                    name: draft.trim(),
                    order: rename ? project?.order : undefined,
                  };
                  saveProjects(
                    rename
                      ? projects.map((p) => (p.id === entry.id ? entry : p))
                      : [entry, ...projects],
                  );
                  if (moving) edit({ ...moving, projectId: entry.id });
                  move(null);
                  setDraft(null);
                  go('Projects', entry.id);
                }}
              >
                <h2>{rename ? 'Rename project' : 'New project'}</h2>
                <label>
                  Project name
                  <input
                    autoFocus
                    maxLength={90}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="e.g. Literature review"
                  />
                </label>
                {duplicate && <p>That name is already in use.</p>}
                <button className="solid" disabled={!draft.trim() || duplicate}>
                  {rename ? 'Save changes' : 'Create project'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
