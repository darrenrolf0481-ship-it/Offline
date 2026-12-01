import React from 'react';
import { motion } from 'framer-motion';
import {
  Cpu as Processor,
  FilePlus,
  FileText,
  FileUp,
  Terminal,
  Cpu,
  HardDrive,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { StatCard } from '../../components/Shared';
import { useNotes } from '../../state/notes-store';
import { useSentinel } from '../../state/sentinel-store';
import { useHubUi } from '../../state/ui-store';

export default function DashboardPanel() {
  const { setActiveTab } = useHubUi();
  const { fileInputRef, handleFileUpload, notes, setSelectedNoteId } = useNotes();
  const { avoidanceMap, brainState, longTermMemory } = useSentinel();
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-4 lg:px-8 pb-12">
      <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 pt-6">
        {/* Ingestion Zone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const files = e.dataTransfer.files;
            if (files && files.length > 0) {
              const event = { target: { files } } as any;
              handleFileUpload(event);
            }
          }}
          className="group relative bg-[#0b0e14]/40 border-2 border-dashed border-slate-800 hover:border-blue-500/50 rounded-[40px] p-12 transition-all cursor-pointer flex flex-col items-center justify-center text-center overflow-hidden"
        >
          <div className="absolute inset-0 bg-blue-500/5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity" />
          <div className="relative z-10 space-y-6">
            <div className="w-20 h-20 bg-blue-600/10 rounded-3xl flex items-center justify-center mx-auto group-hover:scale-110 transition-transform duration-500 shadow-2xl shadow-blue-500/20">
              <FileUp size={40} className="text-blue-500" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-slate-200 tracking-tight">
                Ingest Local Data
              </h2>
              <p className="text-slate-500 mt-2 max-w-sm mx-auto text-sm">
                Drag and drop knowledge files here to securely index them into your local
                intelligence hub.
              </p>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-bold text-sm transition-all shadow-xl shadow-blue-600/30 flex items-center gap-3 mx-auto"
            >
              <FilePlus size={18} />
              Browse Files
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard icon={Cpu} label="System Load" value="18.5%" status="optimal" />
          <StatCard icon={HardDrive} label="Hub Storage" value="482 GB" status="optimal" />
          <StatCard
            icon={Zap}
            label="Learning Rate"
            value={`${(brainState.dopamine * 100).toFixed(1)}%`}
            status={brainState.dopamine > 0.7 ? 'optimal' : 'stable'}
          />
          <StatCard
            icon={ShieldCheck}
            label="Cortisol Level"
            value={`${(brainState.cortisol * 100).toFixed(1)}%`}
            status={brainState.cortisol < 0.4 ? 'optimal' : 'caution'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Cognitive HUD */}
          <div className="lg:col-span-1 bg-slate-900/60 border border-slate-800 rounded-[40px] p-8 shadow-xl">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                Neural Monitoring
              </h3>
              <Processor className="text-blue-500 animate-pulse" size={16} />
            </div>

            <div className="space-y-8">
              <div className="space-y-2">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-blue-400">Dopamine (Reward)</span>
                  <span className="text-slate-500">{(brainState.dopamine * 100).toFixed(0)}%</span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${brainState.dopamine * 100}%` }}
                    className="h-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.5)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-rose-400">Cortisol (Stress)</span>
                  <span className="text-slate-500">{(brainState.cortisol * 100).toFixed(0)}%</span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${brainState.cortisol * 100}%` }}
                    className="h-full bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.5)]"
                  />
                </div>
              </div>

              <div className="pt-6 border-t border-slate-800 grid grid-cols-2 gap-4">
                <div className="bg-slate-950/50 p-4 rounded-2xl text-center">
                  <p className="text-[10px] font-bold text-slate-600 uppercase mb-1">LTM Index</p>
                  <p className="text-xl font-bold text-slate-300">{longTermMemory.length}</p>
                </div>
                <div className="bg-slate-950/50 p-4 rounded-2xl text-center">
                  <p className="text-[10px] font-bold text-slate-600 uppercase mb-1">Pain Nodes</p>
                  <p className="text-xl font-bold text-rose-500/80">{avoidanceMap.length}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-slate-900/40 border border-slate-800 rounded-2xl lg:rounded-3xl p-5 lg:p-6 min-h-[300px] lg:h-80 flex flex-col">
            <div className="flex items-center justify-between mb-4 lg:mb-6">
              <h3 className="font-bold text-slate-300 flex items-center gap-2 text-sm lg:text-base">
                <Terminal size={18} className="text-blue-400" />
                Local Diagnostics
              </h3>
              <div className="flex gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div>
              </div>
            </div>
            <div className="flex-1 font-mono text-[11px] lg:text-sm text-slate-500 overflow-hidden relative">
              <div className="space-y-1.5 lg:space-y-1">
                <p>
                  <span className="text-emerald-500 mr-2">➜</span> Initializing Offline Hub
                  protocols...
                </p>
                <p>
                  <span className="text-emerald-500 mr-2">➜</span> Local knowledge base: CONNECTED
                </p>
                <p>
                  <span className="text-emerald-500 mr-2">➜</span> Cloud API bridge: DISCONNECTED
                </p>
                <p>
                  <span className="text-emerald-500 mr-2">➜</span> Local Intelligence Node: STANDBY
                </p>
                <p>
                  <span className="text-slate-600 italic">Scanning local system for nodes...</span>
                </p>
                <p>
                  <span className="text-blue-400 font-bold">
                    Secure Node Operational Layer 5.0.1
                  </span>
                </p>
              </div>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800 rounded-2xl lg:rounded-3xl p-5 lg:p-6 min-h-[300px] lg:h-80 overflow-hidden flex flex-col">
            <h3 className="font-bold text-slate-300 mb-4 text-sm lg:text-base">
              Recent Local Entries
            </h3>
            <div className="flex-1 space-y-3 overflow-y-auto pr-2 custom-scrollbar">
              {notes.slice(0, 5).map((note) => (
                <button
                  key={note.id}
                  onClick={() => {
                    setActiveTab('notes');
                    setSelectedNoteId(note.id);
                  }}
                  className="w-full text-left p-3 rounded-xl bg-slate-800/40 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/60 transition-all group"
                >
                  <h4 className="font-medium text-slate-200 text-sm truncate">
                    {note.title || 'Untitled Entry'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    {new Date(note.updatedAt).toLocaleDateString()}
                  </p>
                </button>
              ))}
              {notes.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-slate-600 space-y-2 opacity-50">
                  <FileText size={32} />
                  <p className="text-xs">No local data found</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
