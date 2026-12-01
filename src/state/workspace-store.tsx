import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { GitCommit, GitState, Project, Task, VFile, VFolder } from '../../types';
import { streamChat } from '../../lib/llm';
import { usePersistedState } from '../../lib/storage';
import { useChat } from './chat-store';
import { useLlm } from './llm-store';
import { useSentinel } from './sentinel-store';
import { useStableActions } from './use-stable-actions';
import { useTimers } from './use-timers';
import { useHubUi } from './ui-store';

function getLanguageFromExtension(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    css: 'css',
    html: 'html',
    json: 'json',
    md: 'markdown',
    py: 'python',
    rb: 'ruby',
    go: 'go',
    rs: 'rust',
    sh: 'shell',
  };
  return map[ext] || 'text';
}

/**
 * Projects, virtual files and folders, the in-memory git model and tasks. AI actions
 * live here too because they mutate project files and then hand the prompt to the chat.
 */
function useWorkspaceState() {
  const { setActiveTab, setIsMobileWorkspaceEditorOpen } = useHubUi();
  const { getOllama, llmConfig } = useLlm();
  const { setChatHistory, setIsTyping } = useChat();
  const { grantReward, triggerPainSignal } = useSentinel();
  const { scheduleTimer } = useTimers();

  const [projects, setProjects] = usePersistedState<Project[]>('hub_projects', []);
  const [files, setFiles] = usePersistedState<VFile[]>('hub_files', []);
  const [folders, setFolders] = usePersistedState<VFolder[]>('hub_folders', []);
  const [gitStates, setGitStates] = usePersistedState<GitState[]>('hub_git', []);
  const [tasks, setTasks] = usePersistedState<Task[]>('hub_tasks', []);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'explorer' | 'git' | 'tasks'>('explorer');
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [targetUploadFolderId, setTargetUploadFolderId] = useState<string | null>(null);

  const workspaceFileInputRef = useRef<HTMLInputElement>(null);
  const zipUploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!activeProjectId && projects.length > 0) setActiveProjectId(projects[0].id);
  }, [projects, activeProjectId]);

  // --- Project & File Management ---
  const addProject = () => {
    const newProject: Project = {
      id: Date.now().toString(),
      name: 'New Project',
      description: 'System-initialized workspace node.',
      updatedAt: Date.now(),
    };
    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newProject.id);
  };

  const deleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setFiles((prev) => prev.filter((f) => f.projectId !== id));
    setFolders((prev) => prev.filter((f) => f.projectId !== id));
    if (activeProjectId === id) setActiveProjectId(null);
  };

  const addFolder = (projectId: string) => {
    const newFolder: VFolder = {
      id: Date.now().toString(),
      name: 'New Folder',
      projectId: projectId,
      updatedAt: Date.now(),
    };
    setFolders((prev) => [...prev, newFolder]);
  };

  const renameFolder = (id: string, name: string) => {
    setFolders((prev) =>
      prev.map((f) => (f.id === id ? { ...f, name, updatedAt: Date.now() } : f))
    );
  };

  const deleteFolder = (id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id));
    // Orphaned files will go to root (folderId = null)
    setFiles((prev) => prev.map((f) => (f.folderId === id ? { ...f, folderId: null } : f)));
  };

  const addFile = (projectId: string, folderId: string | null = null) => {
    const newFile: VFile = {
      id: Date.now().toString(),
      name: 'script.js',
      content: '// Local JS Entry Point\nconsole.log("Hello from Sentinel Code Node");',
      language: 'javascript',
      projectId: projectId,
      folderId: folderId,
      updatedAt: Date.now(),
    };
    setFiles((prev) => [...prev, newFile]);
    setActiveFileId(newFile.id);
    setIsMobileWorkspaceEditorOpen(true);
  };

  const updateFileContent = (id: string, content: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, content, updatedAt: Date.now() } : f))
    );
  };

  const renameFile = (id: string, name: string) => {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, name, updatedAt: Date.now() } : f)));
  };

  const deleteFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    if (activeFileId === id) setActiveFileId(null);
  };

  const formatCode = async () => {
    if (!activeFileId) return;
    const file = files.find((f) => f.id === activeFileId);
    if (!file) return;

    try {
      let parser = 'babel';
      if (file.language === 'typescript') parser = 'typescript';
      if (file.language === 'css') parser = 'css';
      if (file.language === 'html') parser = 'html';
      if (file.name.endsWith('.json')) parser = 'json';

      // Prettier and its grammars are ~1MB of the bundle: load them on demand only.
      const [prettier, babelPlugin, estreePlugin, tsPlugin, cssPlugin, htmlPlugin] =
        await Promise.all([
          import('prettier/standalone'),
          import('prettier/plugins/babel'),
          import('prettier/plugins/estree'),
          import('prettier/plugins/typescript'),
          import('prettier/plugins/postcss'),
          import('prettier/plugins/html'),
        ]);

      const formatted = await prettier.format(file.content, {
        parser: parser,
        plugins: [
          babelPlugin,
          estreePlugin,
          tsPlugin,
          cssPlugin,
          htmlPlugin,
        ] as unknown as import('prettier').Plugin[],
        semi: true,
        singleQuote: true,
        printWidth: 100,
        trailingComma: 'es5',
      });

      updateFileContent(activeFileId, formatted);
      grantReward(0.05); // Small reward for keeping code clean
    } catch (error) {
      console.error('Prettier formatting failed:', error);
      triggerPainSignal('Formatting failed due to syntax errors', file.content);
    }
  };

  const handleWorkspaceFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    projectId: string,
    folderId: string | null = null
  ) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    Array.from(selectedFiles).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        const newFile: VFile = {
          id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
          name: file.name,
          content: content || '',
          language: getLanguageFromExtension(file.name),
          projectId: projectId,
          folderId: folderId,
          updatedAt: Date.now(),
        };
        setFiles((prev) => [...prev, newFile]);
        setActiveFileId(newFile.id);
      };
      reader.readAsText(file);
    });
  };

  const handleZipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.name.endsWith('.zip')) return;

    try {
      const { default: JSZip } = await import('jszip');
      const contents = await new JSZip().loadAsync(file);
      const projectId = Date.now().toString();
      const projectName = file.name.replace('.zip', '');

      const newProject: Project = {
        id: projectId,
        name: projectName,
        description: `Imported from ${file.name}`,
        updatedAt: Date.now(),
      };

      const folderMap = new Map<string, string>(); // path -> folderId
      const newFiles: VFile[] = [];
      const newFolders: VFolder[] = [];
      const paths = Object.keys(contents.files);

      // Process all paths to ensure every folder exists in our flat map
      for (const path of paths) {
        const item = contents.files[path];
        const parts = path.split('/').filter(Boolean);

        if (item.dir) {
          let currentPath = '';
          for (const part of parts) {
            currentPath += part + '/';
            if (!folderMap.has(currentPath)) {
              const folderId = Math.random().toString(36).substr(2, 9);
              folderMap.set(currentPath, folderId);
              newFolders.push({
                id: folderId,
                name: currentPath.slice(0, -1), // Show full path for context in flat list
                projectId: projectId,
                updatedAt: Date.now(),
              });
            }
          }
        } else {
          // ensure parent folders exist for files too, even if not explicitly in zip
          let currentPath = '';
          for (let i = 0; i < parts.length - 1; i++) {
            currentPath += parts[i] + '/';
            if (!folderMap.has(currentPath)) {
              const folderId = Math.random().toString(36).substr(2, 9);
              folderMap.set(currentPath, folderId);
              newFolders.push({
                id: folderId,
                name: currentPath.slice(0, -1),
                projectId: projectId,
                updatedAt: Date.now(),
              });
            }
          }
        }
      }

      for (const path of paths) {
        const item = contents.files[path];
        if (!item.dir) {
          const parts = path.split('/');
          const fileName = parts.pop()!;
          const parentPath = parts.join('/') + (parts.length > 0 ? '/' : '');
          const folderId = folderMap.get(parentPath) || null;

          // skip system files often found in zips
          if (fileName === '.DS_Store' || fileName.startsWith('._') || fileName === '__MACOSX')
            continue;

          const content = await item.async('string');
          newFiles.push({
            id: Math.random().toString(36).substr(2, 9),
            name: fileName,
            content,
            language: getLanguageFromExtension(fileName),
            projectId: projectId,
            folderId: folderId,
            updatedAt: Date.now(),
          });
        }
      }

      setProjects((prev) => [newProject, ...prev]);
      setFolders((prev) => [...prev, ...newFolders]);
      setFiles((prev) => [...prev, ...newFiles]);
      setActiveProjectId(projectId);
      grantReward(0.5);
    } catch (err) {
      console.error('Zip import failed:', err);
      triggerPainSignal('Zip archive corrupted or incompatible.', file.name);
    } finally {
      e.target.value = '';
    }
  };

  // --- AI Code Intelligence ---
  const aiCodeAction = async (
    action: 'analyze' | 'refactor' | 'debug' | 'discuss',
    fileId: string
  ) => {
    const file = files.find((f) => f.id === fileId);
    if (!file) return;

    setIsTyping(true);
    setActiveTab('assistant');

    const prompts = {
      analyze: `Analyze the following code for security vulnerabilities, architectural flaws, and performance bottlenecks. Provide a technical assessment.\n\nCODE:\n${file.content}`,
      refactor: `Refactor the following code to be more concise, readable, and professional. Follow local-first clean code standards. Return only the refactored code wrapped in markdown code blocks.\n\nCODE:\n${file.content}`,
      debug: `Identify potential bugs or runtime errors in the following code and provide fixes. Explain your reasoning.\n\nCODE:\n${file.content}`,
      discuss: `I want to discuss this code with you. Here is the source for '${file.name}':\n\n\`\`\`${file.language}\n${file.content}\n\`\`\`\n\nWhat are your initial thoughts or how can we improve this architecture?`,
    };

    const userMsg = {
      role: 'user' as const,
      text: `Sentinel, let's ${action} this file: ${file.name}`,
    };
    setChatHistory((prev) => [...prev, userMsg]);

    try {
      const ollama = getOllama();
      setChatHistory((prev) => [...prev, { role: 'assistant', text: '' }]);

      await streamChat(
        ollama,
        {
          model: llmConfig.model,
          messages: [
            { role: 'system', content: llmConfig.systemPrompt },
            { role: 'user', content: prompts[action] },
          ],
        },
        (partial) =>
          setChatHistory((prev) => {
            const next = [...prev];
            next[next.length - 1] = { role: 'assistant', text: partial };
            return next;
          })
      );
    } catch (error) {
      console.error('AI Code Action failed:', error);
      const failure = {
        role: 'assistant' as const,
        text: 'Protocol failure during AI code analysis.',
      };
      setChatHistory((prev) =>
        prev[prev.length - 1]?.role === 'assistant' && prev[prev.length - 1].text === ''
          ? [...prev.slice(0, -1), failure]
          : [...prev, failure]
      );
    } finally {
      setIsTyping(false);
    }
  };

  // --- Git Integration ---
  const getGitState = (projectId: string) => {
    return (
      gitStates.find((gs) => gs.projectId === projectId) || {
        projectId,
        stagedFiles: [],
        commits: [],
        isInitialized: false,
      }
    );
  };

  const initGitRepo = (projectId: string) => {
    setGitStates((prev) => [
      ...prev.filter((gs) => gs.projectId !== projectId),
      { projectId, stagedFiles: [], commits: [], isInitialized: true },
    ]);
  };

  const stageFile = (projectId: string, fileId: string) => {
    setGitStates((prev) =>
      prev.map((gs) => {
        if (gs.projectId === projectId) {
          const staged = new Set(gs.stagedFiles);
          if (staged.has(fileId)) staged.delete(fileId);
          else staged.add(fileId);
          return { ...gs, stagedFiles: Array.from(staged) };
        }
        return gs;
      })
    );
  };

  const commitChanges = (projectId: string, message: string) => {
    const state = getGitState(projectId);
    if (!state.isInitialized || state.stagedFiles.length === 0) return;

    const snapshot = files
      .filter((f) => state.stagedFiles.includes(f.id))
      .map((f) => ({ id: f.id, content: f.content }));

    const newCommit: GitCommit = {
      id: Math.random().toString(36).substr(2, 9),
      message,
      timestamp: Date.now(),
      author: 'Sentinel Core',
      files: snapshot,
    };

    setGitStates((prev) =>
      prev.map((gs) => {
        if (gs.projectId === projectId) {
          return {
            ...gs,
            commits: [newCommit, ...gs.commits],
            stagedFiles: [],
          };
        }
        return gs;
      })
    );

    grantReward(0.2); // Success reward
  };

  const handlePushRepo = async (projectId: string) => {
    const state = getGitState(projectId);
    if (!state.isInitialized || state.commits.length === 0) return;

    setIsTyping(true);
    setActiveTab('assistant');
    setChatHistory((prev) => [
      ...prev,
      { role: 'user', text: `Sentinel, push branch 'main' to local relay.` },
    ]);

    scheduleTimer(() => {
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `PROTOCOL_SECURE: Repository '${projects.find((p) => p.id === projectId)?.name}' successfully replicated to encrypted vault at 127.0.0.1:GIT_HUB. Delta: ${state.commits.length} commits.`,
        },
      ]);
      setIsTyping(false);
      grantReward(0.3);
    }, 1500);
  };

  // --- Task Management ---
  const addTask = (projectId: string) => {
    const newTask: Task = {
      id: Date.now().toString(),
      projectId,
      title: 'New Task',
      description: '',
      priority: 'medium',
      status: 'pending',
      updatedAt: Date.now(),
    };
    setTasks((prev) => [...prev, newTask]);
  };

  const updateTask = (id: string, updates: Partial<Task>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates, updatedAt: Date.now() } : t))
    );
  };

  const deleteTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const actions = useStableActions({
    addFile,
    addFolder,
    addProject,
    addTask,
    aiCodeAction,
    commitChanges,
    deleteFile,
    deleteFolder,
    deleteProject,
    deleteTask,
    formatCode,
    getGitState,
    handlePushRepo,
    handleWorkspaceFileUpload,
    handleZipUpload,
    initGitRepo,
    renameFile,
    renameFolder,
    setActiveFileId,
    setActiveProjectId,
    setExpandedFolders,
    setFiles,
    setFolders,
    setGitStates,
    setRenamingFolderId,
    setTargetUploadFolderId,
    setTasks,
    setWorkspaceTab,
    stageFile,
    updateFileContent,
    updateTask,
  });

  return useMemo(
    () => ({
      projects,
      files,
      folders,
      gitStates,
      tasks,
      activeProjectId,
      activeFileId,
      workspaceTab,
      expandedFolders,
      renamingFolderId,
      targetUploadFolderId,
      workspaceFileInputRef,
      zipUploadInputRef,
      ...actions,
    }),
    [
      projects,
      files,
      folders,
      gitStates,
      tasks,
      activeProjectId,
      activeFileId,
      workspaceTab,
      expandedFolders,
      renamingFolderId,
      targetUploadFolderId,
      actions,
    ]
  );
}

export type WorkspaceValue = ReturnType<typeof useWorkspaceState>;

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const value = useWorkspaceState();
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace() must be used inside <HubProvider>');
  return context;
}
