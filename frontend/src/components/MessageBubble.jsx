import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, User, FileText, Copy, Check, ChevronDown, ChevronUp } from 'lucide-react';

function CodeBlock({ className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const codeText = String(children || '').replace(/\n$/, '');
  const isInline = !match && !codeText.includes('\n');

  if (isInline) {
    return (
      <code
        className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[0.85em] text-indigo-300"
        {...props}
      >
        {children}
      </code>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-400">
        <span className="font-mono uppercase">{match?.[1] || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-300 hover:bg-slate-800"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-slate-200">
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    </div>
  );
}

export default function MessageBubble({ message, isStreaming }) {
  const [openCitationIdx, setOpenCitationIdx] = useState(null);
  const isUser = message.role === 'user';
  const citations = Array.isArray(message.citations) ? message.citations : [];

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
          <Bot className="h-4 w-4" />
        </div>
      )}

      <div
        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm sm:max-w-[78%] ${
          isUser
            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-950/50'
            : 'border border-slate-800 bg-slate-900/85 text-slate-100'
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        ) : (
          <div className="prose prose-invert prose-sm max-w-none prose-p:leading-relaxed prose-pre:m-0 prose-pre:bg-transparent prose-pre:p-0">
            {message.content ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code: CodeBlock,
                }}
              >
                {message.content}
              </ReactMarkdown>
            ) : (
              <span className="text-xs text-slate-400">Searching knowledge base...</span>
            )}
            {isStreaming && (
              <span className="ml-1 inline-block h-4 w-1.5 animate-pulse bg-indigo-400 align-middle" />
            )}
          </div>
        )}

        {/* Source Citations */}
        {!isUser && citations.length > 0 && (
          <div className="mt-3 border-t border-slate-800/80 pt-2.5">
            <p className="mb-1.5 text-[11px] font-medium text-slate-400">Sources cited:</p>
            <div className="flex flex-wrap gap-1.5">
              {citations.map((src, idx) => {
                const isExpanded = openCitationIdx === idx;
                const pagesText =
                  Array.isArray(src.pages) && src.pages.length > 0
                    ? ` · p. ${src.pages.join(', ')}`
                    : '';
                const scoreText =
                  typeof src.score === 'number' ? ` · ${Math.round(src.score * 100)}%` : '';

                return (
                  <button
                    key={`${src.sourceFile}-${idx}`}
                    type="button"
                    onClick={() => setOpenCitationIdx(isExpanded ? null : idx)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] text-indigo-200 transition hover:bg-indigo-500/20"
                  >
                    <FileText className="h-3 w-3 shrink-0 text-indigo-400" />
                    <span className="max-w-[180px] truncate font-medium">{src.sourceFile}</span>
                    <span className="text-indigo-300/80">
                      {pagesText}
                      {scoreText}
                    </span>
                    {src.excerpt &&
                      (isExpanded ? (
                        <ChevronUp className="h-3 w-3 text-indigo-300" />
                      ) : (
                        <ChevronDown className="h-3 w-3 text-indigo-300" />
                      ))}
                  </button>
                );
              })}
            </div>

            {openCitationIdx !== null && citations[openCitationIdx]?.excerpt && (
              <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/80 p-2.5 text-xs leading-relaxed text-slate-300">
                <span className="font-semibold text-indigo-300">
                  {citations[openCitationIdx].sourceFile}:
                </span>{' '}
                “{citations[openCitationIdx].excerpt}”
              </div>
            )}
          </div>
        )}
      </div>

      {isUser && (
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-200">
          <User className="h-4 w-4" />
        </div>
      )}
    </div>
  );
}
