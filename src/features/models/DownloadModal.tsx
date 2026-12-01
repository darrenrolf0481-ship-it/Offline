import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Download, Search, X } from 'lucide-react';
import { POPULAR_MODELS } from '../../components/Shared';
import { useLlm } from '../../state/llm-store';
import { useHubUi } from '../../state/ui-store';
import { useModalDialog } from '../../components/use-modal-dialog';

const TITLE_ID = 'download-dialog-title';

export default function DownloadModal() {
  const { models, pullError, pullModel, pullProgress, pullingModel } = useLlm();
  const { setIsDownloadModalOpen } = useHubUi();
  // Escape and the backdrop both close the dialog, but not out from under a running pull.
  const { dialogProps, dialogRef } = useModalDialog({
    onClose: () => setIsDownloadModalOpen(false),
    titleId: TITLE_ID,
    dismissable: !pullingModel,
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 lg:p-8 bg-[#0b0e14]/80 backdrop-blur-md"
      onClick={() => !pullingModel && setIsDownloadModalOpen(false)}
    >
      <motion.div
        ref={dialogRef}
        {...dialogProps}
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <h3 id={TITLE_ID} className="text-xl font-bold flex items-center gap-2">
            <Download className="text-blue-500" size={24} />
            Download Models
          </h3>
          {!pullingModel && (
            <button
              onClick={() => setIsDownloadModalOpen(false)}
              aria-label="Close download dialog"
              className="p-2 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <X size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
          {pullingModel ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-6">
              <div className="relative w-32 h-32">
                <svg className="w-full h-full" viewBox="0 0 100 100">
                  <circle
                    className="text-slate-800 stroke-current"
                    strokeWidth="8"
                    fill="transparent"
                    r="40"
                    cx="50"
                    cy="50"
                  />
                  <circle
                    className="text-blue-500 stroke-current transition-all duration-300"
                    strokeWidth="8"
                    strokeDasharray={`${(pullProgress?.percent || 0) * 2.51} 251`}
                    strokeLinecap="round"
                    fill="transparent"
                    r="40"
                    cx="50"
                    cy="50"
                    transform="rotate(-90 50 50)"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold font-mono">
                    {pullProgress?.percent || 0}%
                  </span>
                </div>
              </div>
              <div>
                <h4 className="text-xl font-bold">Downloading {pullingModel}</h4>
                <p className="text-slate-500 text-sm mt-1">
                  {pullProgress?.status || 'Starting...'}
                </p>
              </div>
            </div>
          ) : (
            <>
              {pullError && (
                <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-start gap-3">
                  <AlertCircle className="text-rose-500 shrink-0" size={20} />
                  <div className="text-sm text-rose-300">
                    <p className="font-bold">Download Failed</p>
                    <p className="opacity-80">{pullError}</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {POPULAR_MODELS.map((model) => (
                  <button
                    key={model.name}
                    onClick={() => pullModel(model.name)}
                    disabled={models.includes(model.name)}
                    className={`p-4 rounded-2xl border text-left transition-all ${
                      models.includes(model.name)
                        ? 'bg-emerald-500/5 border-emerald-500/20 opacity-80 cursor-default'
                        : 'bg-slate-950/50 border-slate-800 hover:border-blue-500/50 hover:bg-blue-500/5 group'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`font-bold ${models.includes(model.name) ? 'text-emerald-400' : 'group-hover:text-blue-400'}`}
                      >
                        {model.name}
                      </span>
                      {models.includes(model.name) ? (
                        <CheckCircle2 size={16} className="text-emerald-500" />
                      ) : (
                        <Download size={16} className="text-slate-600 group-hover:text-blue-400" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-1">{model.desc}</p>
                    <div className="mt-2 text-[10px] font-mono text-slate-600 uppercase tracking-widest">
                      {model.size}
                    </div>
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">
                  Manual Download
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const formData = new FormData(e.currentTarget);
                    const m = formData.get('model-name') as string;
                    if (m) pullModel(m);
                  }}
                  className="flex gap-2"
                >
                  <div className="relative flex-1">
                    <Search
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                      size={16}
                    />
                    <input
                      name="model-name"
                      type="text"
                      placeholder="Enter model name (e.g. codellama)"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-6 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors font-bold text-sm"
                  >
                    Pull
                  </button>
                </form>
              </div>
            </>
          )}
        </div>

        <div className="p-6 bg-slate-950 border-t border-slate-800 flex justify-between items-center">
          <div className="text-[10px] text-slate-600 max-w-[60%]">
            Downloading models can consume significant bandwidth and storage. Models are stored
            locally on your device.
          </div>
          <button
            disabled={!!pullingModel}
            onClick={() => setIsDownloadModalOpen(false)}
            className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-2.5 px-8 rounded-xl transition-all disabled:opacity-50"
          >
            Close
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
