import React, { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { useStableActions } from './use-stable-actions';

export type HubTab =
  | 'dashboard'
  | 'assistant'
  | 'notes'
  | 'terminal'
  | 'sentinel'
  | 'workspace'
  | 'agents';

/**
 * Navigation and overlay state. This is the only slice the shell needs for layout, so a
 * note edit or a model pull no longer re-renders the sidebar and header.
 */
function useHubUiState() {
  const [activeTab, setActiveTab] = useState<HubTab>('dashboard');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobileNotesEditorOpen, setIsMobileNotesEditorOpen] = useState(false);
  const [isMobileWorkspaceEditorOpen, setIsMobileWorkspaceEditorOpen] = useState(false);
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);

  const actions = useStableActions({
    setActiveTab,
    setIsSettingsOpen,
    setIsSidebarOpen,
    setIsMobileNotesEditorOpen,
    setIsMobileWorkspaceEditorOpen,
    setIsDownloadModalOpen,
  });

  return useMemo(
    () => ({
      activeTab,
      isSettingsOpen,
      isSidebarOpen,
      isMobileNotesEditorOpen,
      isMobileWorkspaceEditorOpen,
      isDownloadModalOpen,
      ...actions,
    }),
    [
      activeTab,
      isSettingsOpen,
      isSidebarOpen,
      isMobileNotesEditorOpen,
      isMobileWorkspaceEditorOpen,
      isDownloadModalOpen,
      actions,
    ]
  );
}

export type HubUiValue = ReturnType<typeof useHubUiState>;

const HubUiContext = createContext<HubUiValue | null>(null);

export function HubUiProvider({ children }: { children: ReactNode }) {
  const value = useHubUiState();
  return <HubUiContext.Provider value={value}>{children}</HubUiContext.Provider>;
}

export function useHubUi(): HubUiValue {
  const context = useContext(HubUiContext);
  if (!context) throw new Error('useHubUi() must be used inside <HubProvider>');
  return context;
}
