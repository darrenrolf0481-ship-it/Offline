import React from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Bot,
  Cpu,
  Download,
  Plus,
  Share,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useAgents } from '../../state/agents-store';

export default function AgentsPanel() {
  const {
    agentRuns,
    agents,
    agentsNotice,
    bridgeAgents,
    cancelAgentRun,
    createAgent,
    deleteAgent,
    fetchAgencyAgents,
    runAgent,
    setAgentsNotice,
    updateAgent,
  } = useAgents();
  return (
    <div className="flex-1 overflow-y-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 custom-scrollbar pb-24 px-4 lg:px-8 pt-6">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl lg:text-4xl font-bold tracking-tight bg-gradient-to-r from-blue-400 to-teal-400 bg-clip-text text-transparent">
            Agent Orchestrator
          </h2>
          <p className="text-slate-500 mt-1 font-medium italic">
            Autonomous intelligence fleet for local objective processing.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <button
            onClick={createAgent}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-bold text-sm shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 transition-all"
          >
            <Plus size={18} />
            Deploy New Agent
          </button>
          <button
            onClick={fetchAgencyAgents}
            className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-teal-400 border border-teal-500/20 rounded-2xl font-bold text-sm shadow-xl flex items-center justify-center gap-2 transition-all"
          >
            <Download size={18} />
            Import Agency Agents
          </button>
        </div>
      </div>

      {agentsNotice && (
        <div
          role="alert"
          className="flex items-start justify-between gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-3 text-sm text-red-200"
        >
          <p>{agentsNotice}</p>
          <button
            onClick={() => setAgentsNotice(null)}
            aria-label="Dismiss message"
            className="shrink-0 rounded p-1 text-red-300 hover:text-white"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Agent Config Column */}
        <div className="lg:col-span-1 space-y-4">
          <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
            <Cpu size={12} className="text-blue-500" />
            Agent Definitions
          </h3>
          {agents.map((agent) => (
            <div
              key={agent.id}
              className="bg-slate-900/60 border border-slate-800 p-5 rounded-[2.5rem] space-y-4 hover:border-blue-500/30 transition-all group relative overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600/10 flex items-center justify-center text-blue-400 border border-blue-500/20">
                    <Bot size={20} />
                  </div>
                  <div>
                    <input
                      className="bg-transparent border-none focus:outline-none text-sm font-bold text-slate-200 w-full"
                      value={agent.name}
                      onChange={(e) => updateAgent(agent.id, { name: e.target.value })}
                    />
                    <p className="text-[9px] font-bold text-teal-500/70 uppercase tracking-widest">
                      {agent.role}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => deleteAgent(agent.id)}
                  className="p-2 text-slate-600 hover:text-rose-500 transition-colors opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[8px] font-bold text-slate-600 uppercase tracking-[0.2em] mb-1 block">
                    Objective
                  </label>
                  <textarea
                    className="w-full bg-slate-950/50 border border-slate-800/50 rounded-xl px-3 py-2 text-xs text-slate-400 placeholder:text-slate-800 focus:outline-none focus:border-blue-500/30 min-h-[60px] resize-none"
                    value={agent.goal}
                    onChange={(e) => updateAgent(agent.id, { goal: e.target.value })}
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {agent.tools.map((tool) => (
                    <span
                      key={tool}
                      className="px-2 py-0.5 bg-slate-800 text-[8px] font-bold text-slate-400 rounded-md border border-slate-700/50 uppercase tracking-wider"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => runAgent(agent.id)}
                  className="flex-1 py-3 bg-slate-800 hover:bg-blue-600 text-slate-400 hover:text-white rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2"
                >
                  <Zap size={14} className="group-hover:animate-pulse" />
                  Execute Sequence
                </button>

                <button
                  onClick={() => bridgeAgents(agent.id)}
                  className="flex-1 py-3 bg-slate-800 hover:bg-teal-600 text-slate-400 hover:text-white rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 min-w-[120px]"
                >
                  <Share size={14} />
                  Bridge (simulated)
                </button>
              </div>
            </div>
          ))}
          {agents.length === 0 && (
            <div className="py-12 flex flex-col items-center justify-center border-2 border-dashed border-slate-800 rounded-[2.5rem] opacity-30 text-center px-6">
              <Bot size={32} className="mb-4" />
              <p className="text-xs font-medium">
                No active agents in the fleet. Deploy an alpha node to begin autonomous processing.
              </p>
            </div>
          )}
        </div>

        {/* Agent Activity Monitoring */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
            <Activity size={12} className="text-teal-500" />
            Live Objective Streams
          </h3>

          <div className="space-y-4">
            {agentRuns.map((run) => {
              const agent = agents.find((a) => a.id === run.agentId);
              return (
                <div
                  key={run.id}
                  className="bg-slate-900 border border-slate-800 rounded-[2.5rem] overflow-hidden shadow-xl shadow-black/40"
                >
                  <div className="px-6 py-4 bg-slate-800/30 border-b border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-2 h-2 rounded-full ${run.status === 'running' ? 'bg-blue-500 animate-pulse' : run.status === 'completed' ? 'bg-teal-500' : run.status === 'error' ? 'bg-rose-500' : 'bg-slate-600'}`}
                      />
                      <span className="text-xs font-bold font-mono text-slate-400">
                        RUN {run.id.slice(0, 8)}
                      </span>
                      <span className="text-xs font-medium text-slate-600">—</span>
                      <span className="text-xs font-bold text-blue-400">
                        {agent?.name || 'Unknown Agent'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {run.status === 'running' && (
                        <button
                          onClick={() => cancelAgentRun(run.id)}
                          className="px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-slate-800 text-slate-300 hover:bg-rose-600 hover:text-white transition-colors"
                        >
                          Cancel
                        </button>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider ${
                          run.status === 'running'
                            ? 'bg-blue-500/20 text-blue-400'
                            : run.status === 'completed'
                              ? 'bg-teal-500/20 text-teal-400'
                              : run.status === 'error'
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        {run.status}
                      </span>
                    </div>
                  </div>

                  <div className="p-6 flex flex-col lg:flex-row gap-6">
                    <div className="flex-1 space-y-4">
                      <div className="bg-black/40 border border-slate-800 rounded-2xl p-4 font-mono text-[11px] h-64 overflow-y-auto custom-scrollbar space-y-2">
                        {run.logs.map((log, idx) => (
                          <div key={idx} className="flex gap-3">
                            <span className="text-slate-700 grow-0 shrink-0">
                              [
                              {new Date(log.timestamp).toLocaleTimeString([], {
                                hour12: false,
                              })}
                              ]
                            </span>
                            <span
                              className={
                                log.type === 'action'
                                  ? 'text-blue-400'
                                  : log.type === 'success'
                                    ? 'text-teal-400'
                                    : log.type === 'error'
                                      ? 'text-rose-400'
                                      : 'text-slate-500'
                              }
                            >
                              {log.type === 'action' ? '●' : '○'} {log.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="w-full lg:w-64 space-y-4">
                      <div className="bg-slate-800/20 rounded-2xl p-4 border border-slate-800">
                        <h4 className="text-[10px] font-bold text-slate-600 uppercase tracking-widest mb-3">
                          Current Goal
                        </h4>
                        <p className="text-xs text-slate-300 font-medium leading-relaxed italic">
                          "{agent?.goal}"
                        </p>
                      </div>

                      {run.result && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="bg-teal-500/10 border border-teal-500/20 rounded-2xl p-4"
                        >
                          <div className="flex items-center gap-2 mb-2">
                            <ShieldCheck size={14} className="text-teal-400" />
                            <span className="text-[10px] font-bold text-teal-400 uppercase tracking-widest">
                              Final Answer
                            </span>
                          </div>
                          <p className="text-xs text-teal-500/80 font-medium leading-relaxed whitespace-pre-wrap max-h-64 overflow-y-auto custom-scrollbar">
                            {run.result}
                          </p>
                        </motion.div>
                      )}

                      <div className="pt-2">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 uppercase mb-2">
                          <span>Sequence Progress</span>
                          <span>
                            {run.status === 'completed'
                              ? '100%'
                              : run.status === 'running'
                                ? '65%'
                                : '0%'}
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <motion.div
                            className={`h-full ${run.status === 'completed' ? 'bg-teal-500' : run.status === 'error' ? 'bg-rose-500' : 'bg-blue-500'}`}
                            initial={{ width: 0 }}
                            animate={{
                              width:
                                run.status === 'completed'
                                  ? '100%'
                                  : run.status === 'running'
                                    ? '65%'
                                    : '0%',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            {agentRuns.length === 0 && (
              <div className="py-24 flex flex-col items-center justify-center opacity-20">
                <Zap size={48} className="mb-4" />
                <p className="text-sm font-bold uppercase tracking-[0.3em]">Standby Ready</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
