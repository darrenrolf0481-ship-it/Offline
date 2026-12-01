import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Download, Github, RefreshCcw, Settings, X } from 'lucide-react';
import { useLlm } from '../../state/llm-store';
import { useHubUi } from '../../state/ui-store';
import { useModalDialog } from '../../components/use-modal-dialog';

const TITLE_ID = 'settings-dialog-title';

export default function SettingsModal() {
  const {
    checkConnection,
    connectionStatus,
    githubMcpStatus,
    githubMcpToken,
    llmConfig,
    models,
    setGithubMcpToken,
    setLlmConfig,
    setupGithubMcp,
  } = useLlm();
  const { setIsDownloadModalOpen, setIsSettingsOpen } = useHubUi();
  const { dialogProps, dialogRef } = useModalDialog({
    onClose: () => setIsSettingsOpen(false),
    titleId: TITLE_ID,
  });

  return (
    <motion.div
      initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
      animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
      exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 lg:p-8 bg-[#0b0e14]/60"
      onClick={() => setIsSettingsOpen(false)}
    >
      <motion.div
        ref={dialogRef}
        {...dialogProps}
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-2xl lg:rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 lg:p-6 border-b border-slate-800 flex items-center justify-between shrink-0">
          <h3 id={TITLE_ID} className="text-lg lg:text-xl font-bold flex items-center gap-2">
            <Settings className="text-blue-500" size={20} />
            System Configuration
          </h3>
          <button
            onClick={() => setIsSettingsOpen(false)}
            aria-label="Close settings"
            className="p-2 hover:bg-slate-800 rounded-xl transition-colors"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 lg:p-8 space-y-6 overflow-y-auto custom-scrollbar">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">System Prompt</label>
            <textarea
              value={llmConfig.systemPrompt}
              onChange={(e) => setLlmConfig((prev) => ({ ...prev, systemPrompt: e.target.value }))}
              placeholder="Define the assistant's persona..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 min-h-[100px] resize-none"
            />
            <p className="text-[10px] text-slate-500">
              This instruction is sent to the local model at the start of every conversation.
            </p>
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                Local LLM Interface
              </h4>
              {connectionStatus === 'disconnected' && (
                <span className="text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full text-[9px] font-bold">
                  CONNECTION FAILED
                </span>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Provider Endpoint</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={llmConfig.endpoint}
                  onChange={(e) => setLlmConfig((prev) => ({ ...prev, endpoint: e.target.value }))}
                  placeholder="/api/ollama"
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={checkConnection}
                  className="px-4 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-2"
                >
                  <RefreshCcw
                    size={16}
                    className={connectionStatus === 'checking' ? 'animate-spin' : ''}
                  />
                </button>
              </div>
              {connectionStatus === 'disconnected' && (
                <div className="mt-2 p-3 bg-slate-900 border border-rose-500/30 rounded-xl text-xs text-rose-300">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertCircle size={14} /> Connection to local model failed
                  </p>
                  <p className="mt-1 opacity-80">
                    Make sure Ollama is running and has CORS enabled so the web app can connect.
                  </p>
                  <p className="mt-2 text-[10px] text-slate-400 font-bold uppercase transition-colors">
                    Start Ollama with CORS in your terminal:
                  </p>
                  <code className="block mt-1 p-2 bg-slate-950 border border-slate-800 rounded text-slate-300 font-mono text-[10px] select-all overflow-x-auto whitespace-nowrap">
                    OLLAMA_ORIGINS="*" ollama serve
                  </code>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Active Model</label>
              <div className="flex gap-2">
                {models.length > 0 ? (
                  <select
                    value={llmConfig.model}
                    onChange={(e) => setLlmConfig((prev) => ({ ...prev, model: e.target.value }))}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 appearance-none cursor-pointer"
                  >
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex-1 p-2.5 bg-slate-950/50 border border-dashed border-slate-800 rounded-xl text-center text-slate-500 text-sm">
                    No models found.
                  </div>
                )}
                <button
                  onClick={() => setIsDownloadModalOpen(true)}
                  className="px-4 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 border border-blue-500/20 rounded-xl transition-all flex items-center gap-2 font-bold text-xs uppercase"
                >
                  <Download size={16} />
                  Get Models
                </button>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Github size={16} className="text-blue-500" />
              <h4 className="font-bold text-slate-200">GitHub MCP Server</h4>
            </div>
            <p className="text-xs text-slate-400">
              Connect to the Model Context Protocol Server for GitHub natively to give Agents full
              Git integration. Give an API token to activate.
            </p>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-300">Personal Access Token</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={githubMcpToken}
                  onChange={(e) => setGithubMcpToken(e.target.value)}
                  placeholder="ghp_..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500 font-mono"
                />
                <button
                  onClick={setupGithubMcp}
                  disabled={githubMcpStatus.loading || !githubMcpToken}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold flex items-center justify-center transition-colors disabled:opacity-50 text-sm"
                >
                  {githubMcpStatus.loading ? (
                    <RefreshCcw size={16} className="animate-spin" />
                  ) : (
                    'Connect'
                  )}
                </button>
              </div>
              {githubMcpStatus.message && (
                <div
                  className={`mt-2 text-xs p-3 rounded-xl border ${githubMcpStatus.message.startsWith('Err') || githubMcpStatus.message.startsWith('Fail') ? 'border-rose-500/30 bg-rose-500/10 text-rose-400' : 'border-teal-500/30 bg-teal-500/10 text-teal-400'} font-bold`}
                >
                  {githubMcpStatus.message}
                </div>
              )}
            </div>
          </div>

          <div className="p-4 bg-blue-500/5 border border-blue-500/10 rounded-2xl space-y-2">
            <h5 className="text-xs font-bold text-blue-400 uppercase">Pro Tip: Local Proxy</h5>
            <p className="text-xs text-slate-400 leading-relaxed">
              Requests are proxied through our Node backend (
              <code className="bg-slate-950 px-1 py-0.5 rounded text-blue-300">/api/ollama</code>)
              to bypass browser CORS headers securely.
            </p>
          </div>
        </div>

        <div className="px-8 py-6 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            onClick={() => setIsSettingsOpen(false)}
            className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 px-8 rounded-xl transition-all shadow-lg shadow-blue-600/20"
          >
            Apply & Close
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
