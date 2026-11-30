import React from 'react';
import { createRoot } from 'react-dom/client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  Github,
  History,
  Menu,
  Plus,
  RefreshCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  X,
  Bot,
  FileText,
  FolderOpen,
  LayoutDashboard,
  MessageSquare,
  Terminal,
} from 'lucide-react';

import { SidebarItem } from './src/components/Shared';
import { DRAWER_ID, DRAWER_TITLE_ID, useDrawer } from './src/components/use-drawer';
import { HubProvider } from './src/state/hub-store';
import { useAgents } from './src/state/agents-store';
import { useChat } from './src/state/chat-store';
import { useLlm } from './src/state/llm-store';
import { useNotes } from './src/state/notes-store';
import { useHubUi } from './src/state/ui-store';
import { useWorkspace } from './src/state/workspace-store';
import SettingsModal from './src/features/settings/SettingsModal';
import DownloadModal from './src/features/models/DownloadModal';
import AgencyImportModal from './src/features/agents/AgencyImportModal';
import GithubImportModal from './src/features/notes/GithubImportModal';
import DashboardPanel from './src/features/dashboard/DashboardPanel';
import AssistantPanel from './src/features/assistant/AssistantPanel';
import TerminalPanel from './src/features/sandbox/TerminalPanel';
import SentinelPanel from './src/features/sentinel/SentinelPanel';
import AgentsPanel from './src/features/agents/AgentsPanel';
import WorkspacePanel from './src/features/workspace/WorkspacePanel';
import NotesPanel from './src/features/notes/NotesPanel';

const HubShell = () => {
  const {
    activeTab,
    isDownloadModalOpen,
    isSettingsOpen,
    isSidebarOpen,
    setActiveTab,
    setIsSettingsOpen,
    setIsSidebarOpen,
  } = useHubUi();
  const { drawerRef, isDesktop, isDrawerHidden, isDrawerModal, menuButtonRef } = useDrawer(
    isSidebarOpen,
    setIsSidebarOpen
  );
  const { connectionStatus, llmConfig } = useLlm();
  const { addNote, fileInputRef, handleFileUpload, isGithubModalOpen, setIsGithubModalOpen } =
    useNotes();
  const {
    chatHistory,
    isViewingHistory,
    setIsViewingHistory,
    setSelectedSessionId,
    summarizeChat,
  } = useChat();
  const {
    activeProjectId,
    handleWorkspaceFileUpload,
    handleZipUpload,
    targetUploadFolderId,
    workspaceFileInputRef,
    zipUploadInputRef,
  } = useWorkspace();
  const { isAgencyImportModalOpen } = useAgents();

  return (
    <div className="flex h-screen bg-[#0b0e14] text-slate-200 font-sans selection:bg-blue-500/30 overflow-hidden">
      {/* Hidden Workspace File Input */}
      <input
        type="file"
        ref={workspaceFileInputRef}
        onChange={(e) =>
          activeProjectId && handleWorkspaceFileUpload(e, activeProjectId, targetUploadFolderId)
        }
        className="hidden"
        multiple
        accept=".txt,.md,.json,.js,.jsx,.ts,.tsx,.py,.rb,.go,.rs,.sh,.css,.html"
      />
      <input
        type="file"
        ref={zipUploadInputRef}
        onChange={handleZipUpload}
        className="hidden"
        accept=".zip"
      />
      {/* Sidebar Overlay (Mobile) */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        ref={drawerRef}
        id={DRAWER_ID}
        initial={false}
        animate={
          isDesktop
            ? { x: 0, width: 288, opacity: 1 }
            : {
                x: isSidebarOpen ? 0 : -300,
                width: isSidebarOpen ? 288 : 0,
                opacity: isSidebarOpen ? 1 : 0,
              }
        }
        inert={isDrawerHidden}
        aria-hidden={isDrawerHidden || undefined}
        role={isDrawerModal ? 'dialog' : undefined}
        aria-modal={isDrawerModal || undefined}
        aria-labelledby={isDrawerModal ? DRAWER_TITLE_ID : undefined}
        className={`fixed lg:relative inset-y-0 left-0 z-50 flex flex-col p-6 bg-[#0f1219] border-r border-slate-800 transition-all lg:translate-x-0 lg:w-72 lg:opacity-100 ${isSidebarOpen ? 'w-72' : 'w-0 overflow-hidden lg:w-72'}`}
      >
        <div className="flex items-center justify-between mb-10 px-2 min-w-[240px]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h1 id={DRAWER_TITLE_ID} className="font-bold text-lg leading-tight tracking-tight">
                Offline Hub
              </h1>
              <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">
                Local Core
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-2 text-slate-500 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex-1 space-y-2 min-w-[240px]">
          <SidebarItem
            icon={LayoutDashboard}
            label="Dashboard"
            active={activeTab === 'dashboard'}
            onClick={() => {
              setActiveTab('dashboard');
              setIsSidebarOpen(false);
            }}
          />
          <SidebarItem
            icon={MessageSquare}
            label="Local Assistant"
            active={activeTab === 'assistant'}
            onClick={() => {
              setActiveTab('assistant');
              setIsSidebarOpen(false);
            }}
          />
          <SidebarItem
            icon={Bot}
            label="Autonomous Agents"
            active={activeTab === 'agents'}
            onClick={() => {
              setActiveTab('agents');
              setIsSidebarOpen(false);
            }}
          />
          <SidebarItem
            icon={FileText}
            label="Knowledge Base"
            active={activeTab === 'notes'}
            onClick={() => {
              setActiveTab('notes');
              setIsSidebarOpen(false);
            }}
          />
          <SidebarItem
            icon={Terminal}
            label="Code Sandbox"
            active={activeTab === 'terminal'}
            onClick={() => {
              setActiveTab('terminal');
              setIsSidebarOpen(false);
            }}
          />
          <SidebarItem
            icon={ShieldCheck}
            label="Secure Sentinel"
            active={activeTab === 'sentinel'}
            onClick={() => {
              setActiveTab('sentinel');
              setIsSidebarOpen(false);
            }}
          />
          <SidebarItem
            icon={FolderOpen}
            label="Workspace"
            active={activeTab === 'workspace'}
            onClick={() => {
              setActiveTab('workspace');
              setIsSidebarOpen(false);
            }}
          />
        </nav>

        <div className="mt-auto space-y-4 pt-6 border-t border-slate-800 min-w-[240px]">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-colors ${
              connectionStatus === 'connected'
                ? 'text-emerald-400 bg-emerald-500/5 border-emerald-500/20'
                : connectionStatus === 'checking'
                  ? 'text-amber-400 bg-amber-500/5 border-amber-500/20'
                  : 'text-rose-400 bg-rose-500/5 border-rose-500/20'
            }`}
          >
            {connectionStatus === 'connected' ? (
              <ShieldCheck size={18} />
            ) : connectionStatus === 'checking' ? (
              <RefreshCcw size={18} className="animate-spin" />
            ) : (
              <AlertCircle size={18} />
            )}
            <div className="flex flex-col overflow-hidden">
              <span className="text-xs font-semibold truncate">
                {connectionStatus === 'connected'
                  ? 'LLM Connected'
                  : connectionStatus === 'checking'
                    ? 'Connecting...'
                    : 'LLM Offline'}
              </span>
              <span className="text-[9px] opacity-70 truncate uppercase font-bold tracking-wider">
                {llmConfig.model}
              </span>
            </div>
          </div>
          <SidebarItem
            icon={Settings}
            label="System Config"
            active={isSettingsOpen}
            onClick={() => {
              setIsSettingsOpen(true);
              setIsSidebarOpen(false);
            }}
          />
        </div>
      </motion.aside>

      {/* Main Content */}
      <main inert={isDrawerModal} className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 border-b border-slate-800 flex items-center justify-between px-4 lg:px-8 bg-[#0b0e14]/50 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-2 lg:gap-4 overflow-hidden">
            <button
              ref={menuButtonRef}
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open navigation menu"
              aria-controls={DRAWER_ID}
              aria-expanded={isSidebarOpen}
              className="lg:hidden p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-xl transition-all"
            >
              <Menu size={20} />
            </button>
            <h2 className="text-base lg:text-lg font-bold capitalize truncate">
              {activeTab.replace('-', ' ')}
            </h2>
            {activeTab === 'assistant' && (
              <>
                <div className="hidden sm:flex items-center gap-2 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] uppercase font-bold tracking-widest">
                  <div
                    className={`w-1.5 h-1.5 rounded-full ${connectionStatus === 'connected' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`}
                  />
                  <span
                    className={
                      connectionStatus === 'connected' ? 'text-emerald-400' : 'text-rose-400'
                    }
                  >
                    {llmConfig.model}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsViewingHistory(!isViewingHistory)}
                    className={`p-1.5 rounded-lg transition-colors ${isViewingHistory ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                    title="Chat History"
                  >
                    <History size={16} />
                  </button>
                  {!isViewingHistory && chatHistory.length > 0 && (
                    <button
                      onClick={summarizeChat}
                      className="p-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white transition-colors flex items-center gap-2 text-xs font-bold px-3"
                      title="End and Summarize Chat"
                    >
                      <Sparkles size={14} />
                      <span className="hidden sm:inline">End & Summarize</span>
                    </button>
                  )}
                  {isViewingHistory && (
                    <button
                      onClick={() => {
                        setIsViewingHistory(false);
                        setSelectedSessionId(null);
                      }}
                      className="p-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white transition-colors flex items-center gap-2 text-xs font-bold px-3"
                    >
                      <Plus size={14} />
                      <span>New Chat</span>
                    </button>
                  )}
                </div>
              </>
            )}
            {activeTab === 'notes' && (
              <div className="flex gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                  multiple
                  accept=".txt,.md,.json,.js,.ts,.py,.c,.cpp,.h,.java,.go"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition-colors shrink-0 flex items-center gap-2 px-3 text-xs font-bold"
                  title="Upload local files"
                >
                  <Upload size={14} />
                  <span className="hidden sm:inline">Upload</span>
                </button>
                <button
                  onClick={() => setIsGithubModalOpen(true)}
                  className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg transition-colors shrink-0 flex items-center gap-2 px-3 text-xs font-bold"
                  title="Import from GitHub"
                >
                  <Github size={14} />
                  <span className="hidden sm:inline">GitHub</span>
                </button>
                <button
                  onClick={addNote}
                  className="p-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white transition-colors shrink-0 flex items-center gap-2 px-3 text-xs font-bold"
                >
                  <Plus size={14} />
                  <span className="hidden sm:inline">New Entry</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 lg:gap-4">
            <div className="relative group hidden md:block">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-400 transition-colors"
                size={16}
              />
              <input
                type="text"
                placeholder="Search..."
                className="bg-slate-900 border border-slate-800 rounded-full py-1.5 pl-10 pr-4 text-sm focus:outline-none focus:border-blue-500 transition-all w-48 lg:w-64"
              />
            </div>
            <button className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-full transition-all">
              <Bell size={18} />
            </button>
            <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
              <User size={16} />
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-4 lg:p-8 relative custom-scrollbar">
          <AnimatePresence>{isSettingsOpen && <SettingsModal />}</AnimatePresence>

          <AnimatePresence>
            {isDownloadModalOpen && <DownloadModal />}

            {isAgencyImportModalOpen && <AgencyImportModal />}

            {isGithubModalOpen && <GithubImportModal />}
          </AnimatePresence>

          {activeTab === 'dashboard' && <DashboardPanel />}

          {activeTab === 'assistant' && <AssistantPanel />}

          {activeTab === 'terminal' && <TerminalPanel />}

          {activeTab === 'sentinel' && <SentinelPanel />}

          {activeTab === 'agents' && <AgentsPanel />}

          {activeTab === 'workspace' && <WorkspacePanel />}

          {activeTab === 'notes' && <NotesPanel />}
        </div>
      </main>

      {/* Global CSS for scrollbars */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #1e293b;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #334155;
        }
      `}</style>
    </div>
  );
};

type ErrorBoundaryProps = { children: React.ReactNode };
type ErrorBoundaryState = { error: Error | null };

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            padding: 24,
            fontFamily: 'monospace',
            background: '#0b0e14',
            color: '#f87171',
            minHeight: '100vh',
          }}
        >
          <h2 style={{ marginBottom: 12 }}>App Error</h2>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {this.state.error.message}
          </pre>
          <pre
            style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', opacity: 0.6, marginTop: 12 }}
          >
            {this.state.error.stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = createRoot(document.getElementById('root')!);
root.render(
  <HubProvider>
    <ErrorBoundary>
      <HubShell />
    </ErrorBoundary>
  </HubProvider>
);
