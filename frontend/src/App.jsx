import { useCallback, useEffect, useRef, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import ChatWindow from './components/ChatWindow.jsx';
import {
  deleteDocument,
  deleteSession,
  fetchHealth,
  getSession,
  listDocuments,
  listSessions,
  streamChat,
} from './api/ragApi.js';
import {
  getOrCreateTenantId,
  resetTenantId,
  saveTenantId,
} from './utils/tenant.js';

export default function App() {
  const [tenantId, setTenantId] = useState(() => getOrCreateTenantId());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [healthInfo, setHealthInfo] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [activeSessionTitle, setActiveSessionTitle] = useState('New Chat');
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [searchEngine, setSearchEngine] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  const abortControllerRef = useRef(null);

  const loadWorkspaceData = useCallback(async (activeTenant) => {
    try {
      const [docsRes, sessionsRes] = await Promise.all([
        listDocuments(activeTenant),
        listSessions(activeTenant),
      ]);
      setDocuments(docsRes.documents || []);
      setSessions(sessionsRes.sessions || []);
    } catch (err) {
      setErrorBanner(err.message || 'Failed to load workspace data.');
    }
  }, []);

  useEffect(() => {
    fetchHealth()
      .then((data) => setHealthInfo(data))
      .catch(() => setHealthInfo({ dbState: 'disconnected' }));
  }, []);

  useEffect(() => {
    setErrorBanner('');
    setActiveSessionId(null);
    setActiveSessionTitle('New Chat');
    setMessages([]);
    loadWorkspaceData(tenantId);
  }, [tenantId, loadWorkspaceData]);

  const handleChangeTenantId = (nextId) => {
    const saved = saveTenantId(nextId);
    setTenantId(saved);
  };

  const handleResetTenantId = () => {
    const next = resetTenantId();
    setTenantId(next);
  };

  const handleUploadSuccess = () => {
    loadWorkspaceData(tenantId);
  };

  const handleDeleteDocument = async (documentId) => {
    try {
      await deleteDocument(documentId, tenantId);
      setDocuments((prev) => prev.filter((doc) => doc.documentId !== documentId));
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleSelectSession = async (sessionId) => {
    if (isStreaming) return;
    setErrorBanner('');
    try {
      const { session } = await getSession(sessionId, tenantId);
      setActiveSessionId(session._id);
      setActiveSessionTitle(session.title);
      setMessages(session.messages || []);
      setSidebarOpen(false);
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleNewChat = () => {
    if (isStreaming) return;
    setActiveSessionId(null);
    setActiveSessionTitle('New Chat');
    setMessages([]);
    setErrorBanner('');
    setSidebarOpen(false);
  };

  const handleDeleteSession = async (sessionId) => {
    if (isStreaming && sessionId === activeSessionId) return;
    try {
      await deleteSession(sessionId, tenantId);
      setSessions((prev) => prev.filter((s) => s._id !== sessionId));
      if (sessionId === activeSessionId) {
        handleNewChat();
      }
    } catch (err) {
      setErrorBanner(err.message);
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const handleSendMessage = async (question) => {
    setErrorBanner('');
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const userMsg = { role: 'user', content: question, citations: [] };
    const assistantPlaceholder = { role: 'assistant', content: '', citations: [] };

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setIsStreaming(true);

    try {
      await streamChat({
        sessionId: activeSessionId,
        message: question,
        tenantId,
        signal: controller.signal,
        onEvent: (event) => {
          if (event.type === 'session') {
            setActiveSessionId(event.sessionId);
            if (event.title) setActiveSessionTitle(event.title);
            if (event.engine) setSearchEngine(event.engine);
          } else if (event.type === 'citations') {
            setMessages((prev) => {
              const next = [...prev];
              const lastIdx = next.length - 1;
              if (lastIdx >= 0 && next[lastIdx].role === 'assistant') {
                next[lastIdx] = { ...next[lastIdx], citations: event.sources || [] };
              }
              return next;
            });
          } else if (event.type === 'delta') {
            setMessages((prev) => {
              const next = [...prev];
              const lastIdx = next.length - 1;
              if (lastIdx >= 0 && next[lastIdx].role === 'assistant') {
                next[lastIdx] = {
                  ...next[lastIdx],
                  content: next[lastIdx].content + (event.text || ''),
                };
              }
              return next;
            });
          } else if (event.type === 'done') {
            if (event.title) setActiveSessionTitle(event.title);
            listSessions(tenantId)
              .then((res) => setSessions(res.sessions || []))
              .catch(() => {});
          } else if (event.type === 'error') {
            setErrorBanner(event.message || 'Streaming failed.');
          }
        },
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        setErrorBanner(err.message || 'Failed to send chat message.');
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-950 text-slate-100">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        tenantId={tenantId}
        onChangeTenantId={handleChangeTenantId}
        onResetTenantId={handleResetTenantId}
        documents={documents}
        onUploadSuccess={handleUploadSuccess}
        onDeleteDocument={handleDeleteDocument}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        healthInfo={healthInfo}
      />

      <ChatWindow
        sessionTitle={activeSessionTitle}
        messages={messages}
        documentsCount={documents.length}
        isStreaming={isStreaming}
        searchEngine={searchEngine}
        errorBanner={errorBanner}
        onSendMessage={handleSendMessage}
        onStopStreaming={handleStopStreaming}
        onOpenSidebar={() => setSidebarOpen(true)}
      />
    </div>
  );
}
