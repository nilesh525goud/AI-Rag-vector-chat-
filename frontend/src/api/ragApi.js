import { createSseParser } from '../utils/sseParser.js';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

function apiUrl(path) {
  return `${API_BASE}${path}`;
}

async function buildHttpError(response, fallbackPrefix) {
  const data = await response.json().catch(() => ({}));
  if (data.error) {
    return new Error(data.error);
  }
  if (response.status === 502) {
    return new Error(
      `${fallbackPrefix} (502): Backend unreachable on port 5000 or upstream gateway error. Check the backend terminal.`
    );
  }
  return new Error(`${fallbackPrefix} (${response.status})`);
}

async function parseJsonResponse(response) {
  if (!response.ok) {
    throw await buildHttpError(response, 'Request failed');
  }
  return response.json().catch(() => ({}));
}

export async function fetchHealth() {
  const res = await fetch(apiUrl('/api/health'));
  return parseJsonResponse(res);
}

export async function listDocuments(tenantId) {
  const res = await fetch(apiUrl(`/api/documents?tenantId=${encodeURIComponent(tenantId)}`));
  return parseJsonResponse(res);
}

export async function deleteDocument(documentId, tenantId) {
  const res = await fetch(
    apiUrl(`/api/documents/${encodeURIComponent(documentId)}?tenantId=${encodeURIComponent(tenantId)}`),
    { method: 'DELETE' }
  );
  return parseJsonResponse(res);
}

export function uploadDocument({ file, tenantId, onProgress, onProcessing }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', apiUrl('/api/ingest'));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
        if (pct >= 100 && typeof onProcessing === 'function') {
          onProcessing();
        }
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during file upload.'));

    const formData = new FormData();
    formData.append('tenantId', tenantId);
    formData.append('file', file);
    xhr.send(formData);
  });
}

export async function listSessions(tenantId) {
  const res = await fetch(apiUrl(`/api/sessions?tenantId=${encodeURIComponent(tenantId)}`));
  return parseJsonResponse(res);
}

export async function createSession(tenantId, title = 'New Chat') {
  const res = await fetch(apiUrl('/api/sessions'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenantId, title }),
  });
  return parseJsonResponse(res);
}

export async function getSession(sessionId, tenantId) {
  const res = await fetch(
    apiUrl(`/api/sessions/${encodeURIComponent(sessionId)}?tenantId=${encodeURIComponent(tenantId)}`)
  );
  return parseJsonResponse(res);
}

export async function deleteSession(sessionId, tenantId) {
  const res = await fetch(
    apiUrl(`/api/sessions/${encodeURIComponent(sessionId)}?tenantId=${encodeURIComponent(tenantId)}`),
    { method: 'DELETE' }
  );
  return parseJsonResponse(res);
}

export async function streamChat({ sessionId, message, tenantId, signal, onEvent }) {
  const response = await fetch(apiUrl('/api/chat'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, message, tenantId }),
    signal,
  });

  if (!response.ok) {
    throw await buildHttpError(response, 'Chat request failed');
  }

  if (!response.body) {
    throw new Error('ReadableStream is not supported in this browser.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const parser = createSseParser((event) => {
    if (event.type === 'delta') {
      console.log('[SSE:frontend] delta:', JSON.stringify(event.text));
    } else {
      console.log(`[SSE:frontend] ${event.type}:`, event);
    }
    if (typeof onEvent === 'function') {
      onEvent(event);
    }
  });

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }
    parser.feed(decoder.decode(value, { stream: true }));
  }

  const remaining = decoder.decode();
  if (remaining) {
    parser.feed(remaining);
  }
  parser.flush();
}
