import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useStableActions } from './use-stable-actions';

/** The JavaScript sandbox: the buffer, its console output, and the runner. */
function useSandboxState() {
  const [terminalCode, setTerminalCode] = useState(
    '// JavaScript Sandbox\nconsole.log("System initialization complete...");\n\nconst greet = (name) => `Secure interaction with ${name} node established.`;\nconsole.log(greet("Local Agent"));'
  );
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);

  const runCode = () => {
    const logs: string[] = [];
    const originalLog = console.log;
    const originalError = console.error;

    console.log = (...args: any[]) => {
      logs.push(
        args
          .map((arg) => (typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)))
          .join(' ')
      );
      originalLog(...args);
    };

    console.error = (...args: any[]) => {
      logs.push(`ERROR: ${args.join(' ')}`);
      originalError(...args);
    };

    try {
      // Create a wrapper to execute code in self-invoking function scope
      const result = new Function(terminalCode)();
      if (result !== undefined) {
        logs.push(`RESULT: ${String(result)}`);
      }
    } catch (err) {
      logs.push(`RUNTIME ERROR: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      console.log = originalLog;
      console.error = originalError;
      setTerminalOutput((prev) => [
        ...prev,
        `--- Execution @ ${new Date().toLocaleTimeString()} ---`,
        ...logs,
        ' ',
      ]);
    }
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
