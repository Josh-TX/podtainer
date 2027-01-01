// App-wide upload queue, so uploads (and their toast) survive page navigation.
import { reactive, shallowReactive } from 'vue'
import { filesApi } from './api'

const REFRESH_MS = 3000

export const uploads = reactive({
  current: null, // { path, name, size, loaded, eta }
  queue: shallowReactive([]), // { path, file, overwrite }
  done: 0, // successes since the queue was last idle
  errors: [],
  lastDone: { path: '' }, // replaced on each success
})

let controller = null

const baseName = (path) => path.split('/').pop()

function warnBeforeUnload(e) {
  e.preventDefault()
  e.returnValue = ''
}

export function isUploadPending(path) {
  return uploads.current?.path === path || uploads.queue.some((u) => u.path === path)
}

export function enqueueUpload(path, file, overwrite) {
  if (!uploads.current) uploads.done = 0
  uploads.queue.push({ path, file, overwrite })
  if (!uploads.current) run()
}

export function cancelUpload() {
  controller?.abort()
}

export function cancelAllUploads() {
  uploads.queue.splice(0)
  cancelUpload()
}

async function run() {
  window.addEventListener('beforeunload', warnBeforeUnload)
  while (uploads.queue.length) {
    const { path, file, overwrite } = uploads.queue.shift()
    uploads.current = { path, name: baseName(path), size: file.size, loaded: 0, eta: null }
    controller = new AbortController()
    const start = Date.now()
    let shown = start
    const onProgress = (loaded) => {
      const now = Date.now()
      // Throttled, except for the final event so "Finishing" shows promptly.
      if (loaded < file.size && now - shown < REFRESH_MS) return
      shown = now
      uploads.current.loaded = loaded
      // From the average speed so far: less jumpy than a recent-rate estimate.
      uploads.current.eta = loaded ? ((file.size - loaded) * (now - start)) / loaded / 1000 : null
    }
    try {
      await filesApi.upload(path, file, overwrite, { onProgress, signal: controller.signal })
      uploads.done++
      uploads.lastDone = { path }
    } catch (e) {
      if (e.name !== 'AbortError') uploads.errors.push(`${baseName(path)}: ${e.message}`)
    }
  }
  uploads.current = null
  controller = null
  window.removeEventListener('beforeunload', warnBeforeUnload)
}
