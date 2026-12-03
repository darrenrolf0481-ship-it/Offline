import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { ChatMessage, ChatSession } from '../../types';
import { hashContext } from '../../lib/hash';
import { newId } from '../../lib/id';
import { streamChat } from '../../lib/llm';
import { usePersistedState } from '../../lib/storage';
import { useLlm } from './llm-store';
import { useSentinel } from './sentinel-store';
import { useStableActions } from './use-stable-actions';

type ChatRole = 'system' | 'user';

/** Minimal Web Speech API surface this slice uses (not in the TS DOM lib). */
interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResultList {
  [index: number]: { [index: number]: SpeechRecognitionAlternative };
}
interface SpeechRecognitionEventLike {
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEventLike {
  error?: string;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
interface SpeechRecognitionCtor {
  new (): SpeechRecognitionLike;
}
function speechRecognitionCtor(): SpeechRecognitionCtor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Conversation state: the live thread, saved sessions, composer input, attachments and
 * voice input. It reads the endocrine/avoidance state so replies can be shaped by it,
 * but it owns none of it.
 */
function useChatState() {
  const { llmConfig, getOllama } = useLlm();
  const {
    avoidanceMap,
    brainState,
    getAssociativeCorrection,
    grantReward,
    longTermMemory,
    setLongTermMemory,
    setShortTermMemory,
    triggerPainSignal,
  } = useSentinel();

  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [sessions, setSessions] = usePersistedState<ChatSession[]>('hub_sessions', []);
  const [isViewingHistory, setIsViewingHistory] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [userInput, setUserInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<{ name: string; content: string }[]>(
    []
  );
  const [isTyping, setIsTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const assistantFileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Initialize Speech Recognition
  useEffect(() => {
    const Ctor = speechRecognitionCtor();
    if (Ctor) {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setUserInput((prev) => prev + (prev ? ' ' : '') + transcript);
        setIsListening(false);
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      const recognition = recognitionRef.current;
      if (!recognition) return;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.stop();
      } catch {
        /* never started */
      }
    };
  }, []);

  // Scroll Chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isTyping]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      if (recognitionRef.current) {
        recognitionRef.current.start();
        setIsListening(true);
      } else {
        alert('Speech recognition is not supported in this browser.');
      }
    }
  };

  const handleAssistantFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        setPendingAttachments((prev) => [...prev, { name: file.name, content: content || '' }]);
      };
      reader.readAsText(file);
    });

    if (assistantFileInputRef.current) assistantFileInputRef.current.value = '';
  };

  const summarizeChat = async () => {
    if (chatHistory.length < 2) {
      setChatHistory([]);
      return;
    }

    setIsTyping(true);
    const fallbackSession = (): ChatSession => ({
      id: newId(),
      messages: [...chatHistory],
      summary: 'No summary available (Connection error)',
      updatedAt: Date.now(),
    });
    try {
      const ollama = getOllama();
      const chatContext = chatHistory.map((m) => `${m.role.toUpperCase()}: ${m.text}`).join('\n');
      const summary = await streamChat(
        ollama,
        {
          model: llmConfig.model,
          messages: [
            {
              role: 'system',
              content:
                'Summarize the following conversation in one or two sentences. Focus on the main topics discussed.',
            },
            { role: 'user', content: chatContext },
          ],
        },
        () => {}
      );

      const newSession: ChatSession = {
        id: newId(),
        messages: [...chatHistory],
        summary,
        updatedAt: Date.now(),
      };

      setSessions((prev) => [newSession, ...prev]);
      setChatHistory([]);
    } catch {
      setSessions((prev) => [fallbackSession(), ...prev]);
      setChatHistory([]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleAssistantSend = async () => {
    if (!userInput.trim() && pendingAttachments.length === 0) return;

    // Phase 1: Associative Correction
    const correctedInput = getAssociativeCorrection(userInput);

    // Phase 2: Pain Pathway Check
    const contextHash = hashContext(correctedInput);
    const painNode = avoidanceMap.find((n) => n.contextHash === contextHash);
    if (painNode && brainState.cortisol > 0.6) {
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'system',
          text: `PAIN_THRESHOLD_EXCEEDED: Sentinel is avoiding this context due to previous instability: ${painNode.reason}`,
        },
      ]);
    }

    const userMsg: ChatMessage = {
      role: 'user',
      text: correctedInput,
      attachments: [...pendingAttachments],
    };

    setChatHistory((prev) => [...prev, userMsg]);
    setShortTermMemory((prev) => [...prev, userMsg].slice(-10)); // STM Buffer
    setUserInput('');
    setPendingAttachments([]);
    setIsTyping(true);

    try {
      const ollama = getOllama();
      const messages: { role: ChatRole; content: string }[] = [];

      // Dynamic System Prompt based on Endocrine State
      let dynamicPrompt = llmConfig.systemPrompt;
      if (brainState.cortisol > 0.7) {
        dynamicPrompt +=
          ' [STRESS_PROTOCOL_ACTIVE]: Accuracy is critical. Minimize risk. Be formal.';
      }
      if (brainState.dopamine > 0.8) {
        dynamicPrompt +=
          ' [NEUROPLASTICITY_HIGH]: Suggest innovative architectural improvements. Think broadly.';
      }

      messages.push({ role: 'system', content: dynamicPrompt });

      // LTM Semantic Context (Simulated by injecting relevant experiences)
      const relevantMemory = longTermMemory.find((exp) => correctedInput.includes(exp.intent));
      if (relevantMemory) {
        messages.push({
          role: 'system',
          content: `LTM_RETRIEVAL: Remember previously ${relevantMemory.sentiment} outcome for '${relevantMemory.intent}'. Previous Action: ${relevantMemory.actionTaken}`,
        });
      }

      userMsg.attachments?.forEach((att) => {
        messages.push({
          role: 'system',
          content: `Knowledge Source [file: ${att.name}]:\n${att.content}`,
        });
      });

      messages.push({ role: 'user', content: userMsg.text });

      setChatHistory((prev) => [...prev, { role: 'assistant', text: '' }]);

      const reply = await streamChat(ollama, { model: llmConfig.model, messages }, (partial) => {
        setChatHistory((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: 'assistant', text: partial };
          return next;
        });
      });

      const assistantMsg: ChatMessage = { role: 'assistant', text: reply };
      setShortTermMemory((prev) => [...prev, assistantMsg].slice(-10));

      // Successful inference grants small reward
      grantReward(0.1);

      // Record experience
      const newExp = {
        id: newId(),
        intent: correctedInput.split(' ').slice(0, 3).join(' '),
        sentiment: 'positive' as const,
        actionTaken: 'Inference',
        outcomeValue: 1,
        timestamp: Date.now(),
      };
      setLongTermMemory((prev) => [newExp, ...prev]);
    } catch (error) {
      triggerPainSignal('Connection Error/Instability', correctedInput);
      const failure: ChatMessage = {
        role: 'assistant',
        text: `Error connecting to local engine: ${error instanceof Error ? error.message : 'Unknown error'}.`,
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

  const actions = useStableActions({
    handleAssistantFileUpload,
    handleAssistantSend,
    setChatHistory,
    setIsListening,
    setIsTyping,
    setIsViewingHistory,
    setPendingAttachments,
    setSelectedSessionId,
    setSessions,
    setUserInput,
    summarizeChat,
    toggleListening,
  });

  return useMemo(
    () => ({
      chatHistory,
      sessions,
      isViewingHistory,
      selectedSessionId,
      userInput,
      pendingAttachments,
      isTyping,
      isListening,
      chatEndRef,
      assistantFileInputRef,
      ...actions,
    }),
    [
      chatHistory,
      sessions,
      isViewingHistory,
      selectedSessionId,
      userInput,
      pendingAttachments,
      isTyping,
      isListening,
      actions,
    ]
  );
}

export type ChatValue = ReturnType<typeof useChatState>;

const ChatContext = createContext<ChatValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const value = useChatState();
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatValue {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat() must be used inside <HubProvider>');
  return context;
}
