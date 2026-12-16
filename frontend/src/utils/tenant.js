const TENANT_STORAGE_KEY = 'mern_rag_tenant_id';

function generateWorkspaceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ws-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `ws-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateTenantId() {
  try {
    const existing = localStorage.getItem(TENANT_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9._-]{2,100}$/.test(existing)) {
      return existing;
    }
    const created = generateWorkspaceId();
    localStorage.setItem(TENANT_STORAGE_KEY, created);
    return created;
  } catch {
    return 'ws-default';
  }
}

export function saveTenantId(nextId) {
  const cleaned = String(nextId || '').trim();
  if (!/^[a-zA-Z0-9._-]{2,100}$/.test(cleaned)) {
    throw new Error('Workspace ID must be 2-100 letters, numbers, ".", "_", or "-".');
  }
  localStorage.setItem(TENANT_STORAGE_KEY, cleaned);
  return cleaned;
}

export function resetTenantId() {
  const created = generateWorkspaceId();
  localStorage.setItem(TENANT_STORAGE_KEY, created);
  return created;
}
