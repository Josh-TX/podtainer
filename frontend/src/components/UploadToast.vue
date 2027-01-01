<script setup>
import { computed, ref, watch } from 'vue'
import { uploads, cancelUpload, cancelAllUploads } from '../uploads'
import { humanSize } from '../utils/format'

const DISMISS_MS = 4000

const menuOpen = ref(false)
const showDone = ref(false)
let timer = null

watch(
  () => !!uploads.current,
  (active) => {
    clearTimeout(timer)
    showDone.value = !active && uploads.done > 0
    if (showDone.value && !uploads.errors.length) {
      timer = setTimeout(() => (showDone.value = false), DISMISS_MS)
    }
  },
)
watch(
  () => uploads.queue.length,
  (n) => {
    if (!n) menuOpen.value = false
  },
)

const percent = computed(() => {
  const c = uploads.current
  return c?.size ? Math.floor((c.loaded / c.size) * 100) : 0
})
const finishing = computed(() => uploads.current?.size && uploads.current.loaded >= uploads.current.size)

function duration(sec) {
  const s = Math.ceil(sec)
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

function dismiss() {
  uploads.errors = []
  showDone.value = false
}
</script>

<template>
  <div v-if="uploads.current || uploads.errors.length || showDone" class="upload-toast" role="status">
    <template v-if="uploads.current">
      <div class="name" :title="uploads.current.path">Uploading {{ uploads.current.name }}</div>
      <progress :value="percent" max="100"></progress>
      <div class="muted">
        <template v-if="finishing">{{ humanSize(uploads.current.size) }} · Finishing…</template>
        <template v-else>
          {{ humanSize(uploads.current.loaded) }} / {{ humanSize(uploads.current.size) }} · {{ percent }}% ·
          {{ uploads.current.eta === null ? 'estimating…' : `${duration(uploads.current.eta)} left` }}
        </template>
      </div>
    </template>
    <div v-else-if="showDone">{{ uploads.done }} uploaded</div>

    <ul v-if="uploads.errors.length" class="errors">
      <li v-for="(err, i) in uploads.errors" :key="i">{{ err }}</li>
    </ul>

    <div class="footer">
      <span class="muted">{{ uploads.queue.length ? `${uploads.queue.length} more queued` : '' }}</span>
      <div class="actions">
        <button v-if="!uploads.current && uploads.errors.length" class="secondary" @click="dismiss">Dismiss</button>
        <template v-if="uploads.current">
          <button class="secondary" :class="{ split: uploads.queue.length }" @click="cancelUpload">Cancel</button>
          <template v-if="uploads.queue.length">
            <button class="secondary chevron" aria-label="More cancel options" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">▾</button>
            <button v-if="menuOpen" class="secondary cancel-all" @click="cancelAllUploads">Cancel all</button>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.upload-toast {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  z-index: 100;
  width: min(22rem, calc(100vw - 2rem));
  padding: 0.75rem;
  background: var(--pico-card-background-color);
  border: var(--pico-border-width) solid var(--pico-table-border-color);
  border-radius: var(--pico-border-radius);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.25);
}
.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
progress {
  margin: 0.5rem 0 0.25rem;
}
.errors {
  max-height: 8rem;
  overflow: auto;
  margin: 0.5rem 0 0;
  padding: 0;
  color: var(--pico-del-color);
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}
.errors li {
  list-style: none;
}
.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.5rem;
}
.actions {
  position: relative;
  display: flex;
}
.actions button {
  width: auto;
  margin: 0;
  padding: 0.2rem 0.6rem;
  font-size: 0.85rem;
}
.actions .split {
  border-radius: var(--pico-border-radius) 0 0 var(--pico-border-radius);
}
.actions .chevron {
  padding: 0.2rem 0.4rem;
  border-radius: 0 var(--pico-border-radius) var(--pico-border-radius) 0;
  margin-left: 1px;
}
.actions .cancel-all {
  position: absolute;
  right: 0;
  bottom: calc(100% + 2px);
  white-space: nowrap;
}
</style>
