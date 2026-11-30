import React, { type ReactNode } from 'react';

import { AgentsProvider } from './agents-store';
import { ChatProvider } from './chat-store';
import { LlmProvider } from './llm-store';
import { NotesProvider } from './notes-store';
import { SandboxProvider } from './sandbox-store';
import { SentinelProvider } from './sentinel-store';
import { HubUiProvider } from './ui-store';
import { WorkspaceProvider } from './workspace-store';

/**
 * Composes the state slices. Order is dependency order: a slice may only read the
 * slices above it.
 *
 *   ui → llm → notes → sentinel → chat → workspace → agents
 *
 * Each slice owns its own context, so a change in one only re-renders the components
 * that actually read it instead of the whole hub.
 */
export function HubProvider({ children }: { children: ReactNode }) {
  return (
    <HubUiProvider>
      <LlmProvider>
        <NotesProvider>
          <SentinelProvider>
            <ChatProvider>
              <WorkspaceProvider>
                <AgentsProvider>
                  <SandboxProvider>{children}</SandboxProvider>
                </AgentsProvider>
              </WorkspaceProvider>
            </ChatProvider>
          </SentinelProvider>
        </NotesProvider>
      </LlmProvider>
    </HubUiProvider>
  );
}
