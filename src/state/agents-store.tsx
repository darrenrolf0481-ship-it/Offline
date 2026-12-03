import React, { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { AgencyAgent, Agent, AgentRun } from '../../types';
import { hubFetch } from '../../lib/hub';
import { newId } from '../../lib/id';
import { usePersistedState } from '../../lib/storage';
import { useSentinel } from './sentinel-store';
import { useStableActions } from './use-stable-actions';
import { useHubUi } from './ui-store';

/** Agent definitions, their live runs, and the agency-agent importer. */
function useAgentsState() {
  const { setActiveTab } = useHubUi();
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

  const runAgent = async (agentId: string) => {
    const agent = agents.find((a) => a.id === agentId);
    if (!agent) return;

    const runId = newId();
    const newRun: AgentRun = {
      id: runId,
      agentId,
      status: 'deploying',
      currentStep: 'Initializing Local Environment...',
      logs: [
        {
          timestamp: Date.now(),
          message: `Agent '${agent.name}' deployment sequence initiated.`,
          type: 'info',
        },
      ],
      startedAt: Date.now(),
    };

    setAgentRuns((prev) => [newRun, ...prev]);

    const addLog = (msg: string, type: 'info' | 'action' | 'success' | 'error') => {
      setAgentRuns((prev) =>
        prev.map((r) => {
          if (r.id === runId) {
            return {
              ...r,
              currentStep: msg,
              logs: [...r.logs, { timestamp: Date.now(), message: msg, type }],
            };
          }
          return r;
        })
      );
    };

    const updateStatus = (status: AgentRun['status'], result?: string) => {
      setAgentRuns((prev) => prev.map((r) => (r.id === runId ? { ...r, status, result } : r)));
    };

    try {
      addLog('Connecting to Serena MCP backend proxy...', 'action');
      updateStatus('running');

      const response = await hubFetch('/query_project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_name: agent.name,
          tool_name: 'filesystem',
          tool_params_json: JSON.stringify({ action: 'list', path: '.' }),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { status?: string; data?: unknown };
      if (!response.ok || data.status !== 'success') {
        const detail = typeof data.data === 'string' ? data.data : response.statusText;
        throw new Error(`Tool failed (${response.status}): ${detail || 'no details'}`);
      }

      const stringifiedResponse = JSON.stringify(data.data || data);
      const truncated =
        stringifiedResponse.length > 300
          ? stringifiedResponse.substring(0, 300) + '...'
          : stringifiedResponse;
      addLog(`Received response: ${truncated}`, 'success');

      updateStatus('completed', `MCP Execution completed successfully.`);
      grantReward(0.5);
    } catch (err) {
      addLog(
        `Failed to execute protocol: ${err instanceof Error ? err.message : 'Unknown error'}`,
        'error'
      );
      updateStatus('error');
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
          message: `Establishing swarm bridge to target: [HIDDEN_SEQ]`,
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
