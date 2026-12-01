import React, { Suspense, lazy } from 'react';
import { useSentinel } from '../../state/sentinel-store';

// Recharts is ~300kB; it stays out of the initial bundle until this tab is opened.
const SentinelChart = lazy(() => import('../../components/SentinelChart'));

export default function SentinelPanel() {
  const { phiHistory, phiValue } = useSentinel();
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-4 lg:px-8 pb-12">
      <div className="h-full flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sentinel summary cards */}
          <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl lg:col-span-1">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">
              Integrity Index
            </h3>
            <div className="flex items-center gap-4">
              <div className="text-3xl font-mono font-bold text-blue-400">
                Φ {phiValue.toFixed(4)}
              </div>
              <div className="text-[10px] px-2 py-1 bg-emerald-500/10 text-emerald-400 rounded-full font-bold uppercase tracking-wider">
                STABLE
              </div>
            </div>
          </div>
          <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl lg:col-span-3">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4 px-2">
              Real-time Flux Monitoring
            </h3>
            <div className="h-32 w-full">
              <Suspense
                fallback={
                  <div className="h-full w-full animate-pulse rounded-xl bg-slate-800/40" />
                }
              >
                <SentinelChart data={phiHistory} />
              </Suspense>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
