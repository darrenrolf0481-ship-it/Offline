import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { AvoidanceNode, BrainState, ChatMessage, Experience } from '../../types';
import { computePhi } from '../../lib/phi';
import { hashContext } from '../../lib/hash';
import { usePersistedState } from '../../lib/storage';
import { useLlm } from './llm-store';
import { useNotes } from './notes-store';
import { useStableActions } from './use-stable-actions';

/** Fixed vocabulary, so building a RegExp from these literals is safe. */
function getAssociativeCorrection(input: string) {
  const dictionary: Record<string, string> = {
    termites: 'termux',
    sentinale: 'sentinel',
    'phi index': 'Phi Sentinel value',
    brain: 'Sentinel Cognitive Engine',
  };

  let corrected = input;
  Object.keys(dictionary).forEach((key) => {
    const regex = new RegExp(key, 'gi');
    corrected = corrected.replace(regex, dictionary[key]);
  });
  return corrected;
}

/**
 * The Sentinel layer: the Φ sampler, the endocrine model, memory and avoidance nodes.
 * It reads notes (for Φ) and the model list, so it sits below those slices.
 */
function useSentinelState() {
  const { notes } = useNotes();
  const { models } = useLlm();

  const [phiHistory, setPhiHistory] = useState<
    { time: string; value: number; upper: number; lower: number }[]
  >([]);

  // Sentinel Brain State
  const [brainState, setBrainState] = usePersistedState<BrainState>('hub_brain_state', {
    dopamine: 0.5,
    cortisol: 0.2,
    lastUpdated: Date.now(),
  });
  const [shortTermMemory, setShortTermMemory] = useState<ChatMessage[]>([]);
  const [longTermMemory, setLongTermMemory] = usePersistedState<Experience[]>('hub_ltm', []);
  const [avoidanceMap, setAvoidanceMap] = usePersistedState<AvoidanceNode[]>('hub_avoidance', []);

  // Sentinel Calculation: Phi = (sum W_i * X_i) + n*B +/- Delta_11.3
  // The current reading is derived, so it is never stale. Only the history is sampled
  // on a timer, through a ref, so typing in a note does not restart the sampler.
  const reading = useMemo(() => computePhi(notes, models.length), [notes, models.length]);
  const phiValue = reading.value;
  const readingRef = useRef(reading);
  readingRef.current = reading;

  useEffect(() => {
    const sampleHistory = () => {
      const { value, upper, lower } = readingRef.current;
      setPhiHistory((prev) => {
        const next = [
          ...prev,
          {
            time: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            value: parseFloat(value.toFixed(2)),
            upper: parseFloat(upper.toFixed(2)),
            lower: parseFloat(lower.toFixed(2)),
          },
        ];
        return next.slice(-20); // Keep last 20 points
      });
    };

    sampleHistory();
    const interval = setInterval(sampleHistory, 5000);
    return () => clearInterval(interval);
  }, []);

  const consolidateMemories = () => {
    setLongTermMemory((prev) => {
      // 30 day pruning logic
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      return prev.filter((exp) => exp.timestamp > thirtyDaysAgo);
    });
  };

  // --- Cognitive Consolidation ---
  useEffect(() => {
    // A stand-in for the nightly sleep cycle: prune experiences every 5 minutes.
    const sleepInterval = setInterval(() => {
      consolidateMemories();
    }, 60000 * 5);

    return () => clearInterval(sleepInterval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const triggerPainSignal = (reason: string, context: string) => {
    setBrainState((prev) => ({
      ...prev,
      cortisol: Math.min(1, prev.cortisol + 0.3),
      dopamine: Math.max(0, prev.dopamine - 0.2),
    }));

    setAvoidanceMap((prev) => [
      ...prev,
      { contextHash: hashContext(context), weight: 0.8, reason },
    ]);
  };

  const grantReward = (value: number) => {
    setBrainState((prev) => ({
      ...prev,
      dopamine: Math.min(1, prev.dopamine + value * 0.2),
      cortisol: Math.max(0, prev.cortisol - value * 0.1),
    }));
  };

  const actions = useStableActions({
    consolidateMemories,
    grantReward,
    triggerPainSignal,
    setAvoidanceMap,
    setBrainState,
    setLongTermMemory,
    setShortTermMemory,
  });

  return useMemo(
    () => ({
      phiValue,
      phiHistory,
      brainState,
      shortTermMemory,
      longTermMemory,
      avoidanceMap,
      getAssociativeCorrection,
      ...actions,
    }),
    [phiValue, phiHistory, brainState, shortTermMemory, longTermMemory, avoidanceMap, actions]
  );
}

export type SentinelValue = ReturnType<typeof useSentinelState>;

const SentinelContext = createContext<SentinelValue | null>(null);

export function SentinelProvider({ children }: { children: ReactNode }) {
  const value = useSentinelState();
  return <SentinelContext.Provider value={value}>{children}</SentinelContext.Provider>;
}

export function useSentinel(): SentinelValue {
  const context = useContext(SentinelContext);
  if (!context) throw new Error('useSentinel() must be used inside <HubProvider>');
  return context;
}
