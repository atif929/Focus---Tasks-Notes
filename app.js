/* STATE */
let tasks       = JSON.parse(localStorage.getItem('focus_tasks') || '[]');
let notes       = JSON.parse(localStorage.getItem('focus_notes') || '[]');
let taskFilter  = 'all';
let activeNoteId = null;
let saveTimeout  = null;

/* UTILITIES */

/** Generate a short unique ID */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** Persist tasks to localStorage */
function saveTasks() {
  localStorage.setItem('focus_tasks', JSON.stringify(tasks));
}

/** Persist notes to localStorage */
function saveNotes() {
  localStorage.setItem('focus_notes', JSON.stringify(notes));
}

/** Show a brief toast notification */
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2000);
}

/** Format a timestamp to a readable date string */
function fmtDate(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Escape HTML special characters to prevent XSS */
function escHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/* TAB SWITCHING */

/**
 * Switch between the Tasks and Notes views.
 * @param {string} tab  - 'tasks' or 'notes'
 * @param {Event}  e    - the click event (to find the clicked button)
 */
function switchTab(tab, e) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

  document.getElementById('view-' + tab).classList.add('active');
  e.target.classList.add('active');

  if (tab === 'tasks') renderTasks();
  if (tab === 'notes') renderNoteList();
}

/* TASKS — CRUD */

/** Read input and add a new task to the list */
function addTask() {
  const inp  = document.getElementById('task-input');
  const text = inp.value.trim();
  if (!text) { inp.focus(); return; }

  const priority = document.getElementById('task-priority').value;
  tasks.unshift({
    id:      uid(),
    text,
    priority,
    done:    false,
    created: Date.now()
  });

  saveTasks();
  inp.value = '';
  inp.focus();
  renderTasks();
  toast('Task added');
}

/** Toggle the done state of a task by id */
function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) {
    task.done = !task.done;
    saveTasks();
    renderTasks();
  }
}

/** Remove a task by id */
function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  saveTasks();
  renderTasks();
  toast('Task deleted');
}

/*   TASKS — FILTER & RENDER */

/**
 * Set the active filter and re-render.
 * @param {string}      f   - 'all' | 'active' | 'done'
 * @param {HTMLElement} btn - the clicked filter button
 */
function setFilter(f, btn) {
  taskFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTasks();
}

/** Re-render the task list based on current filter */
function renderTasks() {
  let list = tasks;
  if (taskFilter === 'active') list = tasks.filter(t => !t.done);
  if (taskFilter === 'done')   list = tasks.filter(t =>  t.done);

  const container = document.getElementById('task-list');
  const empty     = document.getElementById('task-empty');
  const countEl   = document.getElementById('task-count');
  const subEl     = document.getElementById('task-sub');

  const activeCount = tasks.filter(t => !t.done).length;
  const doneCount   = tasks.filter(t =>  t.done).length;

  countEl.textContent = `${list.length} item${list.length !== 1 ? 's' : ''}`;
  subEl.textContent   = activeCount === 0
    ? 'All done — nice work!'
    : `${activeCount} task${activeCount !== 1 ? 's' : ''} remaining.`;

  // Update header progress indicator
  document.getElementById('header-meta').innerHTML =
    `<strong>${doneCount}</strong>/${tasks.length} done`;

  if (list.length === 0) {
    empty.style.display = 'block';
    container.innerHTML = '';
    return;
  }
  empty.style.display = 'none';

  container.innerHTML = list.map(t => `
    <div class="task-item ${t.done ? 'done' : ''}" id="task-${t.id}">
      <label class="cb-wrap">
        <input type="checkbox" ${t.done ? 'checked' : ''} onchange="toggleTask('${t.id}')"/>
        <span class="cb-box"></span>
      </label>
      <div class="task-body">
        <div class="task-text">${escHtml(t.text)}</div>
        <div class="task-meta">
          <span class="badge badge-${t.priority}">${t.priority}</span>
          <span class="task-date">${fmtDate(t.created)}</span>
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn del" title="Delete" onclick="deleteTask('${t.id}')">✕</button>
      </div>
    </div>
  `).join('');
}

/* NOTES — CRUD*/

/** Create a blank note, save it, and open the editor */
function newNote() {
  const note = {
    id:      uid(),
    title:   '',
    body:    '',
    updated: Date.now()
  };
  notes.unshift(note);
  saveNotes();
  renderNoteList();
  openNote(note.id);
}

/** Set activeNoteId and render the editor panel */
function openNote(id) {
  activeNoteId = id;
  renderNoteList();
  renderEditor();
}

/** Remove a note by id */
function deleteNote(id) {
  notes = notes.filter(n => n.id !== id);
  saveNotes();

  if (activeNoteId === id) {
    activeNoteId = null;
    document.getElementById('note-editor-container').innerHTML = `
      <div class="no-note-placeholder" id="no-note-ph">
        <div class="ph-icon">🗒️</div>
        <p>Select a note to view it,<br>or create a new one.</p>
      </div>`;
  }

  renderNoteList();
  toast('Note deleted');
}

/* NOTES — RENDER */
/**
 * Render the sidebar note list, optionally filtered by a search query.
 * @param {string} query - search string (default: '')
 */
function renderNoteList(query = '') {
  const q    = query.toLowerCase();
  const list = notes.filter(n =>
    !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
  );

  const container = document.getElementById('note-list');

  if (list.length === 0) {
    container.innerHTML = `
      <div style="text-align:center;padding:24px;font-size:.82rem;color:var(--text-3)">
        ${query ? 'No notes found.' : 'No notes yet.'}
      </div>`;
    return;
  }

  container.innerHTML = list.map(n => `
    <div class="note-card ${n.id === activeNoteId ? 'selected' : ''}" onclick="openNote('${n.id}')">
      <div class="note-card-title">
        ${escHtml(n.title) || '<em style="font-style:italic;color:var(--text-3)">Untitled</em>'}
      </div>
      <div class="note-card-preview">${escHtml(n.body.slice(0, 60)) || 'No content'}</div>
      <div class="note-card-date">${fmtDate(n.updated)}</div>
    </div>
  `).join('');
}

/** Proxy called by the search input's oninput handler */
function searchNotes(q) {
  renderNoteList(q);
}

/** Render the full note editor for the active note */
function renderEditor() {
  const note = notes.find(n => n.id === activeNoteId);
  if (!note) return;

  document.getElementById('note-editor-container').innerHTML = `
    <div class="note-editor-wrap">
      <div class="note-editor-top">
        <input
          class="note-title-input"
          id="note-title"
          type="text"
          placeholder="Note title…"
          value="${escHtml(note.title)}"
          oninput="liveUpdateNote()"
        />
        <span class="save-status" id="save-status">Saved ✓</span>
        <button class="icon-btn del" title="Delete note" onclick="deleteNote('${note.id}')">✕</button>
      </div>

      <div class="note-editor-toolbar">
        <button class="tool-btn" title="Bold"      onclick="wrapSel('**','**')"><b>B</b></button>
        <button class="tool-btn" title="Italic"    onclick="wrapSel('_','_')"><i>I</i></button>
        <button class="tool-btn" title="Underline" onclick="wrapSel('__','__')"><u>U</u></button>
        <div class="tool-sep"></div>
        <button class="tool-btn" title="Bullet"   onclick="insertLine('• ')">≡</button>
        <button class="tool-btn" title="Checkbox" onclick="insertLine('☐ ')">☐</button>
        <button class="tool-btn" title="Divider"  onclick="insertLine('\\n───────────\\n')">—</button>
        <div class="tool-sep"></div>
        <button class="tool-btn" title="Clear"
          onclick="if(confirm('Clear note content?')){document.getElementById('note-body').value='';liveUpdateNote();}">⌫</button>
      </div>

      <textarea
        class="note-body-input"
        id="note-body"
        placeholder="Start writing…"
        oninput="liveUpdateNote()"
      >${escHtml(note.body)}</textarea>

      <div class="note-editor-footer">
        <span class="note-word-count" id="word-count">${wordCount(note.body)} words</span>
        <button class="btn-save-note" onclick="saveNoteNow()">Save</button>
      </div>
    </div>
  `;

  document.getElementById('note-body').focus();
}

/*    NOTES — EDITOR HELPERS */

/** Count words in a string */
function wordCount(s) {
  return s.trim() === '' ? 0 : s.trim().split(/\s+/).length;
}

/**
 * Live-sync editor fields into the notes array and
 * auto-save after a 600ms debounce.
 */
function liveUpdateNote() {
  const note = notes.find(n => n.id === activeNoteId);
  if (!note) return;

  note.title   = document.getElementById('note-title').value;
  note.body    = document.getElementById('note-body').value;
  note.updated = Date.now();

  const wcEl = document.getElementById('word-count');
  if (wcEl) wcEl.textContent = wordCount(note.body) + ' words';

  clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    saveNotes();
    renderNoteList(document.getElementById('note-search').value);
    const ss = document.getElementById('save-status');
    if (ss) {
      ss.classList.add('show');
      setTimeout(() => ss.classList.remove('show'), 1800);
    }
  }, 600);
}

/** Immediately save the active note and show feedback */
function saveNoteNow() {
  const note = notes.find(n => n.id === activeNoteId);
  if (!note) return;

  note.title   = document.getElementById('note-title').value;
  note.body    = document.getElementById('note-body').value;
  note.updated = Date.now();

  saveNotes();
  renderNoteList(document.getElementById('note-search').value);

  const ss = document.getElementById('save-status');
  if (ss) {
    ss.classList.add('show');
    setTimeout(() => ss.classList.remove('show'), 1800);
  }
  toast('Note saved');
}

/**
 * Wrap the currently selected text in the textarea with
 * the given before/after strings.
 * @param {string} before
 * @param {string} after
 */
function wrapSel(before, after) {
  const ta = document.getElementById('note-body');
  if (!ta) return;

  const s   = ta.selectionStart;
  const e   = ta.selectionEnd;
  const sel = ta.value.slice(s, e);

  ta.value          = ta.value.slice(0, s) + before + sel + after + ta.value.slice(e);
  ta.selectionStart = s + before.length;
  ta.selectionEnd   = e + before.length;
  ta.focus();
  liveUpdateNote();
}

/**
 * Insert a line-prefix at the current cursor position.
 * @param {string} prefix - e.g. '• ', '☐ '
 */
function insertLine(prefix) {
  const ta = document.getElementById('note-body');
  if (!ta) return;

  const pos    = ta.selectionStart;
  const before = ta.value.slice(0, pos);
  const after  = ta.value.slice(pos);
  const ins    = (before.endsWith('\n') || before === '' ? '' : '\n') + prefix;

  ta.value          = before + ins + after;
  ta.selectionStart = ta.selectionEnd = pos + ins.length;
  ta.focus();
  liveUpdateNote();
}

/* ════════════════════════════════════════════
   INIT — run on page load
════════════════════════════════════════════ */
renderTasks();
renderNoteList();
