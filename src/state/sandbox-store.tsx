import React, { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { executeSandboxCode } from '../lib/sandbox';
import { useStableActions } from './use-stable-actions';

/** The JavaScript sandbox: the buffer, its console output, and the runner. */
function useSandboxState() {
  const [terminalCode, setTerminalCode] = useState(
    '// JavaScript Sandbox\nconsole.log("System initialization complete...");\n\nconst greet = (name) => `Secure interaction with ${name} node established.`;\nconsole.log(greet("Local Agent"));'
  );
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);

  /**
   * Run `code` (default: the current buffer) in the isolated sandbox. Callers that set the
   * buffer and run in the same tick must pass the code, because state has not updated yet.
   */
  const runCode = async (code?: string) => {
    const source = typeof code === 'string' ? code : terminalCode;
    setTerminalOutput((prev) => [
      ...prev,
      `--- Execution @ ${new Date().toLocaleTimeString()} ---`,
    ]);
    const logs = await executeSandboxCode(source);
    setTerminalOutput((prev) => [...prev, ...logs, ' ']);
  };

  const actions = useStableActions({
    runCode,
    setTerminalCode,
    setTerminalOutput,
  });

  return useMemo(
    () => ({
      terminalCode,
      terminalOutput,
      ...actions,
    }),
    [terminalCode, terminalOutput, actions]
  );
}

export type SandboxValue = ReturnType<typeof useSandboxState>;

const SandboxContext = createContext<SandboxValue | null>(null);

export function SandboxProvider({ children }: { children: ReactNode }) {
  const value = useSandboxState();
  return <SandboxContext.Provider value={value}>{children}</SandboxContext.Provider>;
}

export function useSandbox(): SandboxValue {
  const context = useContext(SandboxContext);
  if (!context) throw new Error('useSandbox() must be used inside <HubProvider>');
  return context;
}
