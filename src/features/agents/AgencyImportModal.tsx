import React from 'react';
import { motion } from 'framer-motion';
import { Download, X } from 'lucide-react';
import { useAgents } from '../../state/agents-store';
import { useModalDialog } from '../../components/use-modal-dialog';

const TITLE_ID = 'agency-import-dialog-title';

export default function AgencyImportModal() {
  const { availableAgencyAgents, importAgencyAgent, setIsAgencyImportModalOpen } = useAgents();
  const { dialogProps, dialogRef } = useModalDialog({
    onClose: () => setIsAgencyImportModalOpen(false),
    titleId: TITLE_ID,
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 lg:p-8 bg-[#0b0e14]/80 backdrop-blur-md"
    >
      <div className="absolute inset-0" onClick={() => setIsAgencyImportModalOpen(false)} />
      <motion.div
        ref={dialogRef}
        {...dialogProps}
        initial={{ scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 20 }}
        className="relative w-full max-w-4xl bg-[#0b0e14] border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 flex items-center justify-center text-teal-400">
              <Download size={20} />
            </div>
            <div>
              <h3 id={TITLE_ID} className="text-lg font-bold text-slate-200">
                Import Agency Agent
              </h3>
              <p className="text-xs text-slate-500">
                Select pre-configured system agents from mapping
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAgencyImportModalOpen(false)}
            aria-label="Close agency import"
            className="text-slate-500 hover:text-rose-400 transition-colors"
          >
            <X size={24} aria-hidden="true" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-gradient-to-b from-slate-900/30 to-transparent">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableAgencyAgents.map((agent: any) => (
              <div
                key={agent.id}
                className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl hover:border-teal-500/40 transition-colors flex flex-col gap-3 group relative"
              >
                <div className="flex justify-between items-start">
                  <div className="text-xs font-bold text-teal-500 bg-teal-500/10 px-2 py-0.5 rounded uppercase tracking-wider">
                    {agent.category}
                  </div>
                </div>
                <h4 className="text-sm font-bold text-slate-200">{agent.name}</h4>
                <p className="text-xs text-slate-400 line-clamp-3">{agent.description}</p>
                <div className="mt-auto pt-4">
                  <button
                    onClick={() => importAgencyAgent(agent)}
                    className="w-full py-2 bg-slate-800 hover:bg-teal-600 hover:text-white text-teal-400 text-xs font-bold rounded-xl transition-colors"
                  >
                    Import Agent
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
