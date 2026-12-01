import React from 'react';
import {
  ArrowLeft,
  Cpu as Processor,
  History,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useChat } from '../../state/chat-store';
import { useLiveAnnouncement } from '../../components/use-live-announcer';

export default function AssistantPanel() {
  const {
    assistantFileInputRef,
    chatEndRef,
    chatHistory,
    handleAssistantFileUpload,
    handleAssistantSend,
    isListening,
    isTyping,
    isViewingHistory,
    pendingAttachments,
    selectedSessionId,
    sessions,
    setPendingAttachments,
    setSelectedSessionId,
    setUserInput,
    toggleListening,
    userInput,
  } = useChat();
  // Streamed replies and the "Error connecting to local engine" message both land as the
  // newest assistant turn; the region announces each one once it stops changing.
  const lastAssistantText = [...chatHistory]
    .reverse()
    .find((message) => message.role === 'assistant')?.text;
  const announcement = useLiveAnnouncement(lastAssistantText ?? '');
  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500">
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <div className="flex-1 overflow-y-auto space-y-6 px-2 mb-6 custom-scrollbar">
        {isViewingHistory ? (
          <div className="space-y-4">
            {selectedSessionId ? (
              <div className="space-y-6">
                <button
                  onClick={() => setSelectedSessionId(null)}
                  className="flex items-center gap-2 text-slate-500 hover:text-white transition-colors text-sm font-bold uppercase tracking-widest"
                >
                  <ArrowLeft size={16} />
                  Back to sessions
                </button>
                <div className="p-4 bg-blue-600/10 border border-blue-500/20 rounded-2xl">
                  <h4 className="text-xs font-bold text-blue-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                    <Sparkles size={14} />
                    AI Summary
                  </h4>
                  <p className="text-sm text-slate-300 italic">
                    "{sessions.find((s) => s.id === selectedSessionId)?.summary}"
                  </p>
                </div>
                {sessions
                  .find((s) => s.id === selectedSessionId)
                  ?.messages.map((msg, i) => (
                    <div
                      key={i}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] p-4 rounded-2xl ${
                          msg.role === 'user'
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20'
                            : 'bg-slate-900/80 border border-slate-800 text-slate-200'
                        }`}
                      >
                        <p className="text-xs font-bold opacity-50 uppercase tracking-widest mb-1">
                          {msg.role}
                        </p>
                        <p className="text-sm leading-relaxed">{msg.text}</p>
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap gap-2">
                            {msg.attachments.map((att, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-1.5 bg-blue-700/30 px-2 py-1 rounded text-[10px] font-mono"
                              >
                                <Paperclip size={10} />
                                {att.name}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">
                  Past Conversations
                </h3>
                {sessions.map((session) => (
                  <button
                    key={session.id}
                    onClick={() => setSelectedSessionId(session.id)}
                    className="w-full text-left p-4 bg-slate-900/50 border border-slate-800 rounded-2xl hover:border-blue-500/50 hover:bg-slate-900 transition-all group"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[10px] font-mono text-slate-600 uppercase tracking-widest">
                        {new Date(session.updatedAt).toLocaleDateString()}{' '}
                        {new Date(session.updatedAt).toLocaleTimeString()}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 bg-blue-500/10 text-blue-400 rounded-full font-bold uppercase">
                        {session.messages.length} Messages
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 line-clamp-2 italic group-hover:text-blue-200 transition-colors">
                      "{session.summary}"
                    </p>
                  </button>
                ))}
                {sessions.length === 0 && (
                  <div className="h-40 flex flex-col items-center justify-center text-slate-600 opacity-50">
                    <History size={40} className="mb-2" />
                    <p>No past conversations found.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {chatHistory.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50">
                <div className="p-4 bg-blue-600/10 rounded-full text-blue-500">
                  <Processor size={48} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-300">Local Intelligence Node</h3>
                  <p className="text-sm max-w-xs mx-auto">
                    Interface for your locally attached AI models. No data leaves this hub.
                  </p>
                </div>
              </div>
            )}
            {chatHistory.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] p-4 rounded-2xl ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20'
                      : 'bg-slate-900/80 border border-slate-800 text-slate-200'
                  }`}
                >
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap gap-2">
                      {msg.attachments.map((att, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-1.5 bg-blue-700/30 px-2 py-1 rounded text-[10px] font-mono"
                        >
                          <Paperclip size={10} />
                          {att.name}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl">
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce"></div>
                    <div className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                    <div className="w-1.5 h-1.5 bg-slate-500 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={chatEndRef} />
      </div>

      {!isViewingHistory && (
        <div className="space-y-4 shrink-0">
          {/* Pending Attachments */}
          {pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-2">
              {pendingAttachments.map((att, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-full px-3 py-1 text-[10px] text-slate-300"
                >
                  <Paperclip size={10} className="text-blue-400" />
                  <span className="max-w-[100px] truncate">{att.name}</span>
                  <button
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="hover:text-rose-400 transition-colors"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="relative flex items-center gap-2">
            <input
              type="file"
              ref={assistantFileInputRef}
              onChange={handleAssistantFileUpload}
              className="hidden"
              multiple
            />
            <input
              type="text"
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAssistantSend()}
              placeholder="Query local intelligence node..."
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl py-4 pl-6 pr-32 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all text-sm shadow-xl shadow-black/20"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
              <button
                onClick={() => assistantFileInputRef.current?.click()}
                className="p-2 bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 rounded-xl transition-all"
                title="Attach file"
              >
                <Paperclip size={18} />
              </button>
              <button
                onClick={toggleListening}
                className={`p-2 rounded-xl transition-all ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse shadow-lg shadow-rose-500/40'
                    : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                }`}
                title={isListening ? 'Stop listening' : 'Start voice input'}
              >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <button
                onClick={handleAssistantSend}
                disabled={(!userInput.trim() && pendingAttachments.length === 0) || isTyping}
                className="p-2 bg-blue-600 text-white rounded-xl hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 transition-all shadow-lg shadow-blue-600/20"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
