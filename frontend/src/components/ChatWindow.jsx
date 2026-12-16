import { useEffect, useRef, useState } from 'react';
import { Send, Square, Sparkles, Menu, ShieldCheck } from 'lucide-react';
import MessageBubble from './MessageBubble.jsx';

const STARTER_PROMPTS = [
  'Summarize the key points from my uploaded documents.',
  'List the important technical rules or steps mentioned in the docs.',
  'What is the CEO’s favorite movie? (Anti-hallucination test)',
];

export default function ChatWindow({
  sessionTitle,
  messages,
  documentsCount,
  isStreaming,
  searchEngine,
  errorBanner,
  onSendMessage,
  onStopStreaming,
  onOpenSidebar,
}) {
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const submitMessage = (text) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitMessage(input);
    }
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-slate-950">
      {/* Top Bar */}
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="rounded-lg border border-slate-800 p-1.5 text-slate-300 hover:bg-slate-900 lg:hidden"
            aria-label="Open sidebar"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-100">
              {sessionTitle || 'New Chat'}
            </h2>
            <p className="text-[11px] text-slate-400">
              {documentsCount} document{documentsCount === 1 ? '' : 's'} indexed
              {searchEngine ? ` · Vector Engine: ${searchEngine}` : ''}
            </p>
          </div>
        </div>

        <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300 sm:inline-flex">
          <ShieldCheck className="h-3.5 w-3.5" />
          Grounded RAG · Gemini 2.5 Flash
        </div>
      </header>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {messages.length === 0 ? (
            <div className="rounded-2xl border border-slate-800/90 bg-slate-900/40 p-6 text-center sm:p-8">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-100">
                Ask anything about your documents
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Upload PDF, DOCX, TXT, MD, CSV, or JSON files on the left. Answers stream in real
                time with citations and refuse ungrounded guesses.
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => submitMessage(prompt)}
                    className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-left text-xs text-slate-300 transition hover:border-indigo-500/50 hover:bg-slate-800/90"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <MessageBubble
                key={msg._id || `${msg.role}-${idx}`}
                message={msg}
                isStreaming={isStreaming && idx === messages.length - 1 && msg.role === 'assistant'}
              />
            ))
          )}

          {errorBanner && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
              {errorBanner}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-slate-800 bg-slate-950/95 px-4 py-3.5 sm:px-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMessage(input);
          }}
          className="mx-auto flex max-w-3xl items-end gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/90 p-2 focus-within:border-indigo-500/70"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              documentsCount > 0
                ? 'Ask a question about your uploaded documents...'
                : 'Upload a document on the left, or test anti-hallucination...'
            }
            className="max-h-36 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={onStopStreaming}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-rose-500"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          )}
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-slate-500">
          Press Enter to send · Shift + Enter for new line
        </p>
      </div>
    </main>
  );
}
