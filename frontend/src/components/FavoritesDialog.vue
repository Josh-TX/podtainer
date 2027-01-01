<script setup>
import { ref } from 'vue'
import { filesApi } from '../api'

const emit = defineEmits(['saved'])

const dialog = ref(null)
const rows = ref([]) // { id, path, alias, missing, saved: { path, alias } }
const newPath = ref('')
const newAlias = ref('')
const adding = ref(false)
let startDir = ''
const error = ref('')
const loaded = ref(false)
const suggestions = ref([])
let nextId = 0
let sugSeq = 0
let saveQueue = Promise.resolve()

const toRow = (f) => ({ id: ++nextId, path: f.path, alias: f.alias, missing: f.missing, saved: { path: f.path, alias: f.alias } })

async function open(currentDir) {
  error.value = ''
  loaded.value = false
  rows.value = []
  startDir = currentDir
  adding.value = false
  suggestions.value = []
  dialog.value.showModal()
  try {
    await saveQueue
    rows.value = (await filesApi.favorites()).map(toRow)
    loaded.value = true
  } catch (e) {
    error.value = e.message
  }
}

defineExpose({ open, isOpen: () => !!dialog.value?.open })

// Saves run one at a time, each sending the list as it was when requested.
function save() {
  error.value = ''
  const sent = rows.value.map((r) => ({ id: r.id, ...r.saved }))
  saveQueue = saveQueue.then(async () => {
    try {
      const list = await filesApi.setFavorites(sent.map(({ path, alias }) => ({ path, alias })))
      sent.forEach((s, i) => {
        const row = rows.value.find((r) => r.id === s.id)
        if (row && row.saved.path === s.path) row.missing = list[i].missing
      })
      emit('saved', list)
    } catch (e) {
      error.value = e.message
    }
  })
}

// Returns the cleaned path, or '' (with an error shown) if it can't be used.
function checkPath(value, id) {
  let p = value.trim().replace(/\/{2,}/g, '/')
  if (p.length > 1) p = p.replace(/\/$/, '')
  if (!p.startsWith('/')) error.value = 'Path must be absolute'
  else if (rows.value.some((r) => r.id !== id && r.saved.path === p)) error.value = `Already a favorite: ${p}`
  else return p
  return ''
}

function commit(row) {
  const alias = row.alias.trim()
  if (row.path === row.saved.path && alias === row.saved.alias) return
  const path = checkPath(row.path, row.id)
  if (!path) {
    row.path = row.saved.path
    return
  }
  if (path !== row.saved.path) row.missing = false
  row.path = path
  row.alias = alias
  row.saved = { path, alias }
  save()
}

function startAdd() {
  error.value = ''
  newPath.value = startDir
  newAlias.value = ''
  suggestions.value = []
  adding.value = true
}

function cancelAdd() {
  error.value = ''
  adding.value = false
}

function add() {
  const path = checkPath(newPath.value)
  if (!path) return
  rows.value.push(toRow({ path, alias: newAlias.value.trim(), missing: false }))
  adding.value = false
  save()
}

function move(i, delta) {
  const [row] = rows.value.splice(i, 1)
  rows.value.splice(i + delta, 0, row)
  save()
}

function remove(i) {
  rows.value.splice(i, 1)
  save()
}

async function suggest(value) {
  const seq = ++sugSeq
  const parent = value.slice(0, value.lastIndexOf('/') + 1)
  if (!parent.startsWith('/')) return (suggestions.value = [])
  try {
    const data = await filesApi.list(parent)
    if (seq !== sugSeq) return
    suggestions.value = (data.entries || []).filter((x) => x.isDir).map((x) => parent + x.name)
  } catch {
    if (seq === sugSeq) suggestions.value = []
  }
}

// close on backdrop click, but not when a text selection drag ends there
let downOnBackdrop = false
function onDown(e) {
  downOnBackdrop = e.target === dialog.value
}
function onClick(e) {
  if (downOnBackdrop && e.target === dialog.value) dialog.value.close()
}
</script>

<template>
  <dialog ref="dialog" @mousedown="onDown" @click="onClick">
    <article class="fav-article">
      <div class="page-header">
        <h4>Manage favorites</h4>
        <button class="secondary" @click="dialog.close()">Close</button>
      </div>
      <div v-if="error" class="error-banner">{{ error }}</div>
      <p v-if="loaded && !rows.length" class="muted">No favorites yet.</p>

      <div v-for="(row, i) in rows" :key="row.id" class="fav-row">
        <div class="fields">
          <label>
            Alias (optional)
            <input v-model="row.alias" type="text" autocomplete="off" @change="commit(row)" @keydown.enter="commit(row)" />
          </label>
          <label class="path-field">
            Path
            <span v-if="row.missing" class="warn" role="img" title="Directory doesn't exist" aria-label="Directory doesn't exist">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 21h20z"/><path d="M12 10v4M12 17.5v.01"/></svg>
            </span>
            <input v-model="row.path" type="text" placeholder="/path" list="fav-dirs" spellcheck="false" autocomplete="off" @focus="suggest(row.path)" @input="suggest(row.path)" @change="commit(row)" @keydown.enter="commit(row)" />
          </label>
        </div>
        <div class="buttons">
          <div class="movers">
            <button :disabled="i === 0" title="Move up" aria-label="Move up" @click="move(i, -1)">▲</button>
            <button :disabled="i === rows.length - 1" title="Move down" aria-label="Move down" @click="move(i, 1)">▼</button>
          </div>
          <button class="outline secondary" title="Delete" aria-label="Delete" @click="remove(i)">✕</button>
        </div>
      </div>

      <hr v-if="loaded && !adding" />
      <button v-if="loaded && !adding" type="button" class="add-trigger" @click="startAdd">Add favorite</button>
      <form v-if="loaded && adding" class="fav-row add-row" @submit.prevent="add">
        <div class="fields">
          <label>
            Alias (optional)
            <input v-model="newAlias" type="text" autocomplete="off" />
          </label>
          <label class="path-field">
            Path
            <input v-model="newPath" type="text" placeholder="/path" list="fav-dirs" spellcheck="false" autocomplete="off" @focus="suggest(newPath)" @input="suggest(newPath)" />
          </label>
        </div>
        <div class="buttons">
          <button type="submit" :disabled="!newPath.trim()">Add</button>
          <button type="button" class="secondary" @click="cancelAdd">Cancel</button>
        </div>
      </form>

      <datalist id="fav-dirs">
        <option v-for="s in suggestions" :key="s" :value="s" />
      </datalist>
    </article>
  </dialog>
</template>

<style scoped>
.fav-article {
  width: min(95vw, 50rem);
  max-width: min(95vw, 50rem);
}
.fav-row {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  margin-bottom: 0.75rem;
}
.add-row {
  margin: 0;
  padding-top: 0.75rem;
  border-top: 1px solid var(--pico-muted-border-color);
}
.add-trigger {
  width: auto;
  margin: 0;
}
.fields {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
  flex: 1;
  min-width: 0;
}
.fields label {
  flex: 1 1 12rem;
  min-width: 0;
  margin: 0;
  font-size: 0.8rem;
}
.fields label.path-field {
  flex-grow: 2;
}
.fields input {
  width: 100%;
  height: 2.25rem;
  margin: 0;
  font-size: 0.9rem;
}
.path-field input {
  font-family: monospace;
}
.warn {
  color: #d97706;
}
.buttons {
  display: flex;
  gap: 0.25rem;
  /* line up with the inputs, below their labels */
  margin-top: 1.2rem;
}
.buttons button {
  width: auto;
  min-width: 2.25rem;
  height: 2.25rem;
  margin: 0;
  padding: 0 0.5rem;
}
.movers {
  display: flex;
  flex-direction: column;
}
.movers button {
  height: 1.125rem;
  min-width: 1.5rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--pico-muted-color);
  font-size: 0.6rem;
  line-height: 1;
}
.movers button:hover:not(:disabled) {
  background: rgba(128, 128, 128, 0.25);
}
</style>
