import { authState } from './authState.js'

async function request(path, opts = {}) {
  const res = await fetch('/api' + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  })
  if (res.status === 401 && path !== '/auth/status' && path !== '/auth/login') {
    authState.authenticated = false
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.error || res.statusText)
  }
  return body
}

const enc = encodeURIComponent

export const authApi = {
  status: () => request('/auth/status'),
  setup: (password) => request('/auth/setup', { method: 'POST', body: JSON.stringify({ password }) }),
  login: (password) => request('/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
}

export const stacksApi = {
  list: () => request('/stacks'),
  get: (name) => request(`/stacks/${enc(name)}`),
  deploy: (name, content, { force = false, pull = false, isCreate = false } = {}) =>
    request(`/stacks/${enc(name)}`, { method: 'PUT', body: JSON.stringify({ content, force, pull, isCreate }) }),
  delete: (name, { stack, quadlet, images, volumes }) => {
    const params = new URLSearchParams({ stack, quadlet, images, volumes })
    return request(`/stacks/${enc(name)}?${params}`, { method: 'DELETE' })
  },
  serviceLogs: (name, service, lines = 200) =>
    request(`/stacks/${enc(name)}/services/${enc(service)}/logs?lines=${lines}`),
}

export const quadletsApi = {
  list: () => request('/quadlets'),
  create: (filename, content) => request('/quadlets', { method: 'POST', body: JSON.stringify({ filename, content }) }),
  get: (filename) => request(`/quadlets/${enc(filename)}`),
  write: (filename, content) =>
    request(`/quadlets/${enc(filename)}`, { method: 'PUT', body: JSON.stringify({ content }) }),
  delete: (filename) => request(`/quadlets/${enc(filename)}`, { method: 'DELETE' }),
  start: (filename) => request(`/quadlets/${enc(filename)}/start`, { method: 'POST' }),
  stop: (filename) => request(`/quadlets/${enc(filename)}/stop`, { method: 'POST' }),
  restart: (filename) => request(`/quadlets/${enc(filename)}/restart`, { method: 'POST' }),
  logs: (filename, lines = 200) => request(`/quadlets/${enc(filename)}/logs?lines=${lines}`),
  generatorLogs: (lines = 200) => request(`/quadlets/generator-logs?lines=${lines}`),
}

export const systemdApi = {
  list: ({ all = false, quadlet = false, favorite = false } = {}) =>
    request(`/systemd?all=${all}&quadlet=${quadlet}&favorite=${favorite}`),
  get: (name) => request(`/systemd/${enc(name)}`),
  getEnv: () => request('/systemd/env'),
  setEnv: (content) => request('/systemd/env', { method: 'PUT', body: JSON.stringify({ content }) }),
  create: (filename, content) => request('/systemd', { method: 'POST', body: JSON.stringify({ filename, content }) }),
  fsSuggestions: (path, dirsOnly) => request(`/systemd/fs-suggestions?path=${enc(path)}&dirsOnly=${dirsOnly}`),
  logs: (name, lines = 200) => request(`/systemd/${enc(name)}/logs?lines=${lines}`),
  content: (name) => request(`/systemd/${enc(name)}/content`),
  writeContent: (name, content) =>
    request(`/systemd/${enc(name)}/content`, { method: 'PUT', body: JSON.stringify({ content }) }),
  setFavorite: (name, favorite) =>
    request(`/systemd/${enc(name)}/favorite`, { method: 'PUT', body: JSON.stringify({ favorite }) }),
  start: (name) => request(`/systemd/${enc(name)}/start`, { method: 'POST' }),
  stop: (name) => request(`/systemd/${enc(name)}/stop`, { method: 'POST' }),
  restart: (name) => request(`/systemd/${enc(name)}/restart`, { method: 'POST' }),
  enable: (name) => request(`/systemd/${enc(name)}/enable`, { method: 'POST' }),
  disable: (name) => request(`/systemd/${enc(name)}/disable`, { method: 'POST' }),
  delete: (name) => request(`/systemd/${enc(name)}`, { method: 'DELETE' }),
}

function encPath(path) {
  return (path || '').split('/').filter(Boolean).map(enc).join('/')
}

function fsUrl(name, path) {
  return `/volumes/${enc(name)}/fs/${encPath(path)}`
}

// fs() hits the unified GET endpoint, which returns either
// {isDir: true, entries} or {isDir: false, size, content}.
function fs(name, path) {
  return request(fsUrl(name, path))
}

export const volumesApi = {
  list: () => request('/volumes'),
  get: (name) => request(`/volumes/${enc(name)}`),
  listDir: async (name, path) => (await fs(name, path)).entries,
  readFile: (name, path) => fs(name, path),
  writeFile: (name, path, content) =>
    request(fsUrl(name, path), { method: 'PUT', body: JSON.stringify({ content }) }),
  createFile: (name, path) => request(fsUrl(name, path), { method: 'POST', body: JSON.stringify({ type: 'file' }) }),
  mkdir: (name, path) => request(fsUrl(name, path), { method: 'POST', body: JSON.stringify({ type: 'dir' }) }),
  deleteEntry: (name, path) => request(fsUrl(name, path), { method: 'DELETE' }),
  move: (name, path, dest, isCopy) =>
    request(fsUrl(name, path), { method: 'PATCH', body: JSON.stringify({ dest, isCopy }) }),
  downloadUrl: (name, path) => `/api${fsUrl(name, path)}?download=1`,
  async upload(name, path, file) {
    const res = await fetch(`/api${fsUrl(name, path)}?upload=1`, { method: 'POST', body: file })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || res.statusText)
    return body
  },
}

export const filesApi = {
  favorites: async () => (await request('/files/favorites')).favorites,
  setFavorites: async (favorites) =>
    (await request('/files/favorites', { method: 'PUT', body: JSON.stringify({ favorites }) })).favorites,
  list: async (path) => request(`/files?path=${enc(path || '')}`),
  read: (path) => request(`/files?path=${enc(path)}`),
  search: (path, q, regex) => request(`/files/search?path=${enc(path)}&q=${enc(q)}${regex ? '&regex=1' : ''}`),
  dirSize: async (path) => (await request(`/files/size?path=${enc(path)}`)).size,
  writeFile: (path, content) =>
    request(`/files?path=${enc(path)}`, { method: 'PUT', body: JSON.stringify({ content }) }),
  createFile: (path) => request(`/files?path=${enc(path)}`, { method: 'POST', body: JSON.stringify({ type: 'file' }) }),
  mkdir: (path) => request(`/files?path=${enc(path)}`, { method: 'POST', body: JSON.stringify({ type: 'dir' }) }),
  deleteEntry: (path) => request(`/files?path=${enc(path)}`, { method: 'DELETE' }),
  move: (path, dest, isCopy) =>
    request(`/files?path=${enc(path)}`, { method: 'PATCH', body: JSON.stringify({ dest, isCopy }) }),
  conflicts: async (dests) =>
    (await request('/files/conflicts', { method: 'POST', body: JSON.stringify({ dests }) })).existing,
  paste: async (items, isCopy) =>
    (await request('/files/paste', { method: 'POST', body: JSON.stringify({ items, isCopy }) })).errors,
  deleteMany: async (paths) =>
    (await request('/files/delete', { method: 'POST', body: JSON.stringify({ paths }) })).errors,
  chmod: (path, perm, recursive) =>
    request(`/files/chmod?path=${enc(path)}`, { method: 'POST', body: JSON.stringify({ perm, recursive }) }),
  downloadUrl: (path) => `/api/files?path=${enc(path)}&download=1`,
  tarUrl: (paths) => `/api/files/tar?${paths.map((p) => `path=${enc(p)}`).join('&')}`,
  inlineUrl: (path) => `/api/files?path=${enc(path)}&download=1&inline=1`,
  // XHR rather than fetch, which can't report upload progress.
  upload(path, file, overwrite, { onProgress, signal } = {}) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `/api/files?path=${enc(path)}&upload=1${overwrite ? '&overwrite=1' : ''}`)
      xhr.upload.onprogress = (e) => onProgress?.(e.loaded)
      xhr.onload = () => {
        if (xhr.status === 401) authState.authenticated = false
        let body = {}
        try {
          body = JSON.parse(xhr.responseText)
        } catch {
          // not JSON, e.g. a proxy error page
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body)
        else reject(new Error(body.error || xhr.statusText || `HTTP ${xhr.status}`))
      }
      xhr.onerror = () => reject(new Error('network error'))
      xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
      signal?.addEventListener('abort', () => xhr.abort())
      xhr.send(file)
    })
  },
}

export const imagesApi = {
  list: () => request('/images'),
  delete: (id) => request(`/images/${enc(id)}`, { method: 'DELETE' }),
  prune: (all) => request(`/images/prune?all=${all ? '1' : '0'}`, { method: 'POST' }),
}

export const shellApi = {
  list: () => request('/shell/sessions'),
  create: () => request('/shell/sessions', { method: 'POST' }),
  close: (id) => request(`/shell/sessions/${enc(id)}`, { method: 'DELETE' }),
  wsUrl: (id) => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    return `${proto}://${location.host}/api/shell/sessions/${enc(id)}/ws`
  },
}

export const containersApi = {
  list: () => request('/containers'),
  stats: (id) => request(`/containers/${enc(id)}/stats`),
  logs: (id, lines = 200) => request(`/containers/${enc(id)}/logs?lines=${lines}`),
  start: (id) => request(`/containers/${enc(id)}/start`, { method: 'POST' }),
  stop: (id) => request(`/containers/${enc(id)}/stop`, { method: 'POST' }),
  restart: (id) => request(`/containers/${enc(id)}/restart`, { method: 'POST' }),
  remove: (id) => request(`/containers/${enc(id)}`, { method: 'DELETE' }),
}

export const containerExecApi = {
  create: (containerId) => request(`/containers/${enc(containerId)}/exec`, { method: 'POST' }),
  close: (id) => request(`/containers/exec/${enc(id)}`, { method: 'DELETE' }),
  wsUrl: (id) => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    return `${proto}://${location.host}/api/containers/exec/${enc(id)}/ws`
  },
}
