import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { AgencyAgent, Agent, AgentRun } from '../../types';
import {
  describeHubResult,
  readSharedNote,
  searchSharedNotes,
  toolsForLabels,
  type AgentToolSpec,
} from '../../lib/agent-capabilities';
import { describeRunEvent, runAgentLoop, type ToolOutcome } from '../../lib/agent-run';
import { hubFetch } from '../../lib/hub';
import { newId } from '../../lib/id';
import { isRemoteModel, streamChatTurn } from '../../lib/llm';
import { executeSandboxCode } from '../lib/sandbox';
import { usePersistedState } from '../../lib/storage';
import { useLlm } from './llm-store';
import { useNotes } from './notes-store';
import { useSentinel } from './sentinel-store';
import { useStableActions } from './use-stable-actions';
import { useHubUi } from './ui-store';

/** Persisted run history: runs and log lines are capped so `hub_agent_runs` stays small. */
const MAX_RUNS = 50;
const MAX_LOG_LINES = 200;

/** Agent definitions, their live runs, and the agency-agent importer. */
function useAgentsState() {
  const { setActiveTab } = useHubUi();
  const { getOllama, llmConfig } = useLlm();
  const { notes } = useNotes();
  const { grantReward } = useSentinel();

  const [agents, setAgents] = usePersistedState<Agent[]>('hub_agents', []);
  const [agentRuns, setAgentRuns] = usePersistedState<AgentRun[]>('hub_agent_runs', []);
  const [availableAgencyAgents, setAvailableAgencyAgents] = useState<AgencyAgent[]>([]);
  const [isAgencyImportModalOpen, setIsAgencyImportModalOpen] = useState(false);
  /** A failure the Agents panel shows inline (instead of the console or `alert()`). */
  const [agentsNotice, setAgentsNotice] = useState<string | null>(null);

  const createAgent = () => {
    const newAgent: Agent = {
      id: newId(),
      name: 'Sentinel-Alpha',
      role: 'Research & Logic Analyst',
      goal: 'Identify architectural improvements for the current hub.',
      instructions:
        'Analyze established nodes, cross-reference knowledge patterns, and propose enhancements.',
      constraints: ['Local-only compute', 'No external data leak', 'Maintain Phi-Sentinel index'],
      tools: ['Knowledge Base', 'Workspace Access', 'Code Sandbox'],
      updatedAt: Date.now(),
    };
    setAgents((prev) => [...prev, newAgent]);
    setActiveTab('agents');
  };

  const fetchAgencyAgents = async () => {
    try {
      const res = await hubFetch('/api/agency-agents');
      const json = (await res.json().catch(() => ({}))) as {
        status?: string;
        agents?: AgencyAgent[];
        message?: string;
      };
      if (!res.ok || json.status !== 'success' || !Array.isArray(json.agents)) {
        setAgentsNotice(
          `Could not load agency agents: ${json.message || res.statusText || `HTTP ${res.status}`}`
        );
        return;
      }
      setAgentsNotice(null);
      setAvailableAgencyAgents(json.agents);
      setIsAgencyImportModalOpen(true);
    } catch {
      setAgentsNotice('Could not load agency agents: the hub is not reachable.');
    }
  };

  const importAgencyAgent = (agencyAgent: AgencyAgent) => {
    const newAgent: Agent = {
      id: newId(),
      name: agencyAgent.name,
      role: agencyAgent.category.toUpperCase(),
      goal: agencyAgent.description,
      instructions: agencyAgent.content,
      constraints: ['Respect agency guidelines'],
      tools: ['Knowledge Base', 'Workspace Access'],
      updatedAt: Date.now(),
    };
    setAgents((prev) => [...prev, newAgent]);
    setIsAgencyImportModalOpen(false);
  };

  const updateAgent = (id: string, updates: Partial<Agent>) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...updates, updatedAt: Date.now() } : a))
    );
  };

  const deleteAgent = (id: string) => {
    setAgents((prev) => prev.filter((a) => a.id !== id));
    setAgentRuns((prev) => prev.filter((r) => r.agentId !== id));
  };

  // Latest shared notes for the Knowledge Base tools, read at call time during a run.
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const runControllers = useRef(new Map<string, AbortController>());

  const executeAgentTool = async (
    agentName: string,
    spec: AgentToolSpec,
    args: Record<string, unknown>,
    signal: AbortSignal
  ): Promise<ToolOutcome> => {
    const target = spec.target;
    if (target.kind === 'local') {
      if (target.local === 'search_notes') {
        return { ok: true, output: searchSharedNotes(notesRef.current, String(args.query)) };
      }
      if (target.local === 'read_note') {
        const note = readSharedNote(notesRef.current, String(args.id));
        return note === null
          ? { ok: false, output: `No shared note with id '${String(args.id)}'.` }
          : { ok: true, output: note };
      }
      const lines = await executeSandboxCode(String(args.code));
      const failed = lines.some((line) => line.startsWith('RUNTIME ERROR'));
      return { ok: !failed, output: lines.join('\n') || '(no output)' };
    }

    const response = await hubFetch('/query_project', {
      method: 'POST',
      body: JSON.stringify({
        project_name: agentName,
        tool_name: target.tool,
        tool_params_json: target.params(args),
      }),
      signal,
    });
    const body: unknown = await response.json().catch(() => null);
    return describeHubResult(response.ok, body);
  };

  // A run persisted as 'running' with no live controller was cut off by a reload.
  useEffect(() => {
    if (!agentRuns.some((r) => r.status === 'running' && !runControllers.current.has(r.id))) {
      return;
    }
    setAgentRuns((prev) =>
      prev.map((r) =>
        r.status === 'running' && !runControllers.current.has(r.id)
          ? {
              ...r,
              status: 'cancelled',
              stopReason: 'cancelled',
              logs: [
                ...r.logs,
                { timestamp: Date.now(), message: 'Interrupted by a page reload.', type: 'info' },
              ],
            }
          : r
      )
    );
  }, [agentRuns, setAgentRuns]);

  const cancelAgentRun = (runId: string) => {
    runControllers.current.get(runId)?.abort();
  };

  const runAgent = async (agentId: string) => {
    const agent = agents.find((a) => a.id === agentId);
    if (!agent) return;
    if (agentRuns.some((r) => r.agentId === agentId && runControllers.current.has(r.id))) {
      setAgentsNotice(`${agent.name} is already running. Cancel that run first.`);
      return;
    }

    if (isRemoteModel(llmConfig.model)) {
      // Runs send shared notes and file contents to the model: keep them on this machine.
      setAgentsNotice(
        `${llmConfig.model} runs on a remote host, so agent runs would send your files off this machine. Pick a local model in System Config.`
      );
      return;
    }

    const specs = toolsForLabels(agent.tools);
    const runId = newId();
    const newRun: AgentRun = {
      id: runId,
      agentId,
      status: 'running',
      currentStep: 'Starting',
      logs: [
        {
          timestamp: Date.now(),
          message: `Run started on ${llmConfig.model}. Tools: ${specs.map((t) => t.name).join(', ') || 'none'}.`,
          type: 'info',
        },
      ],
      startedAt: Date.now(),
    };
    const controller = new AbortController();
    runControllers.current.set(runId, controller);
    setAgentRuns((prev) => [newRun, ...prev].slice(0, MAX_RUNS));

    const patchRun = (patch: (run: AgentRun) => Partial<AgentRun>) => {
      setAgentRuns((prev) => prev.map((r) => (r.id === runId ? { ...r, ...patch(r) } : r)));
    };
    const addLog = (message: string, type: AgentRun['logs'][number]['type']) => {
      patchRun((r) => ({
        currentStep: message,
        logs: [...r.logs, { timestamp: Date.now(), message, type }].slice(-MAX_LOG_LINES),
      }));
    };

    const ollama = getOllama();

    const outcome = await runAgentLoop(agent, specs, {
      chat: (messages, tools, signal) =>
        streamChatTurn(
          ollama,
          { model: llmConfig.model, messages, ...(tools.length > 0 ? { tools } : {}) },
          () => {},
          signal
        ),
      executeTool: (spec, args, signal) => executeAgentTool(agent.name, spec, args, signal),
      onEvent: (event) => {
        const line = describeRunEvent(event);
        if (line) addLog(line.message, line.type);
      },
      signal: controller.signal,
    });
    runControllers.current.delete(runId);

    const status: AgentRun['status'] =
      outcome.stopReason === 'done'
        ? 'completed'
        : outcome.stopReason === 'cancelled'
          ? 'cancelled'
          : 'error';
    if (outcome.error) addLog(outcome.error, 'error');
    if (status === 'cancelled') addLog('Run cancelled.', 'info');
    patchRun(() => ({ status, stopReason: outcome.stopReason, result: outcome.result }));
    if (status === 'completed') {
      addLog('Run completed.', 'success');
      grantReward(0.5);
    }
  };

  const bridgeAgents = async (sourceId: string) => {
    const sourceAgent = agents.find((a) => a.id === sourceId);
    if (!sourceAgent) return;

    // Pick another agent to bridge with, or fail if none available
    const targetAgent = agents.find((a) => a.id !== sourceId);
    if (!targetAgent) {
      setAgentsNotice('A bridge needs at least two agents. Deploy or import another one first.');
      return;
    }

    const runId = newId();
    const newRun: AgentRun = {
      id: runId,
      agentId: sourceId,
      status: 'deploying',
      currentStep: 'Initializing API Bridge...',
      logs: [
        {
          timestamp: Date.now(),
          message:
            'Simulation only: no data is exchanged between agents. Establishing bridge to target: [HIDDEN_SEQ]',
          type: 'info',
        },
      ],
      startedAt: Date.now(),
    };
    setAgentRuns((prev) => [newRun, ...prev]);

    const addLog = (msg: string, type: 'info' | 'action' | 'success' | 'error') => {
      setAgentRuns((prev) =>
        prev.map((r) =>
          r.id === runId
            ? {
                ...r,
                currentStep: msg,
                logs: [...r.logs, { timestamp: Date.now(), message: msg, type }],
              }
            : r
        )
      );
    };

    try {
      addLog('Stripping human convenience names & assigning identity sequences...', 'action');

      const response = await hubFetch('/api/agent-bridge/communicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceAgentId: sourceAgent.name,
          targetAgentId: targetAgent.name,
          payload: `Hello ${targetAgent.name}, this is ${sourceAgent.name}. Let's work on code together.`,
        }),
      });

      if (!response.ok) throw new Error(`Bridge error: ${response.statusText}`);

      const data = await response.json();
      addLog(`Bridge Active. Trace ID: ${data.trace_id}`, 'success');
      addLog(`Secure Payload Exchanged: ${JSON.stringify(data.payload)}`, 'success');

      setAgentRuns((prev) =>
        prev.map((r) =>
          r.id === runId
            ? {
                ...r,
                status: 'completed',
                result: `Bridge established with drift prevention: ${data.trace_id}`,
              }
            : r
        )
      );
      grantReward(0.5);
    } catch (err) {
      addLog(`Bridge failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
      setAgentRuns((prev) => prev.map((r) => (r.id === runId ? { ...r, status: 'error' } : r)));
    }
  };

  const actions = useStableActions({
    bridgeAgents,
    cancelAgentRun,
    createAgent,
    deleteAgent,
    fetchAgencyAgents,
    importAgencyAgent,
    runAgent,
    setAgentRuns,
    setAgents,
    setAgentsNotice,
    setAvailableAgencyAgents,
    setIsAgencyImportModalOpen,
    updateAgent,
  });

  return useMemo(
    () => ({
      agents,
      agentRuns,
      agentsNotice,
      availableAgencyAgents,
      isAgencyImportModalOpen,
      ...actions,
    }),
    [agents, agentRuns, agentsNotice, availableAgencyAgents, isAgencyImportModalOpen, actions]
  );
}

export type AgentsValue = ReturnType<typeof useAgentsState>;

const AgentsContext = createContext<AgentsValue | null>(null);

export function AgentsProvider({ children }: { children: ReactNode }) {
  const value = useAgentsState();
  return <AgentsContext.Provider value={value}>{children}</AgentsContext.Provider>;
}

export function useAgents(): AgentsValue {
  const context = useContext(AgentsContext);
  if (!context) throw new Error('useAgents() must be used inside <HubProvider>');
  return context;
}
