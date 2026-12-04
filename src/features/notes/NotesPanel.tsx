import React from 'react';
import { ArrowLeft, FileText, Monitor, Trash2 } from 'lucide-react';
import { useNotes } from '../../state/notes-store';
import { useHubUi } from '../../state/ui-store';

export default function NotesPanel() {
  const { deleteNote, notes, selectedNote, selectedNoteId, setSelectedNoteId, updateNote } =
    useNotes();
  const { isMobileNotesEditorOpen, setIsMobileNotesEditorOpen } = useHubUi();
  return (
    <div className="h-full flex flex-col lg:flex-row gap-4 lg:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Note List */}
      <div
        className={`w-full lg:w-72 flex flex-col gap-4 ${isMobileNotesEditorOpen ? 'hidden lg:flex' : 'flex'}`}
      >
        <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
          {notes.map((note) => (
            <div key={note.id} className="relative group">
              <button
                onClick={() => {
                  setSelectedNoteId(note.id);
                  setIsMobileNotesEditorOpen(true);
                }}
                className={`w-full text-left p-4 pr-12 rounded-2xl transition-all border ${
                  selectedNoteId === note.id
                    ? 'bg-blue-600/10 border-blue-500/50'
                    : 'bg-slate-900/40 border-slate-800 hover:border-slate-700'
                }`}
              >
                <h4 className="font-bold text-slate-200 truncate">{note.title || 'Untitled'}</h4>
                <p className="text-xs text-slate-500 mt-1">
                  {new Date(note.updatedAt).toLocaleDateString()}
                </p>
              </button>
              <button
                onClick={() => deleteNote(note.id)}
                aria-label={`Delete ${note.title || 'untitled note'}`}
                className="absolute right-3 top-4 p-1 rounded text-slate-500 hover:text-red-400 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-all"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
          {notes.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center opacity-30">
              <FileText size={40} className="mb-2" />
              <p className="text-sm">Knowledge base is empty</p>
            </div>
          )}
        </div>
      </div>

      {/* Note Editor */}
      <div
        className={`flex-1 bg-slate-900/40 border border-slate-800 rounded-2xl lg:rounded-3xl p-4 lg:p-8 flex flex-col ${isMobileNotesEditorOpen ? 'flex' : 'hidden lg:flex'}`}
      >
        {selectedNote ? (
          <>
            <div className="flex items-center gap-4 mb-4 lg:hidden">
              <button
                onClick={() => setIsMobileNotesEditorOpen(false)}
                aria-label="Back to note list"
                className="p-2 text-slate-400 hover:text-white bg-slate-800 rounded-xl"
              >
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
              <span className="font-bold text-sm text-slate-500 uppercase tracking-widest truncate">
                {selectedNote.title || 'Untitled'}
              </span>
            </div>
            <input
              type="text"
              value={selectedNote.title}
              onChange={(e) => updateNote(selectedNote.id, { title: e.target.value })}
              placeholder="Entry Title..."
              aria-label="Entry title"
              className="bg-transparent text-xl lg:text-2xl font-bold focus:outline-none mb-4 lg:mb-6 text-slate-100 border-b border-slate-800/50 pb-4"
            />
            <textarea
              value={selectedNote.content}
              onChange={(e) => updateNote(selectedNote.id, { content: e.target.value })}
              placeholder="Start recording local intelligence data..."
              aria-label="Entry content"
              className="flex-1 bg-transparent resize-none focus:outline-none text-slate-400 leading-relaxed text-base lg:text-lg"
            />
            <label className="mt-4 flex items-center gap-3 text-xs text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={!!selectedNote.agentVisible}
                onChange={(e) => updateNote(selectedNote.id, { agentVisible: e.target.checked })}
                className="h-4 w-4 accent-teal-500"
              />
              <span>
                Share with agents
                <span className="block text-[10px] text-slate-600">
                  Agents with Knowledge Base access can search and read this note.
                </span>
              </span>
            </label>
            <div className="mt-4 pt-4 border-t border-slate-800/50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2 text-[10px] text-slate-500 font-mono uppercase tracking-widest">
              <span>Node ID: {selectedNote.id}</span>
              <span>Last Synced: {new Date(selectedNote.updatedAt).toLocaleTimeString()}</span>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-slate-600">
            <Monitor size={48} className="mb-4 opacity-20" />
            <p className="text-base lg:text-lg font-medium opacity-50 text-center">
              Select an entry from the knowledge base or create a new one.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
