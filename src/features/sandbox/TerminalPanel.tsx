import React from 'react';
import { Monitor, Play, Terminal, Trash2, Zap } from 'lucide-react';
import { useSandbox } from '../../state/sandbox-store';

export default function TerminalPanel() {
  const { runCode, setTerminalCode, setTerminalOutput, terminalCode, terminalOutput } =
    useSandbox();
  return (
    <div className="h-full flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex-1 flex flex-col lg:flex-row gap-6 min-h-0 overflow-y-auto lg:overflow-hidden custom-scrollbar pb-6 lg:pb-0">
        {/* Editor */}
        <div className="flex-1 lg:flex-1 bg-slate-900/40 border border-slate-800 rounded-3xl p-6 flex flex-col min-h-[40vh] lg:min-h-0 shadow-lg">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
              <Zap size={14} className="text-amber-400" />
              Script Editor
            </h3>
            <div className="flex gap-2">
              <button
                onClick={() => setTerminalCode('')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-lg text-xs font-bold transition-all"
              >
                Clear
              </button>
              <button
                onClick={() => runCode()}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-blue-600/30"
              >
                <Play size={14} />
                Run Script
              </button>
            </div>
          </div>
          <textarea
            value={terminalCode}
            onChange={(e) => setTerminalCode(e.target.value)}
            spellCheck={false}
            className="flex-1 bg-slate-950/50 border border-slate-800 rounded-2xl p-6 font-mono text-sm lg:text-base leading-relaxed text-blue-100/90 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all resize-none shadow-inner custom-scrollbar"
            placeholder="// Enter JavaScript here..."
          />
        </div>

        {/* Console */}
        <div className="flex-1 lg:flex-1 bg-slate-900 border border-slate-800 rounded-3xl p-0 flex flex-col min-h-[40vh] lg:min-h-0 shadow-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/5 bg-slate-950 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
              <Monitor size={14} />
              Local Runtime Console
            </h3>
            <button
              onClick={() => setTerminalOutput([])}
              className="text-slate-600 hover:text-slate-400 transition-colors"
              title="Clear console"
            >
              <Trash2 size={16} />
            </button>
          </div>
          <div className="flex-1 bg-black/40 p-6 font-mono text-sm lg:text-base overflow-y-auto custom-scrollbar">
            {terminalOutput.length > 0 ? (
              terminalOutput.map((log, i) => (
                <div
                  key={i}
                  className={`mb-1.5 ${
                    log.startsWith('---')
                      ? 'text-slate-600 mt-4 first:mt-0 font-bold'
                      : log.startsWith('ERROR')
                        ? 'text-rose-400'
                        : log.startsWith('RUNTIME ERROR')
                          ? 'text-rose-500 font-bold'
                          : log.startsWith('RESULT')
                            ? 'text-emerald-400 font-bold'
                            : 'text-slate-300'
                  }`}
                >
                  {log.startsWith('---') ? (
                    log
                  ) : (
                    <span className="flex gap-3">
                      <span className="text-slate-700 opacity-50 shrink-0 select-none">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre-wrap break-all">{log}</span>
                    </span>
                  )}
                </div>
              ))
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-700 opacity-50 space-y-2 italic">
                <Terminal size={32} />
                <p className="text-xs">Console awaiting script execution...</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
