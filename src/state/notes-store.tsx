import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { Note } from '../../types';
import { newId } from '../../lib/id';
import { usePersistedState } from '../../lib/storage';
import { useStableActions } from './use-stable-actions';
import { useTimers } from './use-timers';
import { useHubUi } from './ui-store';

/**
 * The knowledge base: notes, the selected note, and the two ingestion paths that write
 * notes (local files and the GitHub contents API).
 */
function useNotesState() {
  const { setActiveTab, setIsMobileNotesEditorOpen } = useHubUi();

  const [notes, setNotes] = usePersistedState<Note[]>('hub_notes', []);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isGithubModalOpen, setIsGithubModalOpen] = useState(false);
  const [githubConfig, setGithubConfig] = useState({
    url: '',
    owner: '',
    repo: '',
    path: '',
    branch: 'main',
  });
  const [githubImportStatus, setGithubImportStatus] = useState<{
    loading: boolean;
    error: string | null;
    success: boolean;
  }>({
    loading: false,
    error: null,
    success: false,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { scheduleTimer } = useTimers();

  // Selection default once persisted data hydrates.
  useEffect(() => {
    if (!selectedNoteId && notes.length > 0) setSelectedNoteId(notes[0].id);
  }, [notes, selectedNoteId]);

  const addNote = () => {
    const newNote: Note = {
      id: newId(),
      title: 'New Entry',
      content: '',
      updatedAt: Date.now(),
    };
    setNotes((prev) => [newNote, ...prev]);
    setSelectedNoteId(newNote.id);
    setActiveTab('notes');
    setIsMobileNotesEditorOpen(true);
  };

  const updateNote = (id: string, updates: Partial<Note>) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...updates, updatedAt: Date.now() } : n))
    );
  };

  const deleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    // Clearing the selection lets the hydration effect above pick the first remaining
    // note from the updated list, and keeps the updater free of side effects.
    if (selectedNoteId === id) setSelectedNoteId(null);
  };

  const handleFileUpload = (e: { target: { files: FileList | File[] | null } }) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        const newNote: Note = {
          id: newId(),
          title: file.name,
          content: content || 'Empty file',
          updatedAt: Date.now(),
        };
        setNotes((prev) => [newNote, ...prev]);
      };
      reader.readAsText(file);
    });

    // Reset input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGithubImport = async () => {
    const { owner, repo, path, branch } = githubConfig;
    if (!owner || !repo) {
      setGithubImportStatus({
        loading: false,
        error: 'Owner and Repo are required',
        success: false,
      });
      return;
    }

    setGithubImportStatus({ loading: true, error: null, success: false });

    try {
      const url = `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${branch}`;
      const response = await fetch(url);

      if (!response.ok)
        throw new Error(
          'Failed to fetch from GitHub. Ensure repo is public and details are correct.'
        );

      const data = await response.json();
      const filesToImport = Array.isArray(data)
        ? data.filter((item: { type?: string }) => item.type === 'file')
        : [data];

      if (filesToImport.length === 0) {
        throw new Error('No files found at this path.');
      }

      for (const fileMetadata of filesToImport) {
        const fileResponse = await fetch(fileMetadata.download_url);
        const content = await fileResponse.text();

        const newNote: Note = {
          id: newId(),
          title: `[GH] ${fileMetadata.name}`,
          content: content,
          updatedAt: Date.now(),
        };
        setNotes((prev) => [newNote, ...prev]);
      }

      setGithubImportStatus({ loading: false, error: null, success: true });
      scheduleTimer(() => {
        setIsGithubModalOpen(false);
        setGithubImportStatus({ loading: false, error: null, success: false });
      }, 1500);
    } catch (error) {
      setGithubImportStatus({
        loading: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        success: false,
      });
    }
  };

  const selectedNote = notes.find((n) => n.id === selectedNoteId);

  const actions = useStableActions({
    addNote,
    updateNote,
    deleteNote,
    handleFileUpload,
    handleGithubImport,
    setGithubConfig,
    setGithubImportStatus,
    setIsGithubModalOpen,
    setNotes,
    setSelectedNoteId,
  });

  return useMemo(
    () => ({
      notes,
      selectedNoteId,
      selectedNote,
      isGithubModalOpen,
      githubConfig,
      githubImportStatus,
      fileInputRef,
      ...actions,
    }),
    [
      notes,
      selectedNoteId,
      selectedNote,
      isGithubModalOpen,
      githubConfig,
      githubImportStatus,
      actions,
    ]
  );
}

export type NotesValue = ReturnType<typeof useNotesState>;

const NotesContext = createContext<NotesValue | null>(null);

export function NotesProvider({ children }: { children: ReactNode }) {
  const value = useNotesState();
  return <NotesContext.Provider value={value}>{children}</NotesContext.Provider>;
}

export function useNotes(): NotesValue {
  const context = useContext(NotesContext);
  if (!context) throw new Error('useNotes() must be used inside <HubProvider>');
  return context;
}
