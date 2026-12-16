import { useState } from 'react';
import {
  FileText,
  Trash2,
  Plus,
  MessageSquare,
  Database,
  Copy,
  Check,
  RefreshCw,
  X,
} from 'lucide-react';
import FileUpload from './FileUpload.jsx';

export default function Sidebar({
  isOpen,
  onClose,
  tenantId,
  onChangeTenantId,
  onResetTenantId,
  documents,
  onUploadSuccess,
  onDeleteDocument,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  healthInfo,
}) {
  const [editingTenant, setEditingTenant] = useState(false);
  const [tenantInput, setTenantInput] = useState(tenantId);
  const [tenantError, setTenantError] = useState('');
  const [copiedTenant, setCopiedTenant] = useState(false);

  const handleCopyTenant = async () => {
    try {
      await navigator.clipboard.writeText(tenantId);
      setCopiedTenant(true);
      setTimeout(() => setCopiedTenant(false), 1500);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts
    }
  };

  const handleSaveTenant = (e) => {
    e.preventDefault();
    try {
      onChangeTenantId(tenantInput);
      setTenantError('');
      setEditingTenant(false);
    } catch (err) {
      setTenantError(err.message);
    }
  };

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-30 flex w-80 flex-col border-r border-slate-800 bg-slate-950 transition-transform duration-200 lg:static lg:translate-x-0 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white shadow-sm shadow-indigo-500/30">
            R
          </div>
          <div>
            <h1 className="text-sm font-semibold text-slate-100">MERN RAG Chatbot</h1>
            <p className="text-[11px] text-slate-400">
              {healthInfo?.dbState === 'connected'
                ? `MongoDB: ${healthInfo.database}`
                : 'Connecting MongoDB...'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Workspace / Tenant Switcher */}
      <div className="border-b border-slate-800/80 px-4 py-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            <Database className="h-3.5 w-3.5 text-indigo-400" />
            Workspace ID
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyTenant}
              title="Copy workspace ID"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              {copiedTenant ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={onResetTenantId}
              title="Create new isolated workspace"
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
          </div>
        </div>

        {editingTenant ? (
          <form onSubmit={handleSaveTenant} className="space-y-1.5">
            <div className="flex gap-1.5">
              <input
                type="text"
                value={tenantInput}
                onChange={(e) => setTenantInput(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                placeholder="ws-my-project"
              />
              <button
                type="submit"
                className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500"
              >
                Use
              </button>
            </div>
            {tenantError && <p className="text-[11px] text-rose-400">{tenantError}</p>}
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setTenantInput(tenantId);
              setTenantError('');
              setEditingTenant(true);
            }}
            className="w-full truncate rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-left font-mono text-xs text-slate-300 hover:border-slate-700"
            title="Click to switch workspace ID"
          >
            {tenantId}
          </button>
        )}
      </div>

      {/* Scrollable Body: Knowledge Base + Chat Sessions */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Knowledge Base Upload & Docs */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Knowledge Base ({documents.length})
            </h2>
          </div>

          <FileUpload tenantId={tenantId} onUploadSuccess={onUploadSuccess} />

          {documents.length === 0 ? (
            <p className="rounded-lg bg-slate-900/40 px-3 py-2.5 text-xs text-slate-500">
              No documents indexed yet. Upload a PDF, DOCX, TXT, MD, CSV, or JSON file to start.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {documents.map((doc) => (
                <li
                  key={doc.documentId}
                  className="group flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-200" title={doc.sourceFile}>
                        {doc.sourceFile}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {doc.chunkCount} chunks · {doc.fileType?.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc.documentId)}
                    title="Delete document chunks"
                    className="rounded p-1 text-slate-500 opacity-70 transition hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Chat Sessions */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Chat Sessions ({sessions.length})
            </h2>
            <button
              type="button"
              onClick={onNewChat}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-600/90 px-2 py-1 text-[11px] font-medium text-white transition hover:bg-indigo-500"
            >
              <Plus className="h-3 w-3" />
              New Chat
            </button>
          </div>

          {sessions.length === 0 ? (
            <p className="rounded-lg bg-slate-900/40 px-3 py-2.5 text-xs text-slate-500">
              Ask a question to start and save a new conversation in MongoDB.
            </p>
          ) : (
            <ul className="space-y-1">
              {sessions.map((session) => {
                const isActive = session._id === activeSessionId;
                return (
                  <li
                    key={session._id}
                    className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition ${
                      isActive
                        ? 'border border-indigo-500/40 bg-indigo-500/15 text-indigo-100'
                        : 'border border-transparent text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSession(session._id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate text-xs font-medium">{session.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session._id)}
                      title="Delete chat session"
                      className="rounded p-1 text-slate-500 opacity-60 transition hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
}
