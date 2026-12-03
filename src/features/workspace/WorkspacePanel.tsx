import React from 'react';
import {
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Edit2,
  FileCode,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  MessageSquare,
  Play,
  Plus,
  Search,
  Download,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { shortCommitId } from '../../../lib/git-history';
import { useSandbox } from '../../state/sandbox-store';
import { useHubUi } from '../../state/ui-store';
import { useWorkspace } from '../../state/workspace-store';

export default function WorkspacePanel() {
  const {
    activeFileId,
    activeProjectId,
    addFile,
    addFolder,
    addProject,
    addTask,
    aiCodeAction,
    commitChanges,
    deleteFile,
    deleteFolder,
    deleteProject,
    deleteTask,
    expandedFolders,
    files,
    folders,
    formatCode,
    getGitState,
    exportProjectZip,
    initGitRepo,
    projects,
    renameFile,
    renameFolder,
    renamingFolderId,
    setActiveFileId,
    setActiveProjectId,
    setExpandedFolders,
    setRenamingFolderId,
    setTargetUploadFolderId,
    setWorkspaceTab,
    stageFile,
    tasks,
    updateFileContent,
    updateTask,
    workspaceFileInputRef,
    workspaceTab,
    zipUploadInputRef,
  } = useWorkspace();
  const { isMobileWorkspaceEditorOpen, setIsMobileWorkspaceEditorOpen } = useHubUi();
  const { runCode, setTerminalCode, setTerminalOutput, terminalOutput } = useSandbox();
  return (
    <div className="h-full flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 px-2 lg:px-0">
      {/* Project Header */}
      <div className="flex items-center gap-4 overflow-x-auto pb-2 custom-scrollbar">
        {projects.map((project) => (
          <div key={project.id} className="group relative flex items-center">
            <button
              onClick={() => setActiveProjectId(project.id)}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap border pr-10 ${
                activeProjectId === project.id
                  ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20'
                  : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300 hover:border-slate-700'
              }`}
            >
              {project.name}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                deleteProject(project.id);
              }}
              className="absolute right-2 p-1.5 text-slate-400 hover:text-rose-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity bg-slate-900/50 rounded-lg"
            >
              <X size={12} />
            </button>
          </div>
        ))}
        <button
          onClick={addProject}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-xl text-sm font-bold border border-dashed border-slate-700 flex items-center gap-2"
        >
          <Plus size={14} />
          New Project
        </button>
      </div>

      {activeProjectId ? (
        <div className="flex-1 flex flex-row gap-3 lg:gap-6 min-h-0 overflow-hidden">
          {/* Sidebar/Panel Selector */}
          <div
            className={`w-12 shrink-0 flex-col items-center gap-4 py-4 bg-slate-900 border border-slate-800 rounded-2xl lg:rounded-3xl ${isMobileWorkspaceEditorOpen ? 'hidden lg:flex' : 'flex'}`}
          >
            <button
              onClick={() => setWorkspaceTab('explorer')}
              className={`p-2 rounded-xl transition-all ${workspaceTab === 'explorer' ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' : 'text-slate-600 hover:text-slate-400'}`}
            >
              <Folder size={18} />
            </button>
            <button
              onClick={() => setWorkspaceTab('git')}
              className={`p-2 rounded-xl transition-all ${workspaceTab === 'git' ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' : 'text-slate-600 hover:text-slate-400'}`}
            >
              <GitBranch size={18} />
            </button>
            <button
              onClick={() => setWorkspaceTab('tasks')}
              className={`p-2 rounded-xl transition-all ${workspaceTab === 'tasks' ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30' : 'text-slate-600 hover:text-slate-400'}`}
            >
              <CheckCircle2 size={18} />
            </button>
          </div>

          {/* Dynamic Workspace Panel */}
          <div
            className={`w-full lg:w-72 flex-col shrink-0 min-h-0 ${isMobileWorkspaceEditorOpen ? 'hidden lg:flex' : 'flex'}`}
          >
            {workspaceTab === 'explorer' ? (
              <div className="flex-1 bg-slate-900/40 border border-slate-800 rounded-3xl p-4 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-4 px-2">
                  <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                    Workspace
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => addFolder(activeProjectId!)}
                      title="New Folder"
                      className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 transition-colors"
                    >
                      <FolderPlus size={14} />
                    </button>
                    <button
                      onClick={() => {
                        setTargetUploadFolderId(null);
                        workspaceFileInputRef.current?.click();
                      }}
                      title="Upload Files"
                      className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 transition-colors"
                    >
                      <Upload size={14} />
                    </button>
                    <button
                      onClick={() => addFile(activeProjectId!)}
                      title="New File"
                      className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 transition-colors"
                    >
                      <FilePlus size={14} />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto space-y-1 custom-scrollbar">
                  {/* Folders */}
                  {folders
                    .filter((f) => f.projectId === activeProjectId)
                    .map((folder) => {
                      const isExpanded = expandedFolders.has(folder.id);
                      const folderFiles = files.filter((file) => file.folderId === folder.id);

                      return (
                        <div key={folder.id} className="space-y-1">
                          <div
                            className="group flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl cursor-pointer hover:bg-slate-800/30 text-slate-400 transition-all"
                            onClick={() => {
                              const next = new Set(expandedFolders);
                              if (isExpanded) next.delete(folder.id);
                              else next.add(folder.id);
                              setExpandedFolders(next);
                            }}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <ChevronDown
                                size={14}
                                className={`transition-transform ${isExpanded ? '' : '-rotate-90 text-slate-600'}`}
                              />
                              <Folder size={14} className="text-blue-500/60" />
                              {renamingFolderId === folder.id ? (
                                <input
                                  autoFocus
                                  className="bg-transparent border-none focus:outline-none text-xs font-medium text-slate-200 w-24"
                                  value={folder.name}
                                  onBlur={() => setRenamingFolderId(null)}
                                  onChange={(e) => renameFolder(folder.id, e.target.value)}
                                  onKeyDown={(e) => e.key === 'Enter' && setRenamingFolderId(null)}
                                />
                              ) : (
                                <span className="text-sm font-medium truncate">{folder.name}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTargetUploadFolderId(folder.id);
                                  workspaceFileInputRef.current?.click();
                                }}
                                title="Upload to folder"
                                className="p-1 hover:text-blue-400"
                              >
                                <Upload size={12} />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  addFile(activeProjectId!, folder.id);
                                }}
                                className="p-1 hover:text-blue-400"
                              >
                                <FilePlus size={12} />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setRenamingFolderId(folder.id);
                                }}
                                className="p-1 hover:text-teal-400"
                              >
                                <Edit2 size={12} />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteFolder(folder.id);
                                }}
                                className="p-1 hover:text-rose-400"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="pl-4 space-y-1 border-l border-slate-800 ml-5">
                              {folderFiles.map((file) => (
                                <div
                                  key={file.id}
                                  className={`group flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl cursor-pointer transition-all ${
                                    activeFileId === file.id
                                      ? 'bg-blue-600/10 text-blue-400'
                                      : 'hover:bg-slate-800/50 text-slate-500'
                                  }`}
                                  onClick={() => {
                                    setActiveFileId(file.id);
                                    setIsMobileWorkspaceEditorOpen(true);
                                  }}
                                >
                                  <div className="flex items-center gap-2 truncate">
                                    <FileCode
                                      size={14}
                                      className={
                                        activeFileId === file.id
                                          ? 'text-blue-400'
                                          : 'text-slate-600'
                                      }
                                    />
                                    <span className="text-sm font-medium truncate">
                                      {file.name}
                                    </span>
                                  </div>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      deleteFile(file.id);
                                    }}
                                    className="p-1 hover:text-rose-400 transition-all opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              ))}
                              {folderFiles.length === 0 && (
                                <p className="text-[10px] text-slate-700 italic pl-3">Empty</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  {/* Root Files */}
                  {files
                    .filter((f) => f.projectId === activeProjectId && !f.folderId)
                    .map((file) => (
                      <div
                        key={file.id}
                        className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer transition-all ${
                          activeFileId === file.id
                            ? 'bg-blue-600/10 text-blue-400'
                            : 'hover:bg-slate-800/50 text-slate-500'
                        }`}
                        onClick={() => {
                          setActiveFileId(file.id);
                          setIsMobileWorkspaceEditorOpen(true);
                        }}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <FileCode
                            size={14}
                            className={
                              activeFileId === file.id ? 'text-blue-400' : 'text-slate-600'
                            }
                          />
                          <span className="text-sm font-medium truncate">{file.name}</span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteFile(file.id);
                          }}
                          className="p-1 hover:text-rose-400 transition-all opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                </div>
                <div className="mt-4 pt-4 border-t border-slate-800">
                  <button
                    onClick={() => deleteProject(activeProjectId!)}
                    className="w-full py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 rounded-xl transition-all flex items-center justify-center gap-2"
                  >
                    <Trash2 size={12} />
                    Terminate Project
                  </button>
                </div>
              </div>
            ) : workspaceTab === 'git' ? (
              <div className="flex-1 bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col min-h-0 shadow-lg">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                    Source Control
                  </h3>
                  <GitBranch size={16} className="text-blue-500" />
                </div>

                {!getGitState(activeProjectId!).isInitialized ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center opacity-70">
                    <GitBranch size={32} className="mb-4 text-slate-700" />
                    <p className="text-xs text-slate-500 mb-6 font-medium">
                      Initialize git tracking for version history and remote replication.
                    </p>
                    <button
                      onClick={() => initGitRepo(activeProjectId!)}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-xs font-bold transition-all shadow-lg shadow-blue-600/20"
                    >
                      Initalize Repository
                    </button>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col gap-6 min-h-0">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-500 uppercase">
                          Changes
                        </span>
                        <span className="px-2 py-0.5 bg-slate-800 text-[9px] font-bold text-slate-400 rounded-md">
                          {getGitState(activeProjectId!).stagedFiles.length} Staged
                        </span>
                      </div>
                      <div className="space-y-1 max-h-48 overflow-y-auto custom-scrollbar">
                        {files
                          .filter((f) => f.projectId === activeProjectId)
                          .map((file) => {
                            const isStaged = getGitState(activeProjectId!).stagedFiles.includes(
                              file.id
                            );
                            return (
                              <div
                                key={file.id}
                                className="flex items-center justify-between p-2 hover:bg-slate-800/50 rounded-xl transition-colors group"
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <FileCode size={12} className="text-slate-600" />
                                  <span className="text-xs text-slate-400 truncate">
                                    {file.name}
                                  </span>
                                </div>
                                <button
                                  onClick={() => stageFile(activeProjectId!, file.id)}
                                  className={`p-1 rounded-lg transition-all ${isStaged ? 'bg-teal-500/20 text-teal-400' : 'hover:bg-slate-700 text-slate-600 opacity-100 lg:opacity-0 lg:group-hover:opacity-100'}`}
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <textarea
                        placeholder="Commit message..."
                        id="commit-msg"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 placeholder:text-slate-700 focus:outline-none focus:border-blue-500 min-h-[60px] resize-none"
                      />
                      <button
                        onClick={() => {
                          const msg = (document.getElementById('commit-msg') as HTMLTextAreaElement)
                            .value;
                          if (!msg) return;
                          commitChanges(activeProjectId!, msg);
                          (document.getElementById('commit-msg') as HTMLTextAreaElement).value = '';
                        }}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-xs font-bold transition-all"
                      >
                        Commit to Main
                      </button>
                      <button
                        onClick={() => void exportProjectZip(activeProjectId!)}
                        className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl text-xs font-bold border border-slate-700 transition-all flex items-center justify-center gap-2"
                      >
                        <Download size={14} aria-hidden="true" />
                        Export as .zip
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-4 mt-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase border-b border-slate-800 block pb-2">
                        Commit History
                      </span>
                      {getGitState(activeProjectId!).commits.map((commit) => (
                        <div key={commit.id} className="flex gap-3 relative">
                          <div className="pt-1 flex flex-col items-center">
                            <div className="w-2 h-2 rounded-full bg-blue-500" />
                            <div className="w-[1px] flex-1 bg-slate-800 my-1" />
                          </div>
                          <div className="pb-4 flex-1">
                            <p className="text-xs text-slate-300 font-medium">{commit.message}</p>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-[10px] text-slate-600 font-mono italic">
                                #{shortCommitId(commit.id)}
                              </span>
                              <span className="text-[10px] text-slate-600">
                                {new Date(commit.timestamp).toLocaleTimeString()}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                      {getGitState(activeProjectId!).commits.length === 0 && (
                        <p className="text-[10px] text-slate-700 italic text-center">
                          No history documented.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col min-h-0 shadow-lg overflow-hidden">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                    Tasks & Priority
                  </h3>
                  <button
                    onClick={() => addTask(activeProjectId!)}
                    className="p-1.5 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 rounded-lg transition-all"
                  >
                    <Plus size={16} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar">
                  {tasks
                    .filter((t) => t.projectId === activeProjectId)
                    .map((task) => (
                      <div
                        key={task.id}
                        className="bg-slate-950/50 border border-slate-800/50 rounded-2xl p-4 space-y-3 hover:border-slate-700 transition-colors group"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1">
                            <input
                              className="bg-transparent border-none focus:outline-none text-sm font-bold text-slate-100 w-full"
                              value={task.title}
                              onChange={(e) => updateTask(task.id, { title: e.target.value })}
                            />
                            <textarea
                              placeholder="Add description..."
                              className="bg-transparent border-none focus:outline-none text-[10px] text-slate-500 w-full mt-1 min-h-[40px] resize-none"
                              value={task.description}
                              onChange={(e) => updateTask(task.id, { description: e.target.value })}
                            />
                          </div>
                          <button
                            onClick={() => deleteTask(task.id)}
                            className="p-1 text-slate-600 hover:text-rose-500 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-all"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-900">
                          <div className="flex items-center gap-2">
                            {(['low', 'medium', 'high'] as const).map((p) => (
                              <button
                                key={p}
                                onClick={() => updateTask(task.id, { priority: p })}
                                className={`px-2 py-0.5 rounded-md text-[8px] font-bold uppercase tracking-wider transition-all ${
                                  task.priority === p
                                    ? p === 'high'
                                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                                      : p === 'medium'
                                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                    : 'text-slate-600 hover:text-slate-400'
                                }`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                          <button
                            onClick={() =>
                              updateTask(task.id, {
                                status: task.status === 'completed' ? 'pending' : 'completed',
                              })
                            }
                            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[9px] font-bold transition-all ${
                              task.status === 'completed'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-slate-800 text-slate-500 hover:bg-slate-700'
                            }`}
                          >
                            {task.status === 'completed' ? (
                              <CheckCircle2 size={10} />
                            ) : (
                              <div className="w-2.5 h-2.5 rounded-full border border-slate-600" />
                            )}
                            {task.status === 'completed' ? 'COMPLETED' : 'PENDING'}
                          </button>
                        </div>
                      </div>
                    ))}
                  {tasks.filter((t) => t.projectId === activeProjectId).length === 0 && (
                    <div className="flex flex-col items-center justify-center py-12 text-center opacity-40">
                      <CheckCircle2 size={32} className="mb-3" />
                      <p className="text-xs font-medium">No tasks assigned to this node.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Editor Area */}
          <div
            className={`flex-1 flex-col gap-6 min-w-0 ${isMobileWorkspaceEditorOpen ? 'flex' : 'hidden lg:flex'}`}
          >
            {activeFileId ? (
              <>
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 lg:p-6 flex flex-col min-h-0 shadow-lg relative">
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                      <button
                        onClick={() => setIsMobileWorkspaceEditorOpen(false)}
                        className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-white"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <div className="bg-blue-600/10 p-2 rounded-xl">
                        <FileCode size={18} className="text-blue-500" />
                      </div>
                      <input
                        type="text"
                        value={files.find((f) => f.id === activeFileId)?.name || ''}
                        onChange={(e) => renameFile(activeFileId!, e.target.value)}
                        className="bg-transparent border-none focus:outline-none font-bold text-slate-200 text-sm"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => aiCodeAction('discuss', activeFileId!)}
                        className="px-3 py-1.5 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 rounded-xl text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all"
                      >
                        <MessageSquare size={12} />
                        Discuss
                      </button>
                      <button
                        onClick={formatCode}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-teal-400 rounded-xl text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all"
                      >
                        <Sparkles size={12} />
                        Format
                      </button>
                      <button
                        onClick={() => aiCodeAction('analyze', activeFileId!)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-xl text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all"
                      >
                        <Search size={12} />
                        Analyze
                      </button>
                      <button
                        onClick={() => aiCodeAction('refactor', activeFileId!)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-xl text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all"
                      >
                        <Wand2 size={12} />
                        Refactor
                      </button>
                      <button
                        onClick={() => aiCodeAction('debug', activeFileId!)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-xl text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all"
                      >
                        <Bug size={12} />
                        Debug
                      </button>
                      <button
                        onClick={() => {
                          const content = files.find((f) => f.id === activeFileId)?.content || '';
                          setTerminalCode(content);
                          runCode(content);
                        }}
                        className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[9px] font-bold uppercase tracking-widest flex items-center gap-2 transition-all shadow-lg shadow-blue-600/30"
                      >
                        <Play size={12} />
                        Run
                      </button>
                    </div>
                  </div>

                  <textarea
                    value={files.find((f) => f.id === activeFileId)?.content || ''}
                    onChange={(e) => updateFileContent(activeFileId!, e.target.value)}
                    spellCheck={false}
                    className="flex-1 bg-slate-950/30 border border-slate-800/50 rounded-2xl p-4 lg:p-6 font-mono text-xs lg:text-sm leading-relaxed text-blue-100/80 focus:outline-none focus:border-blue-500 transition-all resize-none shadow-inner custom-scrollbar min-h-[200px]"
                  />
                </div>

                <div className="h-40 bg-slate-900/80 border border-slate-800 rounded-3xl overflow-hidden flex flex-col shadow-xl">
                  <div className="px-6 py-2 border-b border-slate-800 bg-slate-950/50 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      Local Runtime Log
                    </span>
                    <button
                      onClick={() => setTerminalOutput([])}
                      className="text-slate-600 hover:text-slate-400"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <div className="flex-1 p-4 font-mono text-[10px] overflow-y-auto custom-scrollbar">
                    {terminalOutput.map((log, i) => (
                      <div key={i} className="mb-1 text-slate-400">
                        <span className="text-slate-600 mr-2 opacity-50 shrink-0">{i + 1}</span>
                        {log}
                      </div>
                    ))}
                    {terminalOutput.length === 0 && (
                      <p className="text-slate-700 italic">No execution data in buffer.</p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 bg-slate-900/20 border border-dashed border-slate-800 rounded-3xl flex flex-col items-center justify-center text-slate-600 p-8 text-center">
                <FileCode size={48} className="mb-4 opacity-20" />
                <p className="text-sm font-medium">Select or create a file to start developing.</p>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 lg:p-12 opacity-50">
          <div className="w-16 h-16 lg:w-20 lg:h-20 bg-slate-800 rounded-3xl flex items-center justify-center mb-6">
            <FolderOpen size={30} className="text-slate-600 lg:size-40" />
          </div>
          <h3 className="text-lg lg:text-xl font-bold text-slate-300">No Active Workspace</h3>
          <p className="text-xs lg:text-sm max-w-sm mt-2 font-medium leading-relaxed">
            Initialize a new project to start building locally-secured software nodes.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 mt-8">
            <button
              onClick={addProject}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-bold text-sm shadow-xl shadow-blue-600/20 flex items-center gap-2 transition-all"
            >
              <Plus size={18} />
              Initialize Node
            </button>
            <button
              onClick={() => zipUploadInputRef.current?.click()}
              className="px-8 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl font-bold text-sm border border-slate-700 flex items-center gap-2 transition-all"
            >
              <Upload size={18} />
              Import Zip Project
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
