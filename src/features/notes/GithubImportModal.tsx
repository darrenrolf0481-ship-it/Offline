import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Download, Github, RefreshCcw, X } from 'lucide-react';
import { useNotes } from '../../state/notes-store';
import { useModalDialog } from '../../components/use-modal-dialog';

const TITLE_ID = 'github-import-dialog-title';

export default function GithubImportModal() {
  const {
    githubConfig,
    githubImportStatus,
    handleGithubImport,
    setGithubConfig,
    setIsGithubModalOpen,
  } = useNotes();
  // An import in flight must finish; Escape waits until the dialog is dismissable again.
  const { dialogProps, dialogRef } = useModalDialog({
    onClose: () => setIsGithubModalOpen(false),
    titleId: TITLE_ID,
    dismissable: !githubImportStatus.loading,
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 lg:p-8 bg-[#0b0e14]/80 backdrop-blur-md"
      onClick={() => !githubImportStatus.loading && setIsGithubModalOpen(false)}
    >
      <motion.div
        ref={dialogRef}
        {...dialogProps}
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <h3 id={TITLE_ID} className="text-xl font-bold flex items-center gap-2">
            <Github className="text-white" size={24} />
            GitHub Import
          </h3>
          {!githubImportStatus.loading && (
            <button
              onClick={() => setIsGithubModalOpen(false)}
              aria-label="Close GitHub import"
              className="p-2 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Paste GitHub URL
            </label>
            <input
              type="text"
              placeholder="https://github.com/owner/repo"
              value={githubConfig.url}
              onChange={(e) => {
                const url = e.target.value;
                const match = url.match(/github\.com\/([^\/]+)\/([^\/\.]+(?:\.git)?)/);
                if (match) {
                  let repo = match[2];
                  if (repo.endsWith('.git')) repo = repo.slice(0, -4);
                  setGithubConfig((prev) => ({
                    ...prev,
                    url,
                    owner: match[1],
                    repo: repo,
                  }));
                } else {
                  setGithubConfig((prev) => ({ ...prev, url }));
                }
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                Username / Org
              </label>
              <input
                type="text"
                placeholder="e.g. facebook"
                value={githubConfig.owner}
                onChange={(e) => setGithubConfig((prev) => ({ ...prev, owner: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                Repository
              </label>
              <input
                type="text"
                placeholder="e.g. react"
                value={githubConfig.repo}
                onChange={(e) => setGithubConfig((prev) => ({ ...prev, repo: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Path (File or Folder)
            </label>
            <input
              type="text"
              placeholder="README.md or src/components"
              value={githubConfig.path}
              onChange={(e) => setGithubConfig((prev) => ({ ...prev, path: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">
              Branch
            </label>
            <input
              type="text"
              placeholder="main or master"
              value={githubConfig.branch}
              onChange={(e) => setGithubConfig((prev) => ({ ...prev, branch: e.target.value }))}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          {githubImportStatus.error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-xs">
              {githubImportStatus.error}
            </div>
          )}

          {githubImportStatus.success && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 size={14} />
              Successfully imported files!
            </div>
          )}
        </div>

        <div className="p-6 bg-slate-950 border-t border-slate-800 flex justify-end gap-3">
          <button
            disabled={githubImportStatus.loading}
            onClick={() => setIsGithubModalOpen(false)}
            className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-2 px-6 rounded-xl transition-all disabled:opacity-50 text-sm"
          >
            Cancel
          </button>
          <button
            onClick={handleGithubImport}
            disabled={githubImportStatus.loading || !githubConfig.owner || !githubConfig.repo}
            className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-6 rounded-xl transition-all disabled:opacity-50 text-sm flex items-center gap-2"
          >
            {githubImportStatus.loading ? (
              <>
                <RefreshCcw size={16} className="animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Download size={16} />
                Import Now
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
