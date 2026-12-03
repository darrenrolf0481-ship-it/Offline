import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Ollama } from 'ollama/browser';

import type { DownloadProgress, LLMConfig } from '../../types';
import { hubFetch, hubHeaders } from '../../lib/hub';
import { pickInstalledModel } from '../../lib/llm';
import { readLocal, writeLocal } from '../../lib/storage';
import { useStableActions } from './use-stable-actions';
import { useTimers } from './use-timers';

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  provider: 'ollama',
  endpoint: '/api/ollama',
  // Tool-capable, so agent runs work out of the box (plain llama3 cannot call tools).
  model: 'llama3.1',
  systemPrompt:
    'You are the Sentinel Core, the central intelligence coordinator for this local offline hub. You operate under the Sentinel Protocol Φ. Your primary directive is secure, local-first data processing and analysis. Prioritize privacy, technical precision, and concise intervention.',
};

/**
 * Local model configuration, connection health and model downloads. The chat and
 * workspace slices read `llmConfig`/`getOllama` from here, so this slice must stay free
 * of any dependency on them.
 */
function useLlmState() {
  const [llmConfig, setLlmConfig] = useState<LLMConfig>(() =>
    readLocal<LLMConfig>('hub_llm_config', DEFAULT_LLM_CONFIG)
  );
  const [models, setModels] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<
    'connected' | 'disconnected' | 'checking'
  >('checking');
  const [pullingModel, setPullingModel] = useState<string | null>(null);
  const [pullProgress, setPullProgress] = useState<DownloadProgress | null>(null);
  const [pullError, setPullError] = useState<string | null>(null);

  // MCP Config
  const [githubMcpToken, setGithubMcpToken] = useState<string>('');
  const [githubMcpStatus, setGithubMcpStatus] = useState<{ loading: boolean; message: string }>({
    loading: false,
    message: '',
  });

  const lastOllamaRef = useRef<{ host: string; client: Ollama } | null>(null);
  const { scheduleTimer } = useTimers();

  // Only the endpoint affects the client identity, so callers can depend on it safely.
  const getOllama = useCallback(() => {
    let host = llmConfig.endpoint;
    if (host.startsWith('/')) {
      host = window.location.origin + host;
    }
    if (!lastOllamaRef.current || lastOllamaRef.current.host !== host) {
      // `/api/ollama` is token-gated like the rest of the hub API.
      lastOllamaRef.current = { host, client: new Ollama({ host, headers: hubHeaders() }) };
    }
    return lastOllamaRef.current.client;
  }, [llmConfig.endpoint]);

  const checkConnection = async () => {
    setConnectionStatus('checking');
    try {
      const ollama = getOllama();
      const response = await ollama.list();
      const availableModels = response.models.map((m) => m.name);
      setModels(availableModels);
      // `capabilities` and `remote_host` come from newer Ollama versions; older ones omit them.
      const installed = response.models.map((m) => {
        const extra = m as unknown as { capabilities?: unknown; remote_host?: unknown };
        return {
          name: m.name,
          capabilities: Array.isArray(extra.capabilities)
            ? extra.capabilities.filter((c): c is string => typeof c === 'string')
            : undefined,
          remoteHost: typeof extra.remote_host === 'string' ? extra.remote_host : undefined,
        };
      });
      const fallback = pickInstalledModel(llmConfig.model, installed, DEFAULT_LLM_CONFIG.model);
      if (fallback) setLlmConfig((prev) => ({ ...prev, model: fallback }));
      setConnectionStatus('connected');
    } catch {
      // Silently handle disconnected state to prevent UI error overlays
      setConnectionStatus('disconnected');
    }
  };

  const setupGithubMcp = async () => {
    setGithubMcpStatus({ loading: true, message: 'Connecting...' });
    try {
      const res = await hubFetch('/api/setup-mcp-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: githubMcpToken }),
      });
      const data = await res.json();
      if (data.status === 'success') {
        setGithubMcpStatus({ loading: false, message: data.message });
      } else {
        setGithubMcpStatus({ loading: false, message: 'Error: ' + data.message });
      }
    } catch (err) {
      setGithubMcpStatus({
        loading: false,
        message: 'Failed: ' + (err instanceof Error ? err.message : 'Unknown error'),
      });
    }
  };

  const pullModel = async (modelName: string) => {
    setPullingModel(modelName);
    setPullProgress(null);
    setPullError(null);

    try {
      const ollama = getOllama();
      const stream = await ollama.pull({ model: modelName, stream: true });

      for await (const part of stream) {
        if (part.total && part.completed) {
          const percent = Math.round((part.completed / part.total) * 100);
          setPullProgress({ ...part, percent });
        } else {
          setPullProgress({ status: part.status });
        }
      }

      // Refresh models after successful pull
      await checkConnection();
      setPullingModel(null);
      setPullProgress({ status: 'Completed' });
      scheduleTimer(() => setPullProgress(null), 3000);
    } catch (error) {
      setPullError(error instanceof Error ? error.message : 'Unknown error');
      setPullingModel(null);
    }
  };

  useEffect(() => {
    writeLocal('hub_llm_config', llmConfig);
    checkConnection();
    // Only re-check when the endpoint actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llmConfig.endpoint]);

  const actions = useStableActions({
    checkConnection,
    getOllama,
    pullModel,
    setGithubMcpToken,
    setGithubMcpStatus,
    setLlmConfig,
    setupGithubMcp,
  });

  return useMemo(
    () => ({
      llmConfig,
      models,
      connectionStatus,
      pullingModel,
      pullProgress,
      pullError,
      githubMcpToken,
      githubMcpStatus,
      ...actions,
    }),
    [
      llmConfig,
      models,
      connectionStatus,
      pullingModel,
      pullProgress,
      pullError,
      githubMcpToken,
      githubMcpStatus,
      actions,
    ]
  );
}

export type LlmValue = ReturnType<typeof useLlmState>;

const LlmContext = createContext<LlmValue | null>(null);

export function LlmProvider({ children }: { children: ReactNode }) {
  const value = useLlmState();
  return <LlmContext.Provider value={value}>{children}</LlmContext.Provider>;
}

export function useLlm(): LlmValue {
  const context = useContext(LlmContext);
  if (!context) throw new Error('useLlm() must be used inside <HubProvider>');
  return context;
}
