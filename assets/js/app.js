// Dashboard analytics are an optional module. A chart asset/network failure must never
// prevent the core application, authentication, or navigation code from executing.
let V300_CHART_COLORS = Object.freeze({
  media:'#55b8f2', notes:'#ad91fb', backup:'#f2b45d', lifecycle:'#55d6bb', finance:'#f18db7',
  photo:'#55b8f2', video:'#ad91fb', encrypted:'#55d6bb', archive:'#f2b45d', restored:'#7da8f7',
  trash:'#f18d9c', purged:'#e5a7ef', storage:'#55d6bb', income:'#55d6bb', expense:'#f18d9c', transfer:'#ad91fb'
});
let v300BuildChartData = null;
let v300ApplySourceFallback = null;
let v300AggregateEvents = null;
let v300AggregateStorage = null;
let v300BuildSeries = null;
let v300NiceAxisMax = null;
let v300SelectRepresentativeYear = null;
let v300ProjectCount = null;
let v300CountTicks = null;
let v300ChartModuleReady = false;
let v300ChartModuleError = null;
let v300ChartModulePromise = null;
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = {
  supabase: null,
  user: null,
  activeView: "notes",
  notes: [],
  noteLayout: "grid",
  notesSort: "newest",
  noteSearch: "",
  assistantNoteSearchResults: null,
  storageNotesInventory: [],
  editor: null,
  editorAttachments: [],
  editorSaving: false,
  editorTimer: null,
  photoDays: [],
  galleryDay: null,
  dayPhotos: [],
  dayHasMore: false,
  dayPage: 0,
  gallerySort: "newest",
  galleryDateFilter: "",
  selectionMode: false,
  selectionScope: "days",
  selectedDays: new Set(),
  selectedPhotos: new Set(),
  lightboxId: null,
  installPrompt: null,
  localTheme: "light",
  moreMenuOpen: false,
  uploadBusy: false,
  downloadBusy: false,
  storageAiTrashConfirmOpen: false,
  storageAiTrashProcessing: false,
  storageAiTrashConfirmError: ""
};


// Chart helpers are loaded only after the authenticated user opens Dashboard.
// This keeps analytics off the critical path for the initial URL and login screen.
function v300LoadChartModule() {
  if (v300ChartModulePromise) return v300ChartModulePromise;
  v300ChartModulePromise = import('./dashboard-chart-v300.js?v=3.0.2').then(module => {
    V300_CHART_COLORS = module.V300_CHART_COLORS;
    v300BuildChartData = module.v300BuildChartData;
    v300ApplySourceFallback = module.v300ApplySourceFallback;
    v300AggregateEvents = module.v300AggregateEvents;
    v300AggregateStorage = module.v300AggregateStorage;
    v300BuildSeries = module.v300BuildSeries;
    v300NiceAxisMax = module.v300NiceAxisMax;
    v300SelectRepresentativeYear = module.v300SelectRepresentativeYear;
    v300ProjectCount = module.v300ProjectCount;
    v300CountTicks = module.v300CountTicks;
    v300ChartModuleReady = true;
    v300ChartModuleError = null;
    state.v300ChartModuleStatus = 'ready';
    if (state.activeView === 'dashboard') {
      try { if (typeof v226RenderDashboardChart === 'function') v226RenderDashboardChart(); }
      catch (error) { console.error('Cloud-in chart renderer:', error); }
      if (state.user && navigator.onLine && typeof v226LoadChartData === 'function') {
        void v226LoadChartData().catch(error => console.warn('Dashboard chart refresh:', error));
      }
    }
    return module;
  }).catch(error => {
    v300ChartModuleReady = false;
    v300ChartModuleError = error;
    state.v300ChartModuleStatus = 'unavailable';
    state.v300ChartModuleError = String(error?.message || error || 'Modul grafik tidak dapat dimuat');
    console.error('Cloud-in analytics module unavailable; core app remains available:', error);
    try { if (typeof v226RenderDashboardChart === 'function') v226RenderDashboardChart(); } catch {}
    return null;
  });
  return v300ChartModulePromise;
}

const viewTitles = {
  dashboard: ["Dashboard", "YOUR PERSONAL SPACE", "Dashboard", "Semua yang penting dalam satu tempat."],
  notes: ["Catatan", "YOUR THOUGHTS, YOUR SPACE", "Catatan", "Semua yang ingin kamu simpan."],
  pinned: ["Disematkan", "QUICK ACCESS", "Disematkan", "Hal penting yang selalu ingin kamu temukan."],
  drafts: ["Draf", "WORK IN PROGRESS", "Draf", "Catatan yang masih kamu susun."],
  archive: ["Arsip", "SAVED FOR LATER", "Arsip", "Catatan yang sudah kamu simpan dari halaman utama."],
  trash: ["Sampah", "RECENTLY DELETED", "Sampah", "Pulihkan catatan atau hapus secara permanen."]
};

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}
function stripHTML(html = "") {
  const parsed = new DOMParser().parseFromString(String(html), "text/html");
  return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
}
function sanitizeHTML(html = "") {
  const parsed = new DOMParser().parseFromString(String(html), "text/html");
  const allowed = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "S", "UL", "OL", "LI", "BLOCKQUOTE", "H1", "H2", "H3", "A", "DIV"]);
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (!allowed.has(child.tagName)) {
          child.replaceWith(document.createTextNode(child.textContent || ""));
          return;
        }
        [...child.attributes].forEach((attr) => {
          const safe = child.tagName === "A" && attr.name === "href" && /^(https?:|mailto:)/i.test(attr.value);
          if (!safe) child.removeAttribute(attr.name);
        });
        if (child.tagName === "A") child.setAttribute("rel", "noopener noreferrer");
        walk(child);
      } else if (child.nodeType !== Node.TEXT_NODE) {
        child.remove();
      }
    });
  };
  walk(parsed.body);
  return parsed.body.innerHTML;
}
function formatDate(value, options = {}) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", ...options }).format(date);
}
function formatTime(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(value));
}
function dateKeyFromDate(value) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(value));
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}`;
}
function dateLabel(dayKey) {
  if (!dayKey) return "Tanggal tidak diketahui";
  const today = dateKeyFromDate(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = dateKeyFromDate(yesterdayDate);
  if (dayKey === today) return "Hari ini";
  if (dayKey === yesterday) return "Kemarin";
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(year, month - 1, day));
}
function dateShort(dayKey) {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(year, month - 1, day));
}
function safeFileName(value) {
  return String(value || "image").normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 90) || "image";
}
function humanSize(bytes = 0) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx ? 1 : 0)} ${units[idx]}`;
}
function toast(message, type = "success", duration = 3300) {
  const stack = $("#toastStack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = `toast ${type === "error" ? "error" : ""}`;
  el.setAttribute("role", type === "error" ? "alert" : "status");
  el.innerHTML = `<span class="toast-dot"></span><span>${escapeHTML(message)}</span>`;
  stack.append(el);
  const lifetime = Math.max(900, Math.min(10000, Number(duration) || 3300));
  window.setTimeout(() => {
    if (!el.isConnected) return;
    el.classList.add("is-leaving");
    window.setTimeout(() => el.remove(), 180);
  }, lifetime);
}
function setLoginMessage(message, type = "error") {
  const el = $("#loginMessage");
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("success", type === "success");
}
function setConnection(online) {
  const status = $(".cloud-status");
  if (!status) return;
  status.classList.toggle("is-offline", !online);
  $("#connectionLabel").textContent = online ? "Online" : "Offline";
}
function setTheme(theme) {
  state.localTheme = theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#081321" : "#eef5f8");
  localStorage.setItem("aura-theme", theme);
  const label = $("#loginThemeLabel");
  if (label) label.textContent = theme === "dark" ? "Mode gelap" : "Mode terang";
  $$(".theme-glyph").forEach((node) => { node.textContent = theme === "dark" ? "☾" : "☼"; });
}
function toggleTheme() { setTheme(state.localTheme === "dark" ? "light" : "dark"); }
let cloudinProcessLocked = false;
function setModal(html, className = "") {
  $("#modalRoot").innerHTML = `<div class="modal-backdrop" data-modal-backdrop><section class="modal-card ${className}" role="dialog" aria-modal="true">${html}</section></div>`;
  document.body.style.overflow = "hidden";
}
function clearModal(force = false) {
  if (cloudinProcessLocked && !force) return false;
  $("#modalRoot").innerHTML = "";
  document.body.style.overflow = "";
  return true;
}
function emptyState(icon, title, description, action = "") {
  return `<div class="empty-state"><div class="empty-illustration">${icon}</div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(description)}</p>${action}</div>`;
}

let boot;

function showLogin() {
  $("#appShell").classList.add("is-hidden");
  $("#loginScreen").classList.remove("is-hidden");
  clearModal();
}
async function enterWorkspace(user) {
  state.user = user;
  $("#loginScreen").classList.add("is-hidden");
  $("#appShell").classList.remove("is-hidden");
  const email = user.email || "Admin";
  const display = email.includes("@") ? email.split("@")[0] : "Admin";
  const name = display.replace(/[._-]+/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
  $("#userName").textContent = name;
  $("#userAvatar").textContent = (name[0] || "A").toUpperCase();
  $("#topAvatar").textContent = (name[0] || "A").toUpperCase();
  $("#storageLabel").textContent = "Private";
  await Promise.all([loadNotes(), loadPhotoDays()]);
  switchView("notes", false);
}

async function login(event) {
  event.preventDefault();
  const email = $("#loginEmail").value.trim();
  const password = $("#loginPassword").value;
  const button = $("#loginButton");
  const label = button?.querySelector("span:first-child");
  if (!email || !password) return setLoginMessage("Masukkan email dan password terlebih dahulu.");
  if (button) button.disabled = true;
  if (label) label.textContent = state.supabase ? "Memeriksa akun..." : "Menyiapkan koneksi...";
  setLoginMessage(state.supabase ? "Memeriksa akun Admin..." : "Menghubungkan ke layanan autentikasi...", "success");
  try {
    if (!state.supabase) await v302EnsureAuthClient();
    if (!state.supabase) throw new Error("Koneksi autentikasi belum tersedia. Periksa koneksi internet lalu coba kembali.");
    if (label) label.textContent = "Memeriksa akun...";
    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error("Akun tidak ditemukan.");
    if (state.user?.id !== data.user.id) await enterWorkspace(data.user);
  } catch (error) {
    setLoginMessage(error.message || "Login gagal. Periksa email dan password.");
  } finally {
    if (button) button.disabled = false;
    if (label) label.textContent = "Masuk ke Cloud-in";
  }
}
async function logout() {
  if (!state.supabase) return;
  const { error } = await state.supabase.auth.signOut();
  if (error) toast(error.message, "error");
  state.user = null;
  showLogin();
  setLoginMessage("Kamu sudah keluar.", "success");
}
async function forgotPassword() {
  const email = $("#loginEmail").value.trim();
  if (!email) return setLoginMessage("Masukkan email Admin terlebih dahulu.");
  const button = $("#forgotPasswordButton");
  if (button) button.disabled = true;
  try {
    if (!state.supabase) await v302EnsureAuthClient();
    if (!state.supabase) throw new Error("Koneksi autentikasi belum tersedia. Coba kembali setelah koneksi siap.");
    const { error } = await state.supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/` });
    if (error) throw error;
    setLoginMessage("Tautan reset password telah dikirim jika email tersebut terdaftar.", "success");
  } catch (error) {
    setLoginMessage(error.message || "Permintaan reset password gagal.");
  } finally {
    if (button) button.disabled = false;
  }
}

async function showPasswordRecovery() {
  setModal(`<div class="modal-head"><div><span class="eyebrow">ACCOUNT SECURITY</span><h2>Buat password baru</h2><p>Gunakan password yang kuat dan tidak dipakai di layanan lain.</p></div><button class="modal-close" data-action="close-modal" aria-label="Tutup">×</button></div><div class="modal-body"><label style="display:block;margin-bottom:7px;color:var(--muted);font-size:10px;font-weight:700" for="newPassword">Password baru</label><div class="input-shell"><input id="newPassword" type="password" autocomplete="new-password" placeholder="Minimal 10 karakter"></div><label style="display:block;margin:15px 0 7px;color:var(--muted);font-size:10px;font-weight:700" for="confirmNewPassword">Ulangi password baru</label><div class="input-shell"><input id="confirmNewPassword" type="password" autocomplete="new-password" placeholder="Ketik ulang password"></div><p id="passwordRecoveryMessage" class="form-message" role="status"></p></div><div class="modal-foot"><span></span><div><button class="primary-button liquid" data-action="save-new-password">Simpan password</button></div></div>`, "confirm-dialog");
}
async function saveNewPassword() {
  const password = $("#newPassword")?.value || "";
  const confirm = $("#confirmNewPassword")?.value || "";
  const message = $("#passwordRecoveryMessage");
  if (password.length < 10) { message.textContent = "Password minimal 10 karakter."; return; }
  if (password !== confirm) { message.textContent = "Konfirmasi password belum sama."; return; }
  const button = $("[data-action='save-new-password']");
  button.disabled = true;
  button.textContent = "Menyimpan...";
  const { error } = await state.supabase.auth.updateUser({ password });
  if (error) {
    message.textContent = error.message;
    button.disabled = false;
    button.textContent = "Simpan password";
    return;
  }
  await state.supabase.auth.signOut();
  state.user = null;
  clearModal();
  showLogin();
  setLoginMessage("Password berhasil diperbarui. Silakan login kembali.", "success");
}

/* ------------------------------ Notes ------------------------------ */
async function loadNotes() {
  if (!state.supabase || !state.user) return;
  const { data, error } = await state.supabase.from("notes").select("*").order("updated_at", { ascending: false }).limit(600);
  if (error) {
    console.error(error);
    toast(`Catatan gagal dimuat: ${error.message}`, "error");
    return;
  }
  state.notes = data || [];
  const active = state.notes.filter((note) => !note.deleted_at && !note.is_archived);
  $("#notesCount").textContent = active.length;
  $("#draftsCount").textContent = active.filter((note) => note.is_draft).length;
  renderNotes();
}
function noteMatchesView(note) {
  switch (state.activeView) {
    case "pinned": return !note.deleted_at && !note.is_archived && note.is_pinned;
    case "drafts": return !note.deleted_at && !note.is_archived && note.is_draft;
    case "archive": return !note.deleted_at && note.is_archived;
    case "trash": return Boolean(note.deleted_at);
    default: return !note.deleted_at && !note.is_archived;
  }
}
function renderNotes() {
  const container = $("#notesContainer");
  if (!container) return;
  const meta = viewTitles[state.activeView] || viewTitles.notes;
  $("#breadcrumbTitle").textContent = meta[0];
  $("#notesEyebrow").textContent = meta[1];
  $("#notesHeading").innerHTML = `${escapeHTML(meta[2])} <em>${state.activeView === "notes" ? "pribadi." : ""}</em>`;
  $("#notesSubheading").textContent = meta[3];
  const search = state.noteSearch.toLocaleLowerCase("id-ID");
  const sourceNotes = state.activeView === "notes" && search && Array.isArray(state.assistantNoteSearchResults) ? state.assistantNoteSearchResults : state.notes;
  let notes = sourceNotes.filter(noteMatchesView).filter((note) => {
    if (!search) return true;
    return `${note.title || ""} ${stripHTML(note.body_html || "")}`.toLocaleLowerCase("id-ID").includes(search);
  });
  notes.sort((a, b) => {
    if (state.activeView === "pinned" && Boolean(a.is_pinned) !== Boolean(b.is_pinned)) return a.is_pinned ? -1 : 1;
    const aTime = new Date(a.updated_at || a.created_at).getTime();
    const bTime = new Date(b.updated_at || b.created_at).getTime();
    return state.notesSort === "oldest" ? aTime - bTime : bTime - aTime;
  });
  if (!notes.length) {
    const messages = {
      notes: [iconMarkup("note"), "Mulai dari satu catatan.", "Tulis ide, simpan informasi, atau lampirkan gambar yang ingin kamu ingat.", `<button class="primary-button liquid" data-action="new-note">${iconMarkup("plus")} Catatan baru</button>`],
      pinned: ["✧", "Belum ada yang disematkan.", "Sematkan catatan penting agar mudah ditemukan di sini.", ""],
      drafts: ["◷", "Draf masih kosong.", "Catatan yang belum kamu tandai selesai akan tersimpan di sini.", `<button class="primary-button liquid" data-action="new-note">＋ Buat draf</button>`],
      archive: ["▣", "Arsip masih kosong.", "Arsipkan catatan yang tidak perlu tampil di halaman utama.", ""],
      trash: ["⌫", "Tidak ada di sampah.", "Catatan yang kamu hapus akan muncul di sini selama belum dihapus permanen.", ""]
    }[state.activeView];
    container.innerHTML = emptyState(...messages);
    return;
  }
  container.innerHTML = `<div class="${state.noteLayout === "list" ? "notes-list" : "notes-grid"}">${notes.map(renderNoteCard).join("")}</div>`;
}
function renderNoteCard(note) {
  const text = stripHTML(note.body_html || "");
  const when = formatDate(note.updated_at || note.created_at, { day: "numeric", month: "short" });
  const tags = Array.isArray(note.tags) ? note.tags : [];
  const chip = note.deleted_at ? "Sampah" : note.is_draft ? "Draf" : tags[0] || (note.is_archived ? "Arsip" : "Catatan");
  const pin = note.is_pinned && !note.deleted_at ? `<span class="pin-mark" title="Disematkan">${iconMarkup("pin")}</span>` : "";
  return `<article class="note-card liquid" data-action="open-note" data-id="${escapeHTML(note.id)}" tabindex="0" role="button" aria-label="Buka catatan ${escapeHTML(note.title || "Tanpa judul")}">
    <div class="note-card-head"><span class="note-card-icon">${iconMarkup("note")}</span><h3>${escapeHTML(note.title || "Catatan tanpa judul")}</h3>${pin}</div>
    <p class="note-excerpt">${escapeHTML(text || (note.body_html ? "Konten catatan" : "Belum ada isi catatan."))}</p>
    <div class="note-card-foot"><span class="note-chip">${escapeHTML(chip)}</span><time>${escapeHTML(when)}</time></div>
  </article>`;
}
async function createNote() {
  if (!state.user) return;
  const { data, error } = await state.supabase.from("notes").insert({ owner_id: state.user.id, title: "", body_html: "", is_draft: true }).select().single();
  if (error) return toast(`Catatan baru gagal dibuat: ${error.message}`, "error");
  state.notes.unshift(data);
  await v300LogCreatedItems([{ type: "note", id: data.id, kind: "note", occurredAt: data.created_at }]).catch(error => console.warn("Dashboard note event:", error));
  await openEditor(data.id);
}
async function openEditor(id) {
  let note = state.notes.find((item) => item.id === id) || (state.assistantNoteSearchResults||[]).find((item)=>item.id===id);
  if (!note && state.supabase) {
    const {data,error}=await state.supabase.from("notes").select("*").eq("id",id).maybeSingle();
    if(error){toast(`Catatan gagal dibuka: ${error.message}`,"error");return;}
    note=data||null;
  }
  if (!note) return;
  if (!state.notes.some((item)=>item.id===note.id)) state.notes.unshift(note);
  state.editor = { ...note };
  const { data, error } = await state.supabase.from("note_attachments").select("*").eq("note_id", id).order("created_at", { ascending: true });
  if (error) return toast(error.message, "error");
  state.editorAttachments = data || [];
  await signNoteAttachments();
  renderEditor();
}
async function signNoteAttachments() {
  const paths = state.editorAttachments.map((file) => file.object_path);
  if (!paths.length) return;
  const { data, error } = await state.supabase.storage.from("note-attachments").createSignedUrls(paths, 3600);
  if (error) { console.warn(error); return; }
  state.editorAttachments = state.editorAttachments.map((file, index) => ({ ...file, signedUrl: data?.[index]?.signedUrl || "" }));
}
function renderEditor() {
  const note = state.editor;
  if (!note) return;
  setModal(`<div class="modal-head"><div><span class="eyebrow">PERSONAL NOTE</span><h2>${note.is_draft ? "Draf catatan" : "Edit catatan"}</h2><p class="editor-meta"><span class="editor-status" id="editorStatus">Tersimpan otomatis</span><span>·</span><span>${escapeHTML(formatDate(note.updated_at || note.created_at))}</span></p></div><button class="modal-close" data-action="close-editor" aria-label="Tutup">×</button></div>
    <div class="modal-body"><input id="editorTitle" class="editor-title" maxlength="180" placeholder="Judul catatan" value="${escapeHTML(note.title || "")}">
      <div class="editor-toolbar" role="toolbar" aria-label="Format teks"><button type="button" data-command="bold" title="Tebal"><b>B</b></button><button type="button" data-command="italic" title="Miring"><i>I</i></button><button type="button" data-command="underline" title="Garis bawah"><u>U</u></button><span class="toolbar-separator"></span><button type="button" data-command="insertUnorderedList" title="Daftar"><span data-icon="list"></span></button><button type="button" data-command="formatBlock" data-value="blockquote" title="Kutipan"><span data-icon="quote"></span></button><button type="button" data-action="attach-note" title="Lampirkan file"><span data-icon="paperclip"></span></button><input id="noteAttachmentInput" class="visually-hidden" type="file" accept="image/*,.pdf,.txt,.doc,.docx" multiple></div>
      <div id="editorContent" class="editor-content" contenteditable="true" spellcheck="true" data-placeholder="Mulai menulis sesuatu yang penting...">${sanitizeHTML(note.body_html || "")}</div>
      <div id="editorAttachments" class="editor-attachments">${renderEditorAttachments()}</div>
    </div>
    <div class="modal-foot"><div class="editor-actions"><button class="editor-action ${note.is_pinned ? "is-on" : ""}" data-action="toggle-note-pin" title="Sematkan"><span data-icon="pin"></span> <span>Pin</span></button>${note.deleted_at ? `<button class="editor-action" data-action="restore-note"><span data-icon="refresh"></span> <span>Pulihkan</span></button>` : note.is_archived ? `<button class="editor-action" data-action="unarchive-note"><span data-icon="refresh"></span> <span>Kembalikan</span></button>` : `<button class="editor-action" data-action="archive-note"><span data-icon="archive"></span> <span>Arsip</span></button>`}<button class="editor-action" data-action="trash-note"><span data-icon="trash"></span> <span>${note.deleted_at ? "Hapus" : "Sampah"}</span></button></div><div><button class="secondary-button liquid" data-action="save-draft">Tutup</button><button class="primary-button liquid" data-action="save-note">Simpan catatan <span>✓</span></button></div></div>`, "note-editor");
  bindEditorEvents();
  hydrateIcons($("#modalRoot"));
}
function renderEditorAttachments() {
  return state.editorAttachments.map((file) => {
    const visual = file.mime_type?.startsWith("image/") && file.signedUrl ? `<img src="${escapeHTML(file.signedUrl)}" alt="${escapeHTML(file.file_name)}">` : `<span class="file-attachment">${iconMarkup("file")}</span>`;
    return `<div class="editor-attachment" title="${escapeHTML(file.file_name)}">${visual}<button type="button" class="attachment-download" data-action="download-note-attachment" data-id="${escapeHTML(file.id)}" aria-label="Unduh ${escapeHTML(file.file_name)}"><span data-icon="download"></span></button><button type="button" data-action="remove-note-attachment" data-id="${escapeHTML(file.id)}" aria-label="Hapus lampiran">×</button></div>`;
  }).join("");
}
function setEditorStatus(text, busy = false) {
  const el = $("#editorStatus");
  if (el) { el.textContent = text; el.style.opacity = busy ? ".7" : "1"; }
}
function bindEditorEvents() {
  const title = $("#editorTitle");
  const content = $("#editorContent");
  const schedule = () => {
    if (!state.editor) return;
    setEditorStatus("Menyimpan...", true);
    clearTimeout(state.editorTimer);
    state.editorTimer = window.setTimeout(() => saveEditorContent(false, true), 900);
  };
  title.addEventListener("input", schedule);
  content.addEventListener("input", schedule);
  content.addEventListener("paste", async (event) => {
    const items = [...(event.clipboardData?.items || [])].filter((item) => item.kind === "file" && item.type.startsWith("image/"));
    if (!items.length) return;
    event.preventDefault();
    await uploadNoteFiles(items.map((item) => item.getAsFile()).filter(Boolean));
  });
}
async function saveEditorContent(publish = false, silent = false) {
  if (!state.editor || state.editorSaving) return;
  clearTimeout(state.editorTimer);
  const title = $("#editorTitle")?.value.trim() || "";
  const body = sanitizeHTML($("#editorContent")?.innerHTML || "");
  state.editorSaving = true;
  setEditorStatus("Menyimpan...", true);
  const payload = { title, body_html: body, updated_at: new Date().toISOString() };
  if (publish) payload.is_draft = false;
  const { data, error } = await state.supabase.from("notes").update(payload).eq("id", state.editor.id).select().single();
  state.editorSaving = false;
  if (error) {
    setEditorStatus("Belum tersimpan");
    if (!silent) toast(`Catatan gagal disimpan: ${error.message}`, "error");
    return false;
  }
  state.editor = data;
  const index = state.notes.findIndex((item) => item.id === data.id);
  if (index >= 0) state.notes[index] = data;
  else state.notes.unshift(data);
  setEditorStatus(publish ? "Catatan tersimpan" : "Tersimpan otomatis");
  if (!silent) toast(publish ? "Catatan berhasil disimpan." : "Draf tersimpan.");
  return true;
}
async function saveNote(publish) {
  const saved = await saveEditorContent(publish, false);
  if (!saved) return;
  clearModal();
  state.editor = null;
  await loadNotes();
}
async function closeEditorSafely() {
  if (!state.editor) { clearModal(); return; }
  const saved = await saveEditorContent(false, true);
  if (saved === false) return;
  clearModal();
  state.editor = null;
  await loadNotes();
}
async function uploadNoteFiles(files) {
  if (!state.editor || !files.length) return;
  for (const file of files) {
    if (file.size > 25 * 1024 * 1024) { toast(`${file.name} melebihi batas 25 MB.`, "error"); continue; }
    const path = `${state.user.id}/notes/${state.editor.id}/${crypto.randomUUID()}_${safeFileName(file.name)}`;
    const { error: uploadError } = await state.supabase.storage.from("note-attachments").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type || "application/octet-stream" });
    if (uploadError) { toast(`Lampiran gagal diunggah: ${uploadError.message}`, "error"); continue; }
    const { data, error } = await state.supabase.from("note_attachments").insert({ owner_id: state.user.id, note_id: state.editor.id, object_path: path, file_name: file.name, mime_type: file.type || "application/octet-stream", size_bytes: file.size }).select().single();
    if (error) {
      await state.supabase.storage.from("note-attachments").remove([path]);
      toast(error.message, "error");
      continue;
    }
    state.editorAttachments.push(data);
  }
  await signNoteAttachments();
  const wrap = $("#editorAttachments");
  if (wrap) wrap.innerHTML = renderEditorAttachments();
  toast("Lampiran ditambahkan.");
}
async function downloadNoteAttachment(id) {
  const file = state.editorAttachments.find((item) => item.id === id);
  if (!file) return;
  try {
    let url = file.signedUrl;
    if (!url) {
      const { data, error } = await state.supabase.storage.from("note-attachments").createSignedUrl(file.object_path, 180, { download: file.file_name });
      if (error) throw error;
      url = data.signedUrl;
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Unduhan gagal (${response.status}).`);
    triggerDownload(await response.blob(), file.file_name || "lampiran");
  } catch (error) {
    toast(`Lampiran gagal diunduh: ${error.message}`, "error");
  }
}
async function removeNoteAttachment(id) {
  const file = state.editorAttachments.find((item) => item.id === id);
  if (!file) return;
  const { error } = await state.supabase.from("note_attachments").delete().eq("id", id);
  if (error) return toast(error.message, "error");
  await state.supabase.storage.from("note-attachments").remove([file.object_path]);
  state.editorAttachments = state.editorAttachments.filter((item) => item.id !== id);
  $("#editorAttachments").innerHTML = renderEditorAttachments();
  toast("Lampiran dihapus.");
}
async function updateNoteFlag(field, value) {
  if (!state.editor) return;
  const saved = await saveEditorContent(false, true);
  if (saved === false) return;
  const { data, error } = await state.supabase.from("notes").update({ [field]: value }).eq("id", state.editor.id).select().single();
  if (error) return toast(error.message, "error");
  state.editor = data;
  const idx = state.notes.findIndex((item) => item.id === data.id);
  if (idx >= 0) state.notes[idx] = data;
  await loadNotes();
  renderEditor();
}
async function archiveCurrentNote() {
  if (!state.editor) return;
  const saved = await saveEditorContent(false, true);
  if (!saved) return;
  const { error } = await state.supabase.from("notes").update({ is_archived: true }).eq("id", state.editor.id);
  if (error) return toast(error.message, "error");
  clearModal();
  state.editor = null;
  await loadNotes();
  toast("Catatan dipindahkan ke arsip.");
}
async function unarchiveCurrentNote() {
  if (!state.editor) return;
  const saved = await saveEditorContent(false, true);
  if (!saved) return;
  const { error } = await state.supabase.from("notes").update({ is_archived: false }).eq("id", state.editor.id);
  if (error) return toast(error.message, "error");
  clearModal();
  state.editor = null;
  await loadNotes();
  toast("Catatan dikembalikan ke halaman utama.");
}
async function trashCurrentNote() {
  if (!state.editor) return;
  const isAlreadyTrashed = Boolean(state.editor.deleted_at);
  if (isAlreadyTrashed) {
    const ok = await confirmDialog("Hapus permanen?", "Catatan dan lampirannya akan dihapus. Tindakan ini tidak dapat dibatalkan.", "Hapus permanen");
    if (!ok) return;
    const attachments = state.editorAttachments;
    const { error } = await state.supabase.from("notes").delete().eq("id", state.editor.id);
    if (error) return toast(error.message, "error");
    if (attachments.length) await state.supabase.storage.from("note-attachments").remove(attachments.map((x) => x.object_path));
    clearModal(); state.editor = null; await loadNotes(); toast("Catatan dihapus permanen.");
    return;
  }
  const saved = await saveEditorContent(false, true);
  if (saved === false) return;
  const { error } = await state.supabase.from("notes").update({ deleted_at: new Date().toISOString(), is_archived: false }).eq("id", state.editor.id);
  if (error) return toast(error.message, "error");
  clearModal(); state.editor = null; await loadNotes(); toast("Catatan dipindahkan ke sampah.");
}
async function restoreCurrentNote() {
  if (!state.editor) return;
  const saved = await saveEditorContent(false, true);
  if (saved === false) return;
  const { error } = await state.supabase.from("notes").update({ deleted_at: null }).eq("id", state.editor.id);
  if (error) return toast(error.message, "error");
  clearModal(); state.editor = null; await loadNotes(); toast("Catatan dipulihkan.");
}

/* ------------------------------ Gallery ------------------------------ */
async function loadPhotoDays() {
  if (!state.supabase || !state.user) return;
  const { data, error } = await state.supabase.rpc("get_photo_days");
  if (error) {
    console.warn("get_photo_days:", error.message);
    $("#photosCount").textContent = "—";
    if (state.activeView === "gallery") toast(`Galeri gagal dimuat: ${error.message}`, "error");
    return;
  }
  const rows = data || [];
  const paths = rows.flatMap((row) => row.cover_paths || []);
  let signed = [];
  if (paths.length) {
    const { data: signedData, error: signedError } = await state.supabase.storage.from("cloud-photos").createSignedUrls(paths, 3600);
    if (signedError) console.warn(signedError.message);
    signed = signedData || [];
  }
  let at = 0;
  state.photoDays = rows.map((row) => {
    const count = (row.cover_paths || []).length;
    const coverUrls = signed.slice(at, at + count).map((item) => item?.signedUrl || "");
    at += count;
    return { ...row, coverUrls };
  });
  $("#photosCount").textContent = state.photoDays.reduce((sum, day) => sum + Number(day.photo_count || 0), 0);
  if (state.activeView === "gallery") renderGallery();
}
function visiblePhotoDays() {
  let days = [...state.photoDays];
  if (state.galleryDateFilter) days = days.filter((day) => day.day_key === state.galleryDateFilter);
  days.sort((a, b) => state.gallerySort === "newest" ? String(b.day_key).localeCompare(String(a.day_key)) : String(a.day_key).localeCompare(String(b.day_key)));
  return days;
}
function renderGallery() {
  const container = $("#galleryContainer");
  if (!container) return;
  $("#breadcrumbTitle").textContent = "Galeri foto";
  const isDay = Boolean(state.galleryDay);
  $("#galleryHeading").innerHTML = isDay ? "Galeri <em>foto.</em>" : "Galeri <em>foto.</em>";
  $("#gallerySubheading").textContent = isDay ? "Semua foto yang tersimpan pada tanggal ini." : "Kenangan tersusun otomatis berdasarkan tanggal.";
  $("#galleryContext").textContent = isDay ? dateLabel(state.galleryDay) : state.galleryDateFilter ? dateLabel(state.galleryDateFilter) : "Semua hari";
  $("#galleryDateFilter").value = state.galleryDateFilter;
  $("#galleryDateFilter").disabled = isDay;
  if (isDay) {
    renderDayDetail();
  } else {
    const days = visiblePhotoDays();
    if (!days.length) {
      container.innerHTML = emptyState(iconMarkup("gallery"), "Galeri masih kosong.", "Gunakan tombol Tambah di navbar untuk mengunggah foto, video, atau membuat album.", "");
    } else {
      container.innerHTML = `<div class="gallery-days ${state.selectionMode ? "selection-mode" : ""}">${days.map(renderDayCard).join("")}</div>`;
    }
  }
  updateSelectionBar();
}
function renderDayCard(day) {
  const covers = (day.coverUrls || []).slice(0, 3);
  const stack = [0, 1, 2].slice(0, Math.max(1, covers.length)).map((index) => {
    const url = covers[index];
    return `<div class="day-stack-layer">${url ? `<img src="${escapeHTML(url)}" loading="lazy" alt="Foto ${escapeHTML(dateShort(day.day_key))}">` : `<div class="day-stack-placeholder">▧</div>`}</div>`;
  }).join("");
  const selected = state.selectedDays.has(day.day_key);
  return `<article class="day-card liquid ${selected ? "is-selected" : ""}" data-action="open-day" data-day="${escapeHTML(day.day_key)}" tabindex="0" role="button" aria-label="Buka ${escapeHTML(dateLabel(day.day_key))}, ${Number(day.photo_count)} foto">
    <div class="day-stack">${stack}<span class="day-check" data-action="toggle-day" data-day="${escapeHTML(day.day_key)}">✓</span></div>
    <div class="day-card-meta"><strong>${escapeHTML(dateLabel(day.day_key))}</strong><span>${Number(day.photo_count)} foto</span></div>
  </article>`;
}
async function openGalleryDay(dayKey) {
  state.galleryDay = dayKey;
  state.selectionMode = false;
  state.selectionScope = "photos";
  state.selectedDays.clear();
  state.selectedPhotos.clear();
  state.dayPhotos = [];
  state.dayPage = 0;
  await loadDayPhotos(true);
}
async function loadDayPhotos(reset = false) {
  if (!state.galleryDay) return;
  if (reset) {
    state.dayPhotos = [];
    state.dayPage = 0;
    $("#galleryContainer").innerHTML = `<div class="loading-state"><span class="loader"></span><p>Membuka album...</p></div>`;
  }
  const from = state.dayPage * 120;
  const { data, error } = await state.supabase.from("photos").select("*").eq("day_key", state.galleryDay).order("taken_at", { ascending: false }).range(from, from + 119);
  if (error) return toast(`Album gagal dimuat: ${error.message}`, "error");
  const rows = data || [];
  if (rows.length) {
    const { data: signed, error: signedError } = await state.supabase.storage.from("cloud-photos").createSignedUrls(rows.map((row) => row.object_path), 3600);
    if (signedError) console.warn(signedError.message);
    rows.forEach((row, index) => { row.signedUrl = signed?.[index]?.signedUrl || ""; });
    state.dayPhotos.push(...rows);
  }
  state.dayHasMore = rows.length === 120;
  state.dayPage += 1;
  renderGallery();
}
function renderDayDetail() {
  const container = $("#galleryContainer");
  const photos = state.dayPhotos;
  const label = dateLabel(state.galleryDay);
  const totalCount = Number(state.photoDays.find((day) => day.day_key === state.galleryDay)?.photo_count || photos.length);
  const heading = `<div class="gallery-day-heading"><button class="back-button liquid" data-action="gallery-back" aria-label="Kembali ke semua hari">←</button><div><h2>${escapeHTML(label)}</h2><p>${totalCount} foto · ${escapeHTML(dateShort(state.galleryDay))}</p></div><button class="selection-cancel liquid ${state.selectionMode ? "" : "is-hidden"}" style="margin-left:auto" data-action="selection-cancel">Batal pilih</button></div>`;
  if (!photos.length) {
    container.innerHTML = `${heading}${emptyState("▧", "Belum ada foto pada tanggal ini.", "Album ini belum memiliki foto yang tersimpan.", "")}`;
  } else {
    container.innerHTML = `${heading}<div class="photo-grid ${state.selectionMode ? "selection-mode" : ""}">${photos.map(renderPhotoCard).join("")}</div>`;
  }
  $("#galleryLoadMore").classList.toggle("is-hidden", !state.dayHasMore);
}
function renderPhotoCard(photo) {
  const selected = state.selectedPhotos.has(photo.id);
  const src = escapeHTML(photo.signedUrl || "");
  const isVideo = String(photo.media_type || photo.mime_type || "").toLowerCase().includes("video");
  const preview = src ? (isVideo
    ? `<video src="${src}" muted playsinline preload="metadata" aria-label="Pratinjau video ${escapeHTML(photo.file_name)}"></video><span class="photo-video-badge">${iconMarkup("play")} Video</span>`
    : `<img src="${src}" alt="${escapeHTML(photo.file_name)}" loading="lazy" decoding="async">`)
    : `<div class="photo-preview-placeholder">${iconMarkup(isVideo ? "video" : "image")}<small>${escapeHTML(photo.file_name || "Media")}</small></div>`;
  return `<article class="photo-card liquid ${selected ? "is-selected" : ""}" data-action="open-photo" data-id="${escapeHTML(photo.id)}" tabindex="0" role="button" aria-label="Buka ${isVideo ? "video" : "foto"} ${escapeHTML(photo.file_name)}">
    ${preview}<span class="photo-check" data-action="toggle-photo" data-id="${escapeHTML(photo.id)}">✓</span><span class="photo-time">${escapeHTML(formatTime(photo.taken_at))}</span>
  </article>`;
}
function updateSelectionBar() {
  const bar = $("#selectionBar");
  const active = state.selectionMode;
  bar.classList.toggle("is-hidden", !active);
  let count = 0;
  let detail = "0 dipilih";
  if (active && state.selectionScope === "days") {
    const selected = state.photoDays.filter((day) => state.selectedDays.has(day.day_key));
    count = selected.reduce((sum, day) => sum + Number(day.photo_count || 0), 0);
    detail = `${selected.length} hari · ${count} foto`;
  } else if (active) {
    count = state.selectedPhotos.size;
    detail = `${count} foto dipilih`;
  }
  $("#selectionCount").textContent = detail;
}
function startSelection() {
  state.selectionMode = true;
  state.selectionScope = state.galleryDay ? "photos" : "days";
  state.selectedDays.clear();
  state.selectedPhotos.clear();
  document.body.classList.add("selection-mode");
  renderGallery();
}
function cancelSelection() {
  state.selectionMode = false;
  state.selectedDays.clear();
  state.selectedPhotos.clear();
  document.body.classList.remove("selection-mode");
  renderGallery();
}
function toggleDaySelection(dayKey) {
  if (state.selectedDays.has(dayKey)) state.selectedDays.delete(dayKey);
  else state.selectedDays.add(dayKey);
  renderGallery();
}
function togglePhotoSelection(id) {
  if (state.selectedPhotos.has(id)) state.selectedPhotos.delete(id);
  else state.selectedPhotos.add(id);
  renderGallery();
}
function selectedDayLabels() {
  return [...state.selectedDays].sort().map(dateShort);
}
async function confirmDownloadSelection() {
  let total = 0;
  let dates = [];
  if (state.selectionScope === "days") {
    const selected = state.photoDays.filter((day) => state.selectedDays.has(day.day_key));
    total = selected.reduce((sum, day) => sum + Number(day.photo_count || 0), 0);
    dates = selected.map((day) => day.day_key).sort();
  } else {
    const selected = state.dayPhotos.filter((photo) => state.selectedPhotos.has(photo.id));
    total = selected.length;
    dates = [...new Set(selected.map((photo) => photo.day_key))].sort();
  }
  if (!total) return toast("Pilih setidaknya satu foto atau hari terlebih dahulu.", "error");
  const dateText = dates.length === 1 ? dateShort(dates[0]) : dates.map(dateShort).join(", ");
  const ok = await confirmDialog("Konfirmasi unduhan", `Anda akan mengunduh ${total} foto pada ${dateText}. File akan dikemas menjadi satu ZIP.`, `Unduh ${total} foto`);
  if (!ok) return;
  await downloadSelectedPhotos(dates);
}
async function fetchAllPhotosForDays(days) {
  const all = [];
  for (const day of days) {
    let from = 0;
    while (true) {
      const { data, error } = await state.supabase.from("photos").select("*").eq("day_key", day).order("taken_at", { ascending: false }).range(from, from + 499);
      if (error) throw error;
      const rows = data || [];
      all.push(...rows);
      if (rows.length < 500) break;
      from += 500;
    }
  }
  return all;
}
async function downloadSelectedPhotos(selectedDays) {
  if (state.downloadBusy) return;
  state.downloadBusy = true;
  clearModal();
  setProgressDialog("Menyiapkan file", "Mengumpulkan foto pilihanmu...", "Menghubungkan ke penyimpanan pribadi.");
  try {
    let records;
    if (state.selectionScope === "days") {
      records = await fetchAllPhotosForDays(selectedDays);
    } else {
      const ids = [...state.selectedPhotos];
      const { data, error } = await state.supabase.from("photos").select("*").in("id", ids);
      if (error) throw error;
      records = data || [];
    }
    if (!records.length) throw new Error("Foto yang dipilih tidak ditemukan.");
    updateProgressDialog(4, "Mempersiapkan unduhan", `Menyiapkan ${records.length} foto...`);
    const { default: JSZip } = await import("https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm");
    const zip = new JSZip();
    const paths = records.map((item) => item.object_path);
    const signedMap = new Map();
    for (let i = 0; i < paths.length; i += 80) {
      const batch = paths.slice(i, i + 80);
      const { data, error } = await state.supabase.storage.from("cloud-photos").createSignedUrls(batch, 1800);
      if (error) throw error;
      batch.forEach((path, index) => signedMap.set(path, data?.[index]?.signedUrl || ""));
    }
    let finished = 0;
    const files = [...records];
    const downloadErrors = [];
    const worker = async () => {
      while (files.length) {
        const record = files.shift();
        try {
          const url = signedMap.get(record.object_path);
          if (!url) throw new Error(`Tautan unduhan tidak tersedia untuk ${record.file_name}.`);
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Gagal mengambil ${record.file_name} (${response.status}).`);
          const blob = await response.blob();
          const folder = zip.folder(record.day_key ? dateShort(record.day_key) : "Cloud-in media");
          const filename = safeFileName(record.file_name || "photo");
          folder.file(`${String(finished + 1).padStart(3, "0")}_${filename}`, blob, { binary: true, date: new Date(record.taken_at || record.created_at) });
        } catch (error) {
          downloadErrors.push(error.message || `Gagal mengunduh ${record.file_name}.`);
        }
        finished += 1;
        const pct = 5 + Math.round((finished / records.length) * 83);
        updateProgressDialog(pct, "Mengunduh foto", `${finished} dari ${records.length} foto diproses.`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, records.length) }, worker));
    if (downloadErrors.length) throw new Error(`${downloadErrors.length} foto gagal diambil. Contoh: ${downloadErrors[0]}`);
    updateProgressDialog(91, "Mengemas ZIP", "Menyusun file agar siap disimpan...");
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true }, (meta) => {
      updateProgressDialog(91 + Math.round(meta.percent * 0.08), "Mengemas ZIP", `Menyelesaikan arsip ${Math.round(meta.percent)}%.`);
    });
    const name = `Cloud-in_${selectedDays?.[0] || dateKeyFromDate(new Date())}.zip`;
    triggerDownload(blob, name);
    updateProgressDialog(100, "Unduhan berhasil", `${records.length} foto sudah dikemas. File ZIP siap dibuka.`, true);
    setTimeout(() => { clearModal(); cancelSelection(); }, 1500);
  } catch (error) {
    console.error(error);
    updateProgressDialog(100, "Unduhan belum selesai", error.message || "Terjadi kesalahan saat mengunduh.", false, true);
  } finally {
    state.downloadBusy = false;
  }
}
const CLOUDIN_PROGRESS_PROFILES = [
  {match:/hapus data cloud-in|menghapus data cloud-in/i,steps:['Memeriksa akun dan daftar data','Menghapus foto, video, lampiran, dan objek Storage','Menghapus catatan, album, Vault, keuangan, dan metadata','Membersihkan cache offline serta preferensi lokal','Memuat ulang ruang kerja dan statistik']},
  {match:/memulihkan arsip|arsip dikembalikan/i,steps:['Memeriksa catatan, media, dan album arsip','Memperbarui status item pada database','Memuat ulang tampilan dan statistik']},
  {match:/pulih|restore|memulihkan/i,steps:['Membaca ZIP dan memvalidasi format serta pemilik','Memeriksa manifest dan integritas setiap objek','Mengembalikan foto, video, lampiran, dan file Storage','Menyimpan album, catatan, transaksi, dan relasi','Memulihkan antrean offline serta preferensi','Memuat ulang galeri dan memverifikasi hasil akhir']},
  {match:/menghapus backup/i,steps:['Memeriksa backup terpilih dan kepemilikan','Menghapus file ZIP dari Storage','Menghapus metadata riwayat backup','Memuat ulang Pusat Backup']},
  {match:/mengosongkan sampah/i,steps:['Mengumpulkan seluruh item sampah dan lampiran','Menghapus objek media dari Storage','Menghapus catatan, lampiran, dan album terkait','Memuat ulang sampah dan statistik penyimpanan']},
  {match:/mengenkripsi|enkripsi/i,steps:['Memeriksa akses Vault dan kunci enkripsi','Membaca file sumber dari Storage','Mengenkripsi file dan metadata di perangkat','Mengunggah ciphertext ke Storage pribadi','Memperbarui metadata dan menghapus sumber biasa','Memuat ulang Ruang Pribadi dan galeri']},
  {match:/mengunggah|unggah media|upload/i,steps:['Memvalidasi file dan album tujuan','Menyiapkan metadata dan tanggal media','Mengunggah file ke Storage privat','Menyimpan metadata dan relasi album','Memuat ulang galeri serta statistik']},
  {match:/backup|mencadangkan/i,steps:['Memeriksa sesi dan data milik akun','Mengumpulkan metadata dari seluruh modul','Menyalin objek Storage dan menghitung hash','Menyusun manifest serta mengemas ZIP','Menyimpan backup atau menyiapkan unduhan']},
  {match:/memproses pilihan/i,steps:['Memvalidasi item yang dipilih','Memproses perubahan pada setiap item','Memperbarui database dan tampilan']},
  {match:/menyiapkan file|mengunduh foto|mengunduh media|mengemas zip/i,steps:['Mengumpulkan metadata file pilihan','Membuat tautan unduhan privat','Mengunduh dan memeriksa setiap file','Mengemas file menjadi ZIP','Menyiapkan file untuk disimpan']}
];
let cloudinProgressState = {steps:[],stageIndex:0,manual:false};
function cloudinProgressStepsFor(title, subtitle, detail) {
  const source = `${title||''} ${subtitle||''} ${detail||''}`;
  const profile = CLOUDIN_PROGRESS_PROFILES.find((item)=>item.match.test(source));
  return (profile || {steps:['Menyiapkan proses','Memproses data yang dipilih','Menyimpan perubahan','Memperbarui tampilan']}).steps;
}
function renderProgressSteps(success = false, failed = false) {
  const host = $('#progressSteps');
  if (!host) return;
  const steps = cloudinProgressState.steps;
  const active = cloudinProgressState.stageIndex;
  host.innerHTML = steps.map((label,index)=>{
    const done = success || index < active;
    const current = !success && !failed && index === active;
    const error = failed && index === active;
    const status = done ? 'done' : error ? 'error' : current ? 'active' : 'pending';
    const mark = done ? '✓' : error ? '!' : current ? '<span class="progress-step-spinner"></span>' : '·';
    return `<div class="progress-step is-${status}" aria-label="${status==='done'?'Selesai':status==='active'?'Sedang berjalan':status==='error'?'Gagal':'Menunggu'}: ${escapeHTML(label)}"><span class="progress-step-mark">${mark}</span><span>${escapeHTML(label)}</span></div>`;
  }).join('');
}
function setProgressDialog(title, subtitle, detail) {
  cloudinProcessLocked = true;
  cloudinProgressState = {steps:cloudinProgressStepsFor(title,subtitle,detail),stageIndex:0,manual:false};
  // A transient history entry prevents Android/browser Back from leaving an active process.
  try { history.pushState({ ...(history.state||{}), cloudinProcessGuard:true }, "", location.href); } catch {}
  setModal(`<div class="progress-dialog"><div class="progress-icon" id="progressIcon">${iconMarkup("download")}</div><h2 id="progressTitle">${escapeHTML(title)}</h2><p id="progressSubtitle">${escapeHTML(subtitle)}</p><div class="progress-track"><span id="progressBar" style="width:0%"></span></div><div class="progress-caption"><span id="progressDetail">${escapeHTML(detail)}</span><b id="progressPercent">0%</b></div><div class="progress-steps" id="progressSteps" aria-live="polite"></div><div id="progressClose" class="is-hidden" style="margin-top:17px"><button class="secondary-button liquid" data-action="close-modal">Tutup</button></div></div>`, "progress-dialog-shell");
  renderProgressSteps();
}
function setProgressStage(index, detail, percent = null) {
  if (!cloudinProcessLocked || !$('#progressSteps')) return;
  cloudinProgressState.manual = true;
  cloudinProgressState.stageIndex = Math.max(cloudinProgressState.stageIndex,Math.max(0,Math.min(cloudinProgressState.steps.length-1,Number(index)||0)));
  if (detail != null) $('#progressDetail').textContent = detail;
  if (percent != null) {
    const safe = Math.max(0,Math.min(99,Number(percent)||0));
    $('#progressPercent').textContent = `${Math.round(safe)}%`;
    $('#progressBar').style.width = `${safe}%`;
  }
  renderProgressSteps();
}
function updateProgressDialog(percent, title, detail, success = false, failed = false) {
  const titleEl = $("#progressTitle");
  if (!titleEl) return;
  titleEl.textContent = title;
  $("#progressSubtitle").textContent = success ? "Semua proses telah selesai." : failed ? "Proses berhenti. Periksa rincian dan coba kembali." : "Proses berjalan. Setiap tahap diperbarui sesuai pekerjaan yang sedang dilakukan.";
  $("#progressDetail").textContent = detail;
  $("#progressPercent").textContent = `${Math.round(percent)}%`;
  $("#progressBar").style.width = `${Math.max(0, Math.min(100, percent))}%`;
  if (success) {
    cloudinProgressState.stageIndex = Math.max(0,cloudinProgressState.steps.length-1);
    cloudinProcessLocked = false;
    $("#progressIcon").textContent = "✓";
    $(".progress-dialog").classList.toggle("progress-success", true);
    $("#progressClose").classList.remove("is-hidden");
  } else if (failed) {
    cloudinProcessLocked = false;
    $("#progressIcon").textContent = "!";
    $(".progress-dialog").classList.toggle("progress-failed", true);
    $("#progressClose").classList.remove("is-hidden");
  } else if (!cloudinProgressState.manual) {
    const scaled = Math.max(0,Math.min(99,Number(percent)||0));
    cloudinProgressState.stageIndex = Math.max(cloudinProgressState.stageIndex,Math.min(cloudinProgressState.steps.length-1,Math.floor((scaled/100)*cloudinProgressState.steps.length)));
  }
  renderProgressSteps(success,failed);
}

// Only an active progress dialog is locked. Confirmation dialogs remain dismissible.
document.addEventListener("click", event => {
  if (!cloudinProcessLocked || !$("#modalRoot .progress-dialog-shell")) return;
  if (event.target.closest("[data-action='close-modal'],[data-action='confirm-cancel'],.modal-close") || event.target.matches("[data-modal-backdrop]")) { event.preventDefault(); event.stopImmediatePropagation(); }
}, true);
document.addEventListener("keydown", event => { if (cloudinProcessLocked && $("#modalRoot .progress-dialog-shell") && (event.key === "Escape" || event.key === "Backspace")) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
window.addEventListener("popstate", () => { if (cloudinProcessLocked && $("#modalRoot .progress-dialog-shell")) { try { history.pushState({ ...(history.state||{}), cloudinProcessGuard:true }, "", location.href); } catch {} } });

async function uploadPhotos(files) {
  const supportedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif", "image/avif"]);
  const images = [...files].filter((file) => supportedTypes.has(file.type));
  const unsupported = [...files].length - images.length;
  if (unsupported) toast(`${unsupported} file dilewati karena format gambarnya belum didukung.`, "error");
  if (!images.length) return toast("Pilih gambar JPG, PNG, WEBP, GIF, HEIC, HEIF, atau AVIF.", "error");
  const tooLarge = images.filter((file) => file.size > 50 * 1024 * 1024);
  if (tooLarge.length) return toast(`${tooLarge.length} foto melebihi batas 50 MB per file.`, "error");
  if (state.uploadBusy) return;
  state.uploadBusy = true;
  clearModal();
  setProgressDialog("Mengunggah foto", `Menyiapkan ${images.length} foto...`, "Foto akan masuk ke album berdasarkan tanggal.");
  try {
    let exifrModule = null;
    try { exifrModule = await import("https://cdn.jsdelivr.net/npm/exifr@7.1.3/+esm"); } catch (_) { /* use file metadata fallback */ }
    let uploaded = 0;
    let failed = 0;
    const queue = [...images];
    const worker = async () => {
      while (queue.length) {
        const file = queue.shift();
        const now = new Date();
        let takenAt = new Date(file.lastModified || now.getTime());
        if (exifrModule?.parse) {
          try {
            const meta = await exifrModule.parse(file, ["DateTimeOriginal", "CreateDate"]);
            const exifDate = meta?.DateTimeOriginal || meta?.CreateDate;
            if (exifDate && !Number.isNaN(new Date(exifDate).getTime())) takenAt = new Date(exifDate);
          } catch (_) { /* some image types do not contain EXIF */ }
        }
        if (takenAt.getTime() > now.getTime() + 24 * 60 * 60 * 1000 || takenAt.getTime() < new Date("1990-01-01").getTime()) takenAt = now;
        const dayKey = dateKeyFromDate(takenAt);
        const path = `${state.user.id}/photos/${dayKey.slice(0, 7)}/${crypto.randomUUID()}_${safeFileName(file.name)}`;
        const { error: storageError } = await state.supabase.storage.from("cloud-photos").upload(path, file, { cacheControl: "3600", upsert: false, contentType: file.type });
        if (storageError) {
          failed += 1;
          console.error(storageError.message);
        } else {
          const { error: rowError } = await state.supabase.from("photos").insert({ owner_id: state.user.id, object_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size, taken_at: takenAt.toISOString(), day_key: dayKey });
          if (rowError) {
            await state.supabase.storage.from("cloud-photos").remove([path]);
            failed += 1;
            console.error(rowError.message);
          } else uploaded += 1;
        }
        const done = uploaded + failed;
        updateProgressDialog(3 + Math.round((done / images.length) * 96), "Mengunggah foto", `${done} dari ${images.length} foto diproses · ${uploaded} berhasil.`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, images.length) }, worker));
    await loadPhotoDays();
    updateProgressDialog(100, failed ? "Unggah selesai dengan catatan" : "Foto berhasil diunggah", `${uploaded} foto berhasil${failed ? `, ${failed} gagal` : ""}.`, !failed, Boolean(failed));
    if (!failed) toast(`${uploaded} foto berhasil ditambahkan.`);
  } catch (error) {
    updateProgressDialog(100, "Unggah gagal", error.message || "Terjadi kesalahan.", false, true);
  } finally {
    state.uploadBusy = false;
  }
}
async function openLightbox(id) {
  state.lightboxId = id;
  renderLightbox();
}
function renderLightbox() {
  const index = state.dayPhotos.findIndex((photo) => photo.id === state.lightboxId);
  if (index < 0) return;
  const photo = state.dayPhotos[index];
  setModal(`<div class="modal-head"><div><h2>${escapeHTML(photo.file_name)}</h2><p>${escapeHTML(dateLabel(photo.day_key))} · ${escapeHTML(formatTime(photo.taken_at))} · ${escapeHTML(humanSize(photo.size_bytes))}</p></div><button class="modal-close" data-action="close-modal" aria-label="Tutup">×</button></div>
    <div class="lightbox-image-wrap"><img src="${escapeHTML(photo.signedUrl || "")}" alt="${escapeHTML(photo.file_name)}"><button class="lightbox-nav prev" data-action="lightbox-prev" aria-label="Foto sebelumnya">‹</button><button class="lightbox-nav next" data-action="lightbox-next" aria-label="Foto berikutnya">›</button></div>
    <div class="modal-foot"><span style="font-size:10px;color:rgba(235,246,255,.6)">${index + 1} / ${state.dayPhotos.length}</span><div><button class="secondary-button liquid" data-action="download-one" data-id="${escapeHTML(photo.id)}">↓ Unduh</button><button class="secondary-button liquid" data-action="delete-photo" data-id="${escapeHTML(photo.id)}">⌫ Hapus</button></div></div>`, "lightbox-card");
}
async function downloadOnePhoto(id) {
  const photo = state.dayPhotos.find((item) => item.id === id);
  if (!photo) return;
  const { data, error } = await state.supabase.storage.from("cloud-photos").createSignedUrl(photo.object_path, 120, { download: photo.file_name });
  if (error) return toast(error.message, "error");
  const anchor = document.createElement("a");
  anchor.href = data.signedUrl; anchor.target = "_blank"; anchor.rel = "noopener"; document.body.append(anchor); anchor.click(); anchor.remove();
}
async function deletePhoto(id) {
  const photo = state.dayPhotos.find((item) => item.id === id);
  if (!photo) return;
  const ok = await confirmDialog("Hapus foto?", "Foto ini akan dihapus dari galeri dan penyimpanan cloud.", "Hapus foto");
  if (!ok) return;
  const { error } = await state.supabase.from("photos").delete().eq("id", id);
  if (error) return toast(error.message, "error");
  await state.supabase.storage.from("cloud-photos").remove([photo.object_path]);
  state.dayPhotos = state.dayPhotos.filter((item) => item.id !== id);
  clearModal();
  await loadPhotoDays();
  renderGallery();
  toast("Foto dihapus.");
}

/* ------------------------------ Navigation and dialogs ------------------------------ */
function switchView(view, load = true) {
  state.selectionMode = false;
  state.selectedDays.clear();
  state.selectedPhotos.clear();
  document.body.classList.remove("selection-mode");
  $("#selectionBar")?.classList.add("is-hidden");
  if (["notes", "pinned", "drafts", "archive", "trash"].includes(view)) {
    state.activeView = view;
    state.galleryDay = null;
    $("#notesView").classList.remove("is-hidden");
    $("#galleryView").classList.add("is-hidden");
    renderNotes();
  } else if (view === "gallery") {
    state.activeView = "gallery";
    $("#notesView").classList.add("is-hidden");
    $("#galleryView").classList.remove("is-hidden");
    if (load) loadPhotoDays(); else renderGallery();
  }
  $$(".nav-link[data-view], .dock-btn[data-view]").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view || (view === "pinned" && button.dataset.view === "pinned")));
  $("#sidebar").classList.remove("is-open");
  $("#breadcrumbTitle").textContent = view === "gallery" ? "Galeri foto" : (viewTitles[view]?.[0] || "Catatan");
  cancelMoreMenu();
}
function confirmDialog(title, message, confirmLabel = "Ya, lanjutkan") {
  return new Promise((resolve) => {
    setModal(`<div class="modal-head"><div><span class="eyebrow">PLEASE CONFIRM</span><h2>${escapeHTML(title)}</h2></div><button class="modal-close" data-action="confirm-cancel" aria-label="Tutup">×</button></div><div class="modal-body"><p style="margin:0;color:var(--muted);font-size:12px;line-height:1.7">${escapeHTML(message)}</p></div><div class="modal-foot"><span></span><div><button class="secondary-button liquid" data-action="confirm-cancel">Batal</button><button class="primary-button liquid" data-action="confirm-ok">${escapeHTML(confirmLabel)}</button></div></div>`, "confirm-dialog");
    const root = $("#modalRoot");
    let settled = false;
    const finish = (confirmed) => {
      if (settled) return;
      settled = true;
      root?.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown, true);
      clearModal(true);
      resolve(confirmed);
    };
    const onClick = (event) => {
      const action = event.target.closest?.("[data-action]")?.dataset.action;
      if (action === "confirm-ok") { event.preventDefault(); event.stopPropagation(); finish(true); }
      else if (action === "confirm-cancel" || event.target.matches?.("[data-modal-backdrop]")) { event.preventDefault(); event.stopPropagation(); finish(false); }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); finish(false); }
    };
    root?.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown, true);
  });
}
function openUploadDialog() {
  setModal(`<div class="modal-head"><div><span class="eyebrow">ADD TO MEMORIES</span><h2>Tambah foto</h2><p>Pilih satu foto atau beberapa foto sekaligus.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body"><div id="uploadDropzone" class="upload-dropzone"><div class="upload-dropzone-icon">⇧</div><strong>Tarik foto ke area ini</strong><p>atau pilih langsung dari perangkat · JPG, PNG, WEBP, HEIC</p><button class="secondary-button liquid" data-action="choose-photos">Pilih foto</button><input id="uploadDialogInput" class="visually-hidden" type="file" accept="image/*" multiple><div id="uploadSummary" class="upload-summary">Belum ada foto dipilih</div></div></div><div class="modal-foot"><span style="color:var(--muted2);font-size:9px">Batas 50 MB per foto</span><div><button class="secondary-button liquid" data-action="close-modal">Batal</button><button class="primary-button liquid" data-action="upload-selected" disabled>Unggah foto</button></div></div>`, "upload-dialog");
  const input = $("#uploadDialogInput");
  const summary = $("#uploadSummary");
  const uploadButton = $("[data-action='upload-selected']");
  input.addEventListener("change", () => {
    const files = [...input.files];
    summary.textContent = files.length ? `${files.length} foto dipilih · ${humanSize(files.reduce((sum, file) => sum + file.size, 0))}` : "Belum ada foto dipilih";
    uploadButton.disabled = !files.length;
  });
  const drop = $("#uploadDropzone");
  drop.addEventListener("dragover", (event) => { event.preventDefault(); drop.classList.add("is-dragover"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("is-dragover"));
  drop.addEventListener("drop", (event) => {
    event.preventDefault(); drop.classList.remove("is-dragover");
    const files = [...(event.dataTransfer?.files || [])].filter((file) => file.type.startsWith("image/"));
    try { const transfer = new DataTransfer(); files.forEach((file) => transfer.items.add(file)); input.files = transfer.files; input.dispatchEvent(new Event("change")); } catch (_) { summary.textContent = `${files.length} foto dipilih. Gunakan tombol pilih foto untuk melanjutkan.`; }
  });
}
function cancelMoreMenu() {
  state.moreMenuOpen = false;
  $("#moreMenu")?.remove();
}
function toggleMoreMenu() {
  if (state.moreMenuOpen) return cancelMoreMenu();
  state.moreMenuOpen = true;
  const menu = document.createElement("div");
  menu.id = "moreMenu";
  menu.className = "more-menu";
  menu.innerHTML = `<button data-view="archive"><span>▣</span> Arsip</button><button data-view="trash"><span>⌫</span> Sampah</button><button data-action="logout"><span>↗</span> Keluar dari Cloud-in</button>`;
  document.body.append(menu);
}
function bindPWA() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    $(".install-button")?.classList.remove("is-hidden");
  });
  window.addEventListener("appinstalled", () => {
    state.installPrompt = null;
    $(".install-button")?.classList.add("is-hidden");
    toast("Cloud-in berhasil dipasang.");
  });
}
async function installApp() {
  if (!state.installPrompt) return toast("Gunakan menu browser lalu pilih Install app atau Tambahkan ke layar utama.");
  state.installPrompt.prompt();
  await state.installPrompt.userChoice;
  state.installPrompt = null;
}

// Extra top-level views share the same compact heading model as Notes and Gallery.
if (typeof viewTitles === "object" && viewTitles) {
  viewTitles.storage = { eyebrow: "CLOUD STORAGE", title: "Penyimpanan", subtitle: "Ruang terpakai, file terbesar, dan ruang yang tersedia." };
  viewTitles.settings = { eyebrow: "PREFERENCES", title: "Pengaturan", subtitle: "Keamanan, tampilan, koneksi, dan data akun." };
}

/* ============================== CLOUD-IN EXPERIENCE LAYER ============================== */
Object.assign(state, {
  albums: [], allMedia: [], attachments: [], currentAlbum: null, galleryMode: "albums",
  privateGallery: false, privateUnlocked: false, vaultSettings: null, privateKey: null,
  privateObjectUrls: new Set(), pinnedFilter: "all", dayPinnedOnly: false,
  contextMenuOpen: false, longPressFired: false, ignoreClickUntil: 0,
  pressInteraction: null, patternInput: [], storageQuotaBytes: Number(localStorage.getItem("cloudin-quota") || 2147483648),
  deviceMode: localStorage.getItem("cloudin-device") || "auto", storageStats: null,
  bulkMode: false, bulkScope: null, bulkSelection: new Map(),
  contextMenuAnchor: null, suppressClickTarget: null, suppressClickUntil: 0, suppressNativeContextUntil: 0,
  pendingVaultAction: null, galleryRootMode: null
});

const CLOUDIN_ICONS = {
  note: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  pin: '<path d="m16 4 4 4-3 2-1 5-3 1-3 4-1-1 4-4 1-3 5-1 2-3-4-4Z"/><path d="m9 15-4 4"/>',
  gallery: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.4"/><path d="m5 18 5-5 3 3 2-2 4 4"/>',
  cloud: '<path d="M7.5 18.5h10a4 4 0 0 0 .4-8A6.2 6.2 0 0 0 6 9.8a4.4 4.4 0 0 0 1.5 8.7Z"/>',
  archive: '<rect x="4" y="4" width="16" height="5" rx="1.5"/><path d="M5.5 9v10.5h13V9M9 13h6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2.9a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" transform="translate(0 1) scale(.9)"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 4.2 4.2"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="5" cy="6" r=".8"/><circle cx="5" cy="12" r=".8"/><circle cx="5" cy="18" r=".8"/>',
  sort: '<path d="M8 5v14m0 0-3-3m3 3 3-3M16 19V5m0 0-3 3m3-3 3 3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.7 8.7 0 1 0 20.5 14.2Z"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 18v3h16v-3"/>',
  upload: '<path d="M12 16V4m0 0L8 8m4-4 4 4M4 17v3h16v-3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M4 9h16"/>',
  folderPlus: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5Z"/><path d="M12 11v6m-3-3h6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.8 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.2-3"/>',
  logout: '<path d="M10 17l5-5-5-5m5 5H3"/><path d="M13 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
  video: '<rect x="3" y="6" width="14" height="12" rx="2"/><path d="m17 10 4-2v8l-4-2"/><path d="m9 9 4 3-4 3Z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m5 18 5-5 3 3 2-2 4 4"/>',
  file: '<path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v6h6M9 14h6m-6 4h6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  checkSquare: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m7.5 12 3 3 6-6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  home: '<path d="m3 10 9-7 9 7v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20Z"/><path d="M9 21v-7h6v7"/>',
  layoutGrid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  walletCards: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 15h4"/>'
};
function iconMarkup(name, className = "") {
  const paths = CLOUDIN_ICONS[name] || CLOUDIN_ICONS.file;
  return `<svg class="icon-svg ${className}" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((node) => {
    const name = node.getAttribute("data-icon").replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    node.innerHTML = iconMarkup(name);
  });
}
setTheme = function(theme) {
  state.localTheme = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = state.localTheme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", state.localTheme === "dark" ? "#081321" : "#eef5f8");
  localStorage.setItem("cloudin-theme", state.localTheme);
  const label = $("#loginThemeLabel");
  if (label) label.textContent = state.localTheme === "dark" ? "Mode gelap" : "Mode terang";
  $$(".theme-glyph").forEach((node) => { node.innerHTML = iconMarkup(state.localTheme === "dark" ? "moon" : "sun"); });
  $$("[data-theme-choice]").forEach((node) => node.classList.toggle("is-selected", node.dataset.themeChoice === state.localTheme));
}
toggleTheme = function() { setTheme(state.localTheme === "dark" ? "light" : "dark"); }

let v302AuthInitialization = null;
let v302AuthStateBound = false;

function v302SetLoginAvailability(available, message = '') {
  const loginButton = $("#loginButton");
  const forgotButton = $("#forgotPasswordButton");
  if (loginButton) {
    loginButton.disabled = false;
    const label = loginButton.querySelector("span:first-child");
    if (label) label.textContent = "Masuk ke Cloud-in";
  }
  if (forgotButton) forgotButton.disabled = false;
  if (message) setLoginMessage(message, available ? "success" : "error");
}

async function v302CreateAuthClient() {
  // Configuration and SDK are requested concurrently; the public screen never awaits them.
  const configTask = v302WithDeadline(
    Promise.resolve().then(() => window.CLOUDIN_CONFIG.load()).then(config => {
      if (!config?.url || !config?.anonKey) {
        throw new Error("Konfigurasi Supabase belum tersedia. Periksa SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY di Vercel.");
      }
      return config;
    }),
    8000,
    "Pemuatan konfigurasi cloud"
  );
  const sdkTask = v302WithDeadline(
    import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"),
    10000,
    "Pemuatan library autentikasi"
  );
  const [config, sdk] = await Promise.all([configTask, sdkTask]);
  if (typeof sdk?.createClient !== "function") {
    throw new Error("Library autentikasi belum dapat dimuat. Periksa koneksi internet lalu coba kembali.");
  }

  const client = sdk.createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  state.supabase = client;

  // Subscribe before reading the persisted session so the two paths cannot miss a login.
  if (!v302AuthStateBound) {
    v302AuthStateBound = true;
    let sessionEntryStarted = false;
    const enterDetectedSession = user => {
      if (!user?.id || sessionEntryStarted || state.user?.id === user.id) return;
      sessionEntryStarted = true;
      queueMicrotask(() => {
        void enterWorkspace(user).catch(error => v302RecoverWorkspaceStartup(user, error));
      });
    };
    try {
      client.auth.onAuthStateChange((event, session) => {
        if (event === "PASSWORD_RECOVERY") { queueMicrotask(() => showPasswordRecovery()); return; }
        if (session?.user && !state.user && $("#appShell")?.classList.contains("is-hidden")) enterDetectedSession(session.user);
        else if (!session && state.user) {
          state.user = null; state.privateKey = null; state.privateUnlocked = false;
          showLogin();
        }
      });
    } catch (error) {
      v302AuthStateBound = false;
      console.warn("Cloud-in auth-state listener:", error);
    }

    // Session restoration is deliberately detached. It can never hold up login rendering.
    void v302WithDeadline(client.auth.getSession(), 3500, "Pemeriksaan sesi akun")
      .then(result => {
        const user = result?.data?.session?.user;
        if (result?.error) console.warn("Session check:", result.error.message);
        if (user && state.user?.id !== user.id) enterDetectedSession(user);
      })
      .catch(error => {
        console.warn("Cloud-in session restoration continues in background:", error);
        if (!state.user) setLoginMessage("Silakan masuk. Pemulihan sesi sebelumnya belum selesai.", "success");
      });
  }

  v302SetLoginAvailability(true, "Koneksi siap. Silakan masuk ke Cloud-in.");
  return client;
}

function v302EnsureAuthClient() {
  if (state.supabase) return Promise.resolve(state.supabase);
  if (!v302AuthInitialization) {
    v302AuthInitialization = v302CreateAuthClient().catch(error => {
      v302AuthInitialization = null;
      v302SetLoginAvailability(false, error?.message || "Koneksi autentikasi belum tersedia.");
      throw error;
    });
  }
  return v302AuthInitialization;
}

boot = async function() {
  hydrateIcons();
  setTheme(localStorage.getItem("cloudin-theme") || localStorage.getItem("aura-theme") || "light");
  bindPWA();
  setConnection(navigator.onLine);
  window.addEventListener("online", () => setConnection(true));
  window.addEventListener("offline", () => setConnection(false));

  // No splash screen and no auth/network dependency are required to display this page.
  v302SetLoginAvailability(true, "Halaman siap. Koneksi cloud disiapkan di latar belakang.");

  // Service Worker installation/update runs independently from the visible application.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then(registration => registration.update().catch(() => {}))
      .catch(error => console.warn("Cloud-in Service Worker update:", error));
  }

  // Begin restoring a saved session and preparing auth, but never await either here.
  void v302EnsureAuthClient().catch(error => {
    console.error("Cloud-in background auth preparation:", error);
  });
  return true;
};
function hideSplash() {
  // Kept for older recovery wrappers; v3.0.2 no longer renders a blocking splash overlay.
  const splash = $("#appSplash");
  if (splash) splash.remove();
}

enterWorkspace = async function(user) {
  state.user = user;
  $("#loginScreen").classList.add("is-hidden");
  $("#appShell").classList.remove("is-hidden");
  const email = user.email || "Admin";
  const display = email.includes("@") ? email.split("@")[0] : "Admin";
  const name = display.replace(/[._-]+/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
  $("#userName").textContent = name;
  $("#userAvatar").textContent = (name[0] || "A").toUpperCase();
  $("#topAvatar").textContent = (name[0] || "A").toUpperCase();
  await ensureDefaultAlbums();
  await Promise.all([loadNotes(), loadAllMedia(), loadAlbums(), loadVaultSettings()]);
  await Promise.all([loadPhotoDays(), refreshStorageStats(), purgeExpiredTrashClient()]);
  applyDeviceMode(state.deviceMode);
  const allowedLastViews=["dashboard","notes","pinned","drafts","gallery","storage","finance","assistant","archive","trash","settings"];
  const lastView=localStorage.getItem("cloudin-last-view");
  switchView(allowedLastViews.includes(lastView)?lastView:"dashboard", true);
}
logout = async function() {
  const confirmed = await confirmDialog("Keluar dari Cloud-in?", "Akun akan keluar dari perangkat ini. Semua catatan, album, foto, dan video tetap tersimpan di cloud.", "Ya, logout");
  if (!confirmed) return;
  state.privateKey = null;
  state.privateUnlocked = false;
  state.privateGallery = false;
  state.currentAlbum = null;
  state.privateObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  state.privateObjectUrls.clear();
  await state.supabase.auth.signOut();
  state.user = null;
  clearModal();
  showLogin();
}

async function ensureDefaultAlbums() {
  if (!state.user || !state.supabase) return;
  const { data, error } = await state.supabase.from("albums").select("id,name,media_type,is_system").eq("owner_id", state.user.id);
  if (error) { console.warn("Album tables are not migrated yet:", error.message); return; }
  const existing = data || [];
  const defaults = [
    { name: "Foto", media_type: "image", is_system: true, is_pinned: true },
    { name: "Video", media_type: "video", is_system: true, is_pinned: true }
  ];
  for (const album of defaults) {
    const found = existing.find((row) => row.name === album.name && row.media_type === album.media_type);
    if (!found) {
      const { error: insertError } = await state.supabase.from("albums").insert({ owner_id: state.user.id, ...album });
      if (insertError) console.warn("Default album:", insertError.message);
    } else if (found.deleted_at || found.is_archived) {
      await state.supabase.from("albums").update({ deleted_at: null, is_archived: false, is_pinned: true }).eq("id", found.id);
    }
  }
}
async function loadAlbums() {
  if (!state.user) return;
  const { data, error } = await state.supabase.from("albums").select("*").order("created_at", { ascending: true }).limit(500);
  if (error) { console.error(error); toast("Album belum bisa dimuat. Jalankan skema Cloud-in terbaru.", "error"); return; }
  state.albums = data || [];
  if (state.activeView === "gallery" && !state.currentAlbum) renderGallery();
}
async function loadAllMedia() {
  if (!state.user) return;
  const { data, error } = await state.supabase.from("photos").select("*").order("taken_at", { ascending: false }).limit(5000);
  if (error) { console.error(error); return; }
  state.allMedia = data || [];
  const thumbs = state.allMedia.filter((item)=>!item.deleted_at && !item.is_archived && !item.is_encrypted).slice(0,180);
  await attachSignedUrls(thumbs, false);
  $("#photosCount").textContent = state.allMedia.filter((m) => !m.deleted_at && !m.is_archived).length;
  $("#trashCount").textContent = state.notes.filter((n) => n.deleted_at).length + state.allMedia.filter((m) => m.deleted_at).length + state.albums.filter((a) => a.deleted_at).length;
  if (["pinned", "archive", "trash"].includes(state.activeView)) renderNotes();
}
async function loadVaultSettings() {
  if (!state.user) return;
  const { data, error } = await state.supabase.from("private_vault_settings").select("*").maybeSingle();
  if (error) { console.warn("Vault settings:", error.message); state.vaultSettings = null; return; }
  state.vaultSettings = data || null;
}

function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
function fromB64(value) { return Uint8Array.from(atob(value), (char) => char.charCodeAt(0)); }
function normalizeRecoveryAnswer(value) { return String(value || "").normalize("NFKC").trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " "); }
async function deriveVaultWrappingKey(secret, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function wrapVaultKey(rawKey, secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wrappingKey = await deriveVaultWrappingKey(secret, salt);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, wrappingKey, rawKey);
  return { salt: b64(salt), iv: b64(iv), wrapped: b64(encrypted) };
}
async function unwrapVaultKey(secret, saltB64, ivB64, wrappedB64) {
  const wrappingKey = await deriveVaultWrappingKey(secret, fromB64(saltB64));
  const raw = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivB64) }, wrappingKey, fromB64(wrappedB64));
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}
async function createVaultSetup(mode, credential, question, answer) {
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const main = await wrapVaultKey(rawKey, credential);
  const recovery = await wrapVaultKey(rawKey, normalizeRecoveryAnswer(answer));
  const payload = {
    owner_id: state.user.id,
    credential_mode: mode,
    key_salt: main.salt, key_iv: main.iv, wrapped_key: main.wrapped,
    recovery_question: question.trim(), recovery_salt: recovery.salt, recovery_iv: recovery.iv, recovery_wrapped_key: recovery.wrapped
  };
  const { error } = await state.supabase.from("private_vault_settings").insert(payload);
  if (error) throw error;
  state.vaultSettings = payload;
  state.privateKey = await crypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  state.privateUnlocked = true;
}
async function unlockVault(credential) {
  if (!state.vaultSettings) throw new Error("Keamanan pribadi belum dibuat.");
  state.privateKey = await unwrapVaultKey(credential, state.vaultSettings.key_salt, state.vaultSettings.key_iv, state.vaultSettings.wrapped_key);
  state.privateUnlocked = true;
}
async function unlockVaultRecovery(answer) {
  if (!state.vaultSettings) throw new Error("Pengaturan keamanan tidak ditemukan.");
  return unwrapVaultKey(normalizeRecoveryAnswer(answer), state.vaultSettings.recovery_salt, state.vaultSettings.recovery_iv, state.vaultSettings.recovery_wrapped_key);
}
async function encryptBlob(blob) {
  if (!state.privateKey) throw new Error("Ruang pribadi terkunci.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, state.privateKey, await blob.arrayBuffer());
  const out = new Uint8Array(iv.byteLength + encrypted.byteLength);
  out.set(iv, 0); out.set(new Uint8Array(encrypted), iv.byteLength);
  return new Blob([out], { type: "application/octet-stream" });
}
async function decryptBlob(blob, mimeType) {
  if (!state.privateKey) throw new Error("Buka kunci ruang pribadi terlebih dahulu.");
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, state.privateKey, bytes.slice(12));
  return new Blob([decrypted], { type: mimeType || "application/octet-stream" });
}
function credentialForMode(mode) {
  if (mode === "pattern") return `pattern:${state.patternInput.join("-")}`;
  return $("#vaultCredential")?.value || "";
}
function patternGridHTML() {
  return `<div class="pattern-grid" id="vaultPatternGrid">${Array.from({length:9},(_,i)=>`<button type="button" class="pattern-dot" data-action="pattern-dot" data-index="${i}" aria-label="Titik pola ${i+1}"></button>`).join("")}</div><p class="pattern-caption" id="patternCaption">Hubungkan minimal 4 titik secara berurutan.</p>`;
}
function vaultCredentialField(mode) {
  if (mode === "pattern") return patternGridHTML();
  return `<input id="vaultCredential" type="${mode === "pin" ? "password" : "password"}" inputmode="${mode === "pin" ? "numeric" : "text"}" autocomplete="off" placeholder="${mode === "pin" ? "PIN minimal 6 angka" : "Password minimal 8 karakter"}" maxlength="80">`;
}
function openVaultSetupModal() {
  state.patternInput = [];
  setModal(`<div class="modal-head"><div><span class="eyebrow">PRIVATE VAULT</span><h2>Buat kunci ruang pribadi</h2><p>Kunci dibuat sekali. Catat jawaban pemulihan dan simpan dengan aman.</p></div><button class="modal-close" data-action="close-modal" aria-label="Tutup">×</button></div>
  <div class="modal-body vault-form"><label>Jenis kunci</label><select id="vaultMode"><option value="pin">PIN</option><option value="password">Password</option><option value="pattern">Pola 3×3</option></select><div id="vaultCredentialField">${vaultCredentialField("pin")}</div>
  <label>Pertanyaan keamanan</label><input id="vaultQuestion" maxlength="150" placeholder="Contoh: Apa nama panggilan masa kecilmu?">
  <label>Jawaban pemulihan</label><input id="vaultRecoveryAnswer" autocomplete="off" maxlength="120" placeholder="Jawaban yang mudah kamu ingat">
  <p class="vault-security-note">File akan dienkripsi di browser sebelum diunggah. Kunci aslinya tidak dikirim ke server. Bila kunci dan jawaban pemulihan hilang, file terenkripsi tidak dapat dipulihkan.</p><p class="form-message" id="vaultMessage"></p></div>
  <div class="modal-foot"><span></span><div><button class="secondary-button liquid" data-action="close-modal">Batal</button><button class="primary-button liquid" data-action="save-vault-setup">Buat keamanan</button></div></div>`, "vault-dialog");
  $("#vaultMode").addEventListener("change", (event) => { state.patternInput = []; $("#vaultCredentialField").innerHTML = vaultCredentialField(event.target.value); });
}
function openVaultUnlockModal() {
  if (!state.vaultSettings) return openVaultSetupModal();
  state.patternInput = [];
  const mode = state.vaultSettings.credential_mode;
  setModal(`<div class="modal-head"><div><span class="eyebrow">PRIVATE VAULT</span><h2>Buka ruang pribadi</h2><p>Masukkan ${mode === "pattern" ? "pola" : mode === "pin" ? "PIN" : "password"} yang sudah dibuat.</p></div><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body vault-form"><label>${mode === "pattern" ? "Pola keamanan" : mode === "pin" ? "PIN" : "Password"}</label><div id="vaultCredentialField">${vaultCredentialField(mode)}</div><p class="form-message" id="vaultMessage"></p><button class="text-action" type="button" data-action="vault-forgot">Lupa kunci?</button></div>
  <div class="modal-foot"><span></span><div><button class="secondary-button liquid" data-action="close-modal">Batal</button><button class="primary-button liquid" data-action="vault-unlock">Buka ruang pribadi</button></div></div>`, "vault-dialog");
}
function openVaultRecoveryModal() {
  state.patternInput = [];
  setModal(`<div class="modal-head"><div><span class="eyebrow">ACCOUNT RECOVERY</span><h2>Pemulihan ruang pribadi</h2><p>Jawab pertanyaan keamanan untuk membuat kunci baru.</p></div><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body vault-form"><div class="recovery-question">${escapeHTML(state.vaultSettings?.recovery_question || "Pertanyaan keamanan")}</div><label>Jawaban keamanan</label><input id="vaultRecoveryInput" autocomplete="off" placeholder="Jawaban pemulihan">
  <label>Kunci baru</label><select id="vaultRecoveryMode"><option value="pin">PIN</option><option value="password">Password</option><option value="pattern">Pola 3×3</option></select><div id="vaultRecoveryCredential"><input id="vaultNewCredential" type="password" placeholder="PIN / password baru"></div><p class="form-message" id="vaultMessage"></p></div>
  <div class="modal-foot"><span></span><div><button class="secondary-button liquid" data-action="close-modal">Batal</button><button class="primary-button liquid" data-action="vault-recover">Pulihkan kunci</button></div></div>`, "vault-dialog");
  $("#vaultRecoveryMode").addEventListener("change", (event) => {
    state.patternInput = [];
    $("#vaultRecoveryCredential").innerHTML = event.target.value === "pattern" ? patternGridHTML() : `<input id="vaultNewCredential" type="password" placeholder="PIN / password baru">`;
  });
}
function showPrivateVault() {
  state.currentAlbum = null;
  state.privateGallery = true;
  state.galleryMode = "private";
  switchView("gallery");
}
async function requireVault() {
  await loadVaultSettings();
  if (!state.vaultSettings) openVaultSetupModal();
  else if (!state.privateUnlocked || !state.privateKey) openVaultUnlockModal();
  else showPrivateVault();
}

loadPhotoDays = async function() {
  if (!state.user) return;
  const albumId = state.currentAlbum?.id || null;
  const { data, error } = await state.supabase.rpc("get_media_days", { p_album_id: albumId });
  if (error) {
    console.warn("get_media_days:", error.message);
    if (state.activeView === "gallery") toast(`Galeri belum siap: ${error.message}. Pastikan schema Cloud-in sudah diimpor.`, "error");
    state.photoDays = [];
    if (state.activeView === "gallery") renderGallery();
    return;
  }
  const rows = data || [];
  const paths = [...new Set(rows.flatMap((row) => row.cover_paths || []))];
  let coverRows = [];
  if (paths.length) {
    const { data: found } = await state.supabase.from("photos").select("object_path,bucket_id,is_encrypted,mime_type,media_type").in("object_path", paths);
    coverRows = found || [];
    await attachSignedUrls(coverRows, true);
  }
  const byPath = new Map(coverRows.map((row) => [row.object_path, { url: row.signedUrl || "", type: row.media_type || "image" }]));
  state.photoDays = rows.map((row) => ({ ...row, coverUrls: (row.cover_paths || []).map((path) => byPath.get(path) || {url:"",type:"image"}) }));
  $("#photosCount").textContent = state.allMedia.filter((item) => !item.deleted_at && !item.is_archived).length;
  if (state.activeView === "gallery") renderGallery();
}
/* v2.2.5: resolve media bucket from metadata/path, then retry the sibling private bucket when labels are stale. */
function v223PhotoBucket(row = {}) {
  const explicit = String(row?.bucket_id || '').trim();
  const objectPath = String(row?.object_path || '').replace(/^\/+/, '');
  const currentPath = /(^|\/)(media|private)\//i.test(objectPath);
  const legacyPath = /(^|\/)photos\//i.test(objectPath);
  // The two canonical upload folders are stronger evidence than a stale DB label.
  if (currentPath) return 'cloud-media';
  if (legacyPath) return 'cloud-photos';
  // Restore-generated paths can live in either bucket; preserve the verified bucket.
  if (explicit === 'cloud-media' || explicit === 'cloud-photos') return explicit;
  return 'cloud-photos';
}
function v223PhotoBucketCandidates(row = {}) {
  const preferred = v223PhotoBucket(row);
  return [preferred, ...['cloud-photos','cloud-media'].filter(bucket => bucket !== preferred)];
}
async function v223CreateMediaSignedUrl(row, expiresIn = 1800) {
  let lastError = null;
  for (const bucket of v223PhotoBucketCandidates(row)) {
    const {data,error} = await state.supabase.storage.from(bucket).createSignedUrl(row.object_path, expiresIn);
    if (!error && data?.signedUrl) {
      row.bucket_id = bucket;
      return {signedUrl:data.signedUrl,bucket};
    }
    if (error) lastError = error;
  }
  return {signedUrl:'',bucket:null,error:lastError};
}
function v223BackupFileName(version, createdAt, objectType = 'object') {
  const parsed = new Date(createdAt || Date.now());
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  const safeVersion = String(version || '3.0.2').replace(/[^0-9A-Za-z.-]/g, '-') || '3.0.2';
  const safeType = String(objectType || 'object').replace(/[^0-9A-Za-z_-]/g, '-') || 'object';
  return `backup-cloud-in-v${safeVersion}-${stamp}-${safeType}.zip`;
}

async function attachSignedUrls(rows, decryptPrivate = false) {
  if (!rows?.length) return rows;
  const groups = new Map();
  rows.forEach(row => {
    const preferred = v223PhotoBucket(row);
    if (!groups.has(preferred)) groups.set(preferred, []);
    groups.get(preferred).push(row);
  });
  for (const [bucket, batch] of groups) {
    const {data,error} = await state.supabase.storage.from(bucket).createSignedUrls(batch.map(row => row.object_path), 1800);
    if (error) console.warn(`Signed URL batch ${bucket}:`, error.message);
    for (let index=0; index<batch.length; index+=1) {
      const row = batch[index];
      let signedUrl = data?.[index]?.signedUrl || '';
      let actualBucket = signedUrl ? bucket : null;
      if (!signedUrl) {
        const resolved = await v223CreateMediaSignedUrl(row, 1800);
        signedUrl = resolved.signedUrl;
        actualBucket = resolved.bucket;
        if (!signedUrl && resolved.error) console.warn(`Signed URL ${row.object_path}:`, resolved.error.message);
      }
      if (actualBucket) row.bucket_id = actualBucket;
      row.signedUrl = signedUrl;
      if (decryptPrivate && row.is_encrypted && state.privateKey && signedUrl) {
        try {
          const response = await fetch(signedUrl);
          if (!response.ok) throw new Error('File terenkripsi tidak dapat dimuat.');
          const decrypted = await decryptBlob(await response.blob(), row.mime_type);
          const localUrl = URL.createObjectURL(decrypted);
          state.privateObjectUrls.add(localUrl);
          row.signedUrl = localUrl;
        } catch (error) { console.warn('Private media decrypt:', error.message); row.signedUrl = ''; }
      }
    }
  }
  return rows;
}
visiblePhotoDays = function() {
  let days = [...state.photoDays];
  if(state.currentAlbum&&!state.privateGallery){const keys=new Set((state.v20AlbumPhotoDays||[]).map(row=>row.day_key));days=days.filter(day=>keys.has(day.day_key));}
  if (state.galleryDateFilter) days = days.filter((day) => day.day_key === state.galleryDateFilter);
  days.sort((a, b) => state.gallerySort === "newest" ? String(b.day_key).localeCompare(String(a.day_key)) : String(a.day_key).localeCompare(String(b.day_key)));
  return days;
}
renderGallery = function() {
  const container = $("#galleryContainer");
  if (!container) return;
  $("#breadcrumbTitle").textContent = state.privateGallery ? "Pribadi" : "Foto & video";
  $("#galleryDateFilter").value = state.galleryDateFilter;
  if (state.galleryMode === "pinned-albums" || (!state.currentAlbum && state.galleryMode === "albums")) {
    $("#galleryHeading").innerHTML = state.privateGallery ? "Ruang <em>pribadi.</em>" : "Album <em>media.</em>";
    $("#gallerySubheading").textContent = state.privateGallery ? "Album terenkripsi hanya terbuka setelah kunci diverifikasi." : "Pilih album Foto, Video, atau album buatanmu sendiri.";
    $("#galleryContext").textContent = state.privateGallery ? "Album pribadi" : state.galleryMode === "pinned-albums" ? "Album pinned" : "Semua album";
    $(".gallery-toolbar")?.classList.add("is-hidden");
    $(".gallery-actions [data-action='download-start']")?.classList.add("is-hidden");
    $(".gallery-actions [data-action='upload-photos']")?.classList.toggle("is-hidden", Boolean(state.privateGallery));
    renderAlbumLibrary();
    return;
  }
  $(".gallery-toolbar")?.classList.remove("is-hidden");
  $(".gallery-actions [data-action='download-start']")?.classList.toggle("is-hidden", !state.currentAlbum && !state.dayPinnedOnly);
  $(".gallery-actions [data-action='upload-photos']")?.classList.remove("is-hidden");
  const isDay = Boolean(state.galleryDay);
  const albumName = state.currentAlbum?.name || (state.dayPinnedOnly ? "Pinned media" : "Album");
  $("#galleryHeading").innerHTML = isDay ? `${escapeHTML(albumName)} <em>media.</em>` : `${escapeHTML(albumName)} <em>album.</em>`;
  $("#gallerySubheading").textContent = isDay ? "Semua media yang tersimpan pada tanggal ini." : "Media dikelompokkan otomatis berdasarkan tanggal.";
  $("#galleryContext").textContent = isDay ? dateLabel(state.galleryDay) : state.galleryDateFilter ? dateLabel(state.galleryDateFilter) : albumName;
  $("#galleryDateFilter").disabled = isDay;
  if (isDay) renderDayDetail();
  else {
    const days = visiblePhotoDays();
    if (!days.length) container.innerHTML = emptyState(iconMarkup("gallery"), "Album masih kosong.", "Gunakan tombol Tambah di navbar untuk memasukkan foto atau video ke album ini.", "");
    else container.innerHTML = `<div class="gallery-days ${state.selectionMode ? "selection-mode" : ""}">${days.map(renderDayCard).join("")}</div>`;
  }
  updateSelectionBar();
  hydrateIcons(container);
}
function renderAlbumLibrary() {
  const container = $("#galleryContainer");
  let albums = state.albums.filter((album) => !album.deleted_at && !album.is_archived);
  if (state.galleryMode === "pinned-albums") albums = albums.filter((album) => album.is_pinned && (!album.is_encrypted || state.privateUnlocked));
  if (state.privateGallery) albums = albums.filter((album) => album.is_encrypted);
  else albums = albums.filter((album) => !album.is_encrypted);
  const cards = albums.map((album) => {
    const items = state.allMedia.filter((item) => item.album_id === album.id && Boolean(item.is_encrypted) === Boolean(album.is_encrypted) && !item.deleted_at && !item.is_archived).sort((a,b)=>new Date(b.taken_at)-new Date(a.taken_at));
    const cover = items[0];
    const coverMarkup = cover?.signedUrl && !cover.is_encrypted && cover.media_type !== "video" ? `<img src="${escapeHTML(cover.signedUrl)}" alt="" loading="lazy">` : `<div class="album-cover-placeholder">${iconMarkup(album.is_encrypted ? "lock" : album.media_type === "video" || cover?.media_type === "video" ? "video" : "gallery")}</div>`;
    const typeLabel = album.media_type === "video" ? "Video" : "Foto";
    return `<article class="album-card liquid" data-action="open-album" data-id="${escapeHTML(album.id)}" data-context-type="album" data-context-id="${escapeHTML(album.id)}" tabindex="0" role="button">
      <div class="album-cover">${coverMarkup}<span class="album-cover-count">${items.length} ${typeLabel.toLowerCase()}</span>${album.is_encrypted ? `<span class="album-lock">${iconMarkup("lock")}</span>` : ""}</div>
      <div class="album-card-meta"><strong>${escapeHTML(album.name)}</strong><span>${album.is_pinned ? `${iconMarkup("pin")} ` : ""}${typeLabel} · ${items.length} item</span></div>
    </article>`;
  }).join("");
  container.innerHTML = `${cards ? `<div class="album-grid">${cards}</div>` : emptyState(iconMarkup(state.privateGallery ? "lock" : "gallery"), state.privateGallery ? "Belum ada album pribadi." : "Album belum tersedia.", state.privateGallery ? "Album yang dienkripsi akan tampil di sini." : "Album Foto dan Video akan dibuat otomatis. Kamu juga bisa membuat album tambahan.", state.privateGallery ? "" : `<button class="primary-button liquid" data-action="create-album">${iconMarkup("folderPlus")} Buat album</button>`)}`;
  hydrateIcons(container);
}
renderDayCard = function(day) {
  const covers = (day.coverUrls || []).slice(0, 3);
  const stack = [0,1,2].slice(0, Math.max(1, covers.length)).map((index) => {
    const cover = covers[index]; const url = typeof cover === "string" ? cover : cover?.url; const type = typeof cover === "object" ? cover?.type : "image";
    const artwork = url && type !== "video" ? `<img src="${escapeHTML(url)}" loading="lazy" alt="Media ${escapeHTML(dateShort(day.day_key))}">` : `<div class="day-stack-placeholder">${iconMarkup(type === "video" || state.currentAlbum?.media_type === "video" ? "video" : "gallery")}</div>`;
    return `<div class="day-stack-layer">${artwork}</div>`;
  }).join("");
  const selected = state.selectedDays.has(day.day_key);
  const isPinnedStack = Boolean(day.pinned);
  const countLabel = state.currentAlbum?.media_type === "video" ? "video" : (state.activeView === "pinned" ? "media" : "foto");
  return `<article class="day-card liquid ${selected ? "is-selected" : ""}" data-action="open-day" data-day="${escapeHTML(day.day_key)}" data-context-type="day" data-context-id="${escapeHTML(day.day_key)}" data-pinned="${isPinnedStack ? "1" : ""}" tabindex="0" role="button" aria-label="Buka ${escapeHTML(dateLabel(day.day_key))}, ${Number(day.photo_count)} ${countLabel}">
    <div class="day-stack">${stack}<span class="day-check" data-action="toggle-day" data-day="${escapeHTML(day.day_key)}">${iconMarkup("check")}</span></div>
    <div class="day-card-meta"><strong>${escapeHTML(dateLabel(day.day_key))}</strong><span>${Number(day.photo_count)} ${countLabel}${isPinnedStack ? " · Pinned" : ""}</span></div>
  </article>`;
}
openGalleryDay = async function(dayKey) {
  state.galleryDay = dayKey; state.selectionMode = false; state.selectionScope = "photos";
  state.selectedDays.clear(); state.selectedPhotos.clear(); state.dayPhotos = []; state.dayPage = 0;
  await loadDayPhotos(true);
}
loadDayPhotos = async function(reset = false) {
  if (!state.galleryDay) return;
  if (reset) { state.dayPhotos = []; state.dayPage = 0; $("#galleryContainer").innerHTML = `<div class="loading-state"><span class="loader"></span><p>Membuka album...</p></div>`; }
  const from = state.dayPage * 120;
  let query = state.supabase.from("photos").select("*").eq("day_key", state.galleryDay).is("deleted_at", null).eq("is_archived", false).order("taken_at", { ascending: false }).range(from, from + 119);
  if (state.currentAlbum?.id) query = query.eq("album_id", state.currentAlbum.id);
  if (state.dayPinnedOnly) query = query.eq("is_pinned", true);
  const { data, error } = await query;
  if (error) return toast(`Media gagal dimuat: ${error.message}`, "error");
  const rows = data || [];
  await attachSignedUrls(rows, Boolean(state.currentAlbum?.is_encrypted));
  state.dayPhotos.push(...rows);
  state.dayHasMore = rows.length === 120; state.dayPage += 1;
  renderGallery();
}
renderDayDetail = function() {
  const container = $("#galleryContainer");
  const media = state.dayPhotos;
  const label = dateLabel(state.galleryDay);
  const total = state.dayPinnedOnly ? media.length : Number(state.photoDays.find((day) => day.day_key === state.galleryDay)?.photo_count || media.length);
  const itemType = state.currentAlbum?.media_type === "video" ? "video" : state.dayPinnedOnly ? "media" : "foto";
  const backLabel = state.currentAlbum ? "Kembali ke album" : state.privateGallery ? "Kembali ke ruang pribadi" : "Kembali ke galeri";
  const heading = `<div class="gallery-day-heading"><button class="back-button liquid" data-action="gallery-back" aria-label="${backLabel}" title="${backLabel}">${iconMarkup("chevronLeft")}</button><div><h2>${escapeHTML(label)}</h2><p>${total} ${itemType} · ${escapeHTML(dateShort(state.galleryDay))}</p></div><button class="selection-cancel liquid ${state.selectionMode ? "" : "is-hidden"}" style="margin-left:auto" data-action="selection-cancel">Batal pilih</button></div>`;
  if (!media.length) container.innerHTML = `${heading}${emptyState(iconMarkup("gallery"), `Belum ada ${itemType} pada tanggal ini.`, "Tambahkan media untuk tanggal ini melalui tombol Tambah media.", "")}`;
  else container.innerHTML = `${heading}<div class="photo-grid ${state.selectionMode ? "selection-mode" : ""}">${media.map(renderPhotoCard).join("")}</div>`;
  $("#galleryLoadMore").classList.toggle("is-hidden", !state.dayHasMore);
  hydrateIcons(container);
}
renderPhotoCard = function(item) {
  const selected = state.selectedPhotos.has(item.id);
  const visual = item.media_type === "video"
    ? (item.signedUrl ? `<video src="${escapeHTML(item.signedUrl)}" muted playsinline preload="metadata"></video>` : `<span class="media-placeholder">${iconMarkup("video")}</span>`)
    : (item.signedUrl ? `<img src="${escapeHTML(item.signedUrl)}" alt="${escapeHTML(item.file_name)}" loading="lazy">` : `<span class="media-placeholder">${iconMarkup("image")}</span>`);
  const mediaBadge = item.media_type === "video" ? `<span class="media-type-badge">${iconMarkup("video")}</span>` : "";
  return `<article class="photo-card liquid ${selected ? "is-selected" : ""}" data-action="open-photo" data-id="${escapeHTML(item.id)}" data-context-type="media" data-context-id="${escapeHTML(item.id)}" tabindex="0" role="button" aria-label="Buka ${escapeHTML(item.file_name)}">
    ${visual}${mediaBadge}<span class="photo-check" data-action="toggle-photo" data-id="${escapeHTML(item.id)}">${iconMarkup("check")}</span><span class="photo-time">${escapeHTML(formatTime(item.taken_at))}</span></article>`;
}

function pinnedMediaGroups() {
  const items = state.allMedia.filter((item) => item.is_pinned && !item.is_archived && !item.deleted_at && (!item.is_encrypted || state.privateUnlocked));
  const groups = new Map();
  for (const item of items) {
    const key = item.day_key;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return [...groups.entries()].map(([day_key, rows]) => ({ day_key, photo_count: rows.length, coverUrls: rows.slice(0,3).map((row) => ({url:row.signedUrl || "",type:row.media_type || "image"})), pinned: true }));
}
renderNotes = function() {
  const container = $("#notesContainer");
  if (!container) return;
  const filters = $("#pinnedFilters");
  filters?.classList.toggle("is-hidden", state.activeView !== "pinned");
  $$('[data-pinned-filter]').forEach((button)=>button.classList.toggle("is-active", button.dataset.pinnedFilter === state.pinnedFilter));
  const meta = viewTitles[state.activeView] || viewTitles.notes;
  $("#breadcrumbTitle").textContent = meta[0];
  $("#notesEyebrow").textContent = meta[1];
  $("#notesHeading").innerHTML = `${escapeHTML(meta[2])} <em>${state.activeView === "notes" ? "pribadi." : ""}</em>`;
  $("#notesSubheading").textContent = meta[3];
  $("#pinnedFilters").classList.toggle("is-hidden", state.activeView !== "pinned");
  $$("[data-pinned-filter]").forEach((button) => button.classList.toggle("is-active", button.dataset.pinnedFilter === state.pinnedFilter));
  if (state.activeView === "archive" || state.activeView === "trash") {
    container.innerHTML = renderMixedState(state.activeView);
    hydrateIcons(container);
    return;
  }
  const search = state.noteSearch.toLocaleLowerCase("id-ID");
  const notes = state.notes.filter(noteMatchesView).filter((note) => {
    if (state.activeView === "pinned" && !note.is_pinned) return false;
    if (!search) return true;
    return `${note.title || ""} ${stripHTML(note.body_html || "")}`.toLocaleLowerCase("id-ID").includes(search);
  }).sort((a,b)=>state.notesSort === "oldest" ? new Date(a.updated_at || a.created_at)-new Date(b.updated_at || b.created_at) : new Date(b.updated_at || b.created_at)-new Date(a.updated_at || a.created_at));
  if (state.activeView !== "pinned" || state.pinnedFilter !== "media") {
    const noteMarkup = notes.map(renderNoteCard).join("");
    const groups = state.activeView === "pinned" && state.pinnedFilter !== "notes" ? pinnedMediaGroups() : [];
    const noteSection = noteMarkup ? `${state.activeView === "pinned" && state.pinnedFilter === "all" ? `<h2 class="content-subtitle">Catatan</h2>` : ""}<div class="${state.noteLayout === "list" ? "notes-list" : "notes-grid"}">${noteMarkup}</div>` : "";
    const mediaSection = groups.length ? `<h2 class="content-subtitle pinned-media-title">Foto &amp; video</h2><div class="gallery-days pinned-media-days">${groups.map(renderDayCard).join("")}</div>` : "";
    if (noteSection || mediaSection) container.innerHTML = `${noteSection}${mediaSection}`;
    else container.innerHTML = emptyState(iconMarkup("pin"), state.activeView === "pinned" ? "Belum ada yang disematkan." : state.activeView === "drafts" ? "Draf masih kosong." : "Mulai dari satu catatan.", state.activeView === "pinned" ? "Tahan kartu catatan atau foto/video lalu pilih Pinned." : state.activeView === "drafts" ? "Catatan yang disimpan sebagai draf akan muncul di sini." : "Tulis ide, simpan informasi, atau lampirkan file yang ingin kamu ingat.", state.activeView === "drafts" ? `<button class="primary-button liquid" data-action="new-note">${iconMarkup("plus")} Buat draf</button>` : "");
  } else {
    const groups = pinnedMediaGroups();
    container.innerHTML = groups.length ? `<div class="gallery-days pinned-media-days">${groups.map(renderDayCard).join("")}</div>` : emptyState(iconMarkup("pin"), "Belum ada media pinned.", "Tahan foto, video, atau tumpukan lalu pilih Pinned.", "");
  }
  hydrateIcons(container);
}
renderNoteCard = function(note) {
  const text = stripHTML(note.body_html || "");
  const when = formatDate(note.updated_at || note.created_at, { day: "numeric", month: "short" });
  const chip = note.deleted_at ? "Sampah" : note.is_draft ? "Draf" : note.is_archived ? "Arsip" : "Catatan";
  return `<article class="note-card liquid" data-action="open-note" data-id="${escapeHTML(note.id)}" data-context-type="note" data-context-id="${escapeHTML(note.id)}" tabindex="0" role="button" aria-label="Buka catatan ${escapeHTML(note.title || "Tanpa judul")}">
    <div class="note-card-head"><h3>${escapeHTML(note.title || "Catatan tanpa judul")}</h3>${note.is_pinned && !note.deleted_at ? `<span class="pin-mark">${iconMarkup("pin")}</span>` : ""}</div>
    <p class="note-excerpt">${escapeHTML(text || (note.body_html ? "Konten catatan" : "Belum ada isi catatan."))}</p>
    <div class="note-card-foot"><span class="note-chip">${chip}</span><time>${escapeHTML(when)}</time></div></article>`;
}
function renderMixedState(view) {
  const deleted = view === "trash";
  const notes = state.notes.filter((item) => deleted ? Boolean(item.deleted_at) : Boolean(item.is_archived) && !item.deleted_at);
  const media = state.allMedia.filter((item) => (deleted ? Boolean(item.deleted_at) : Boolean(item.is_archived) && !item.deleted_at) && (!item.is_encrypted || state.privateUnlocked));
  const albums = state.albums.filter((item) => (deleted ? Boolean(item.deleted_at) : Boolean(item.is_archived) && !item.deleted_at) && (!item.is_encrypted || state.privateUnlocked));
  const group = (title, content, empty) => content ? `<section class="mixed-section"><h2 class="content-subtitle">${title}</h2><div class="mixed-grid">${content}</div></section>` : "";
  const noteCards = notes.map((note) => `<article class="mixed-card liquid" data-action="open-note" data-id="${escapeHTML(note.id)}" data-context-type="note" data-context-id="${escapeHTML(note.id)}"><span class="mixed-icon">${iconMarkup("note")}</span><div><strong>${escapeHTML(note.title || "Catatan tanpa judul")}</strong><small>Catatan · ${escapeHTML(formatDate(note.updated_at || note.created_at))}</small></div></article>`).join("");
  const mediaCards = media.map((item) => `<article class="mixed-card liquid" data-action="open-media-record" data-id="${escapeHTML(item.id)}" data-context-type="media" data-context-id="${escapeHTML(item.id)}"><span class="mixed-icon">${iconMarkup(item.media_type === "video" ? "video" : "image")}</span><div><strong>${escapeHTML(item.file_name)}</strong><small>${item.media_type === "video" ? "Video" : "Foto"} · ${escapeHTML(formatDate(item.taken_at))} · ${humanSize(item.size_bytes)}</small></div><span class="mixed-status">${deleted ? "Sampah" : "Arsip"}</span></article>`).join("");
  const albumCards = albums.map((album) => `<article class="mixed-card liquid" data-context-type="album" data-context-id="${escapeHTML(album.id)}"><span class="mixed-icon">${iconMarkup("folderPlus")}</span><div><strong>${escapeHTML(album.name)}</strong><small>Album ${album.media_type === "video" ? "video" : "foto"}</small></div><span class="mixed-status">${deleted ? "Sampah" : "Arsip"}</span></article>`).join("");
  const content = group("Catatan", noteCards) + group("Foto & video", mediaCards) + group("Album", albumCards);
  return content || emptyState(iconMarkup(deleted ? "trash" : "archive"), deleted ? "Sampah kosong." : "Arsip kosong.", deleted ? "Item yang dihapus disimpan selama 30 hari sebelum dibersihkan otomatis." : "Catatan, media, dan album yang diarsipkan akan muncul di sini.", "");
}

switchView = function(view, load = true) {
  if (view !== "gallery" && state.privateGallery) {
    state.privateKey = null; state.privateUnlocked = false; state.privateObjectUrls.forEach((url)=>URL.revokeObjectURL(url)); state.privateObjectUrls.clear(); state.privateGallery = false; state.galleryMode = "albums";
  }
  state.selectionMode = false; state.selectedDays.clear(); state.selectedPhotos.clear();
  document.body.classList.remove("selection-mode"); $("#selectionBar")?.classList.add("is-hidden");
  if (view === "pinned-notes") { state.pinnedFilter = "notes"; view = "pinned"; }
  if (view === "pinned-media") { state.pinnedFilter = "media"; view = "pinned"; }
  if (["notes", "pinned", "drafts", "archive", "trash"].includes(view)) {
    state.activeView = view; state.currentAlbum = null; state.galleryDay = null; state.privateGallery = false;
    $("#notesView").classList.remove("is-hidden"); $("#galleryView").classList.add("is-hidden"); $("#storageView").classList.add("is-hidden"); $("#settingsView").classList.add("is-hidden");
    renderNotes();
  } else if (view === "gallery") {
    state.activeView = "gallery";
    $("#notesView").classList.add("is-hidden"); $("#galleryView").classList.remove("is-hidden"); $("#storageView").classList.add("is-hidden"); $("#settingsView").classList.add("is-hidden");
    if (load) { state.currentAlbum = null; state.galleryDay = null; if (state.privateGallery) state.galleryMode = "private"; else if (state.galleryMode !== "pinned-albums") state.galleryMode = "albums"; renderGallery(); }
  } else if (view === "storage") {
    state.activeView = "storage"; ["notesView","galleryView","settingsView"].forEach((id)=>$("#"+id).classList.add("is-hidden")); $("#storageView").classList.remove("is-hidden");
    if (load) refreshStorageStats();
  } else if (view === "settings") {
    state.activeView = "settings"; ["notesView","galleryView","storageView"].forEach((id)=>$("#"+id).classList.add("is-hidden")); $("#settingsView").classList.remove("is-hidden"); renderSettings();
  }
  $$(".nav-link[data-view], .dock-btn[data-view]").forEach((button) => button.classList.toggle("is-active", button.dataset.view === view));
  $("#sidebar")?.classList.remove("is-open");
  const labels = { notes:"Catatan", pinned:"Pinned", drafts:"Draf", archive:"Arsip", trash:"Sampah", gallery:"Foto & video", storage:"Penyimpanan", settings:"Pengaturan" };
  $("#breadcrumbTitle").textContent = labels[view] || "Cloud-in";
  cancelMoreMenu();
}

/* Album and media actions */
function createAlbum() {
  setModal(`<div class="modal-head"><div><span class="eyebrow">MEDIA LIBRARY</span><h2>Tambah album</h2><p>Buat album foto atau video baru.</p></div><button class="modal-close" data-action="close-modal">×</button></div>
  <div class="modal-body vault-form"><label>Nama album</label><input id="albumName" maxlength="80" placeholder="Contoh: Liburan 2026"><label>Jenis album</label><select id="albumType"><option value="image">Foto</option><option value="video">Video</option></select><label class="check-row"><input type="checkbox" id="albumPrivate"> Jadikan album pribadi (terenkripsi)</label><p class="vault-security-note">Album pribadi memerlukan PIN/password/pola. Media dienkripsi di perangkat sebelum diunggah.</p><p id="albumMessage" class="form-message"></p></div>
  <div class="modal-foot"><span></span><div><button class="secondary-button liquid" data-action="close-modal">Batal</button><button class="primary-button liquid" data-action="save-album">Buat album</button></div></div>`, "vault-dialog");
}
async function saveAlbum() {
  const name = $("#albumName")?.value.trim();
  const mediaType = $("#albumType")?.value || "image";
  const isPrivate = $("#albumPrivate")?.checked || false;
  if (!name) return $("#albumMessage").textContent = "Nama album wajib diisi.";
  if (isPrivate && (!state.privateKey || !state.privateUnlocked)) {
    clearModal(); await requireVault();
    return toast("Buka atau buat kunci ruang pribadi, lalu buat album pribadi kembali.", "error");
  }
  const { data, error } = await state.supabase.from("albums").insert({ owner_id: state.user.id, name, media_type: mediaType, is_pinned: false, is_encrypted: isPrivate }).select().single();
  if (error) return $("#albumMessage").textContent = error.message;
  state.albums.push(data); clearModal(); state.currentAlbum = data; state.galleryMode = "albums"; state.privateGallery = Boolean(data.is_encrypted); await loadPhotoDays(); renderGallery(); toast("Album berhasil dibuat.");
}
async function renameAlbum(id) {
  const album = state.albums.find((item) => item.id === id); if (!album) return;
  const name = prompt("Nama album baru:", album.name);
  if (name === null || !name.trim()) return;
  const { data, error } = await state.supabase.from("albums").update({ name: name.trim() }).eq("id", id).select().single();
  if (error) return toast(error.message, "error");
  Object.assign(album, data); renderGallery(); toast("Nama album diperbarui.");
}
async function updateAlbumState(id, changes, message) {
  const { error } = await state.supabase.from("albums").update(changes).eq("id", id);
  if (error) return toast(error.message, "error");
  const album = state.albums.find((item) => item.id === id); if (album) Object.assign(album, changes);
  if (changes.deleted_at) await state.supabase.from("photos").update({ deleted_at: changes.deleted_at }).eq("album_id", id).is("deleted_at", null);
  if (changes.deleted_at === null) await state.supabase.from("photos").update({ deleted_at: null }).eq("album_id", id);
  if (typeof changes.is_archived === "boolean") await state.supabase.from("photos").update({ is_archived: changes.is_archived }).eq("album_id", id).is("deleted_at", null);
  await loadAllMedia(); await loadAlbums(); await loadPhotoDays(); renderGallery(); toast(message);
}
async function trashAlbum(id) {
  const ok = await confirmDialog("Pindahkan album ke sampah?", "Album dan seluruh foto/video di dalamnya akan dipindahkan ke sampah selama 30 hari.", "Pindahkan ke sampah");
  if (!ok) return;
  await updateAlbumState(id, { deleted_at: new Date().toISOString(), is_archived: false }, "Album dipindahkan ke sampah.");
}
async function archiveAlbum(id) { await updateAlbumState(id, { is_archived: true }, "Album diarsipkan."); }
async function restoreAlbum(id) { await updateAlbumState(id, { deleted_at: null, is_archived: false }, "Album dipulihkan."); }
async function toggleAlbumPin(id) {
  const album = state.albums.find((item) => item.id === id); if (!album) return;
  await updateAlbumState(id, { is_pinned: !album.is_pinned }, album.is_pinned ? "Album dilepas dari pinned." : "Album disematkan.");
}
async function archiveMedia(id) {
  if ($(".lightbox-card")) clearModal();
  const { error } = await state.supabase.from("photos").update({ is_archived: true }).eq("id", id);
  if (error) return toast(error.message, "error");
  await loadAllMedia();
  if (state.galleryDay && state.activeView === "gallery") await loadDayPhotos(true); else await loadPhotoDays();
  if (state.activeView === "archive" || state.activeView === "trash") renderNotes();
  toast("Media dipindahkan ke arsip.");
}
async function trashMedia(id) {
  if ($(".lightbox-card")) clearModal();
  const { error } = await state.supabase.from("photos").update({ deleted_at: new Date().toISOString(), is_archived: false }).eq("id", id);
  if (error) return toast(error.message, "error");
  await loadAllMedia();
  if (state.galleryDay && state.activeView === "gallery") await loadDayPhotos(true); else await loadPhotoDays();
  if (state.activeView === "archive" || state.activeView === "trash") renderNotes();
  toast("Media dipindahkan ke sampah.");
}
async function restoreMedia(id) {
  const { error } = await state.supabase.from("photos").update({ deleted_at: null, is_archived: false }).eq("id", id);
  if (error) return toast(error.message, "error");
  await loadAllMedia(); await loadPhotoDays(); renderNotes(); toast("Media dipulihkan.");
}
async function archiveDay(dayKey) {
  let query = state.supabase.from("photos").update({ is_archived: true }).eq("day_key", dayKey).is("deleted_at", null);
  if (state.currentAlbum?.id) query = query.eq("album_id", state.currentAlbum.id);
  if (state.dayPinnedOnly) query = query.eq("is_pinned", true);
  const { error } = await query;
  if (error) return toast(error.message, "error");
  state.galleryDay = null; await loadAllMedia(); await loadPhotoDays();
  if (state.galleryReturnView === "pinned") { state.galleryReturnView = null; state.dayPinnedOnly = false; switchView("pinned"); } else renderGallery();
  toast("Semua media pada tanggal ini diarsipkan.");
}
async function trashDay(dayKey) {
  const ok = await confirmDialog("Hapus satu tumpukan?", `Semua foto/video tanggal ${dateShort(dayKey)} akan masuk ke sampah.`, "Pindahkan ke sampah");
  if (!ok) return;
  let query = state.supabase.from("photos").update({ deleted_at: new Date().toISOString(), is_archived: false }).eq("day_key", dayKey).is("deleted_at", null);
  if (state.currentAlbum?.id) query = query.eq("album_id", state.currentAlbum.id);
  if (state.dayPinnedOnly) query = query.eq("is_pinned", true);
  const { error } = await query;
  if (error) return toast(error.message, "error");
  state.galleryDay = null; await loadAllMedia(); await loadPhotoDays();
  if (state.galleryReturnView === "pinned") { state.galleryReturnView = null; state.dayPinnedOnly = false; switchView("pinned"); } else renderGallery();
  toast("Tumpukan dipindahkan ke sampah.");
}
async function setNoteById(id, changes, message) {
  const { data, error } = await state.supabase.from("notes").update(changes).eq("id", id).select().single();
  if (error) return toast(error.message, "error");
  const index = state.notes.findIndex((note) => note.id === id); if (index >= 0) state.notes[index] = data; else state.notes.unshift(data);
  renderNotes(); toast(message);
}
async function encryptAlbum(id) {
  let album = state.albums.find((item) => item.id === id); if (!album) return;
  if (album.is_encrypted) return toast("Album ini sudah dienkripsi.");
  if (!state.privateKey || !state.privateUnlocked) { await requireVault(); return toast("Buka ruang pribadi, lalu ulangi aksi Enkripsi."); }
  const ok = await confirmDialog("Enkripsi album?", "Semua file pada album ini akan dienkripsi di browser. Bila kunci dan jawaban pemulihan hilang, file tidak dapat dipulihkan.", "Enkripsi album");
  if (!ok) return;
  const items = state.allMedia.filter((row) => row.album_id === id && !row.is_encrypted);
  if (!items.length) {
    await state.supabase.from("albums").update({ is_encrypted: true }).eq("id", id);
    await loadAlbums(); renderGallery(); return toast("Album ditandai sebagai album pribadi.");
  }
  const { error: lockError } = await state.supabase.from("albums").update({ is_encrypted: true }).eq("id", id);
  if (lockError) return toast(`Album belum bisa dikunci: ${lockError.message}`, "error");
  album.is_encrypted = true;
  setProgressDialog("Mengenkripsi album", `Menyiapkan ${items.length} file...`, "Enkripsi dilakukan di browser sebelum file dipindahkan.");
  let done = 0;
  try {
    for (const item of items) {
      const { data, error } = await state.supabase.storage.from(v223PhotoBucket(item)).createSignedUrl(item.object_path, 300);
      if (error) throw error;
      const response = await fetch(data.signedUrl); if (!response.ok) throw new Error(`Tidak dapat membaca ${item.file_name}`);
      const encryptedBlob = await encryptBlob(await response.blob());
      const newPath = `${state.user.id}/private/${id}/${crypto.randomUUID()}.enc`;
      const { error: uploadError } = await state.supabase.storage.from("cloud-media").upload(newPath, encryptedBlob, { contentType: "application/octet-stream", upsert: false });
      if (uploadError) throw uploadError;
      const { error: updateError } = await state.supabase.from("photos").update({ object_path: newPath, bucket_id: "cloud-media", is_encrypted: true }).eq("id", item.id);
      if (updateError) { await state.supabase.storage.from("cloud-media").remove([newPath]); throw updateError; }
      await state.supabase.storage.from(v223PhotoBucket(item)).remove([item.object_path]);
      done += 1; updateProgressDialog(Math.round(done/items.length*96), "Mengenkripsi album", `${done} dari ${items.length} file terenkripsi.`);
    }
    await state.supabase.from("albums").update({ is_encrypted: true }).eq("id", id);
    await loadAlbums(); await loadAllMedia(); await loadPhotoDays();
    updateProgressDialog(100, "Enkripsi berhasil", `${done} file sudah dienkripsi.`, true);
    toast("Album berhasil dienkripsi.");
  } catch (error) {
    await loadAlbums(); await loadAllMedia(); await loadPhotoDays();
    state.privateGallery = true; state.currentAlbum = null; state.galleryMode = "private";
    showPrivateVault();
    updateProgressDialog(100, "Enkripsi belum selesai", `${done} file sudah dipindahkan ke format terenkripsi. Album tetap dikunci di ruang pribadi. ${error.message || "Periksa koneksi lalu coba lagi."}`, false, true);
  }
}

function openUploadPicker() { $("#photoInput")?.click(); }
uploadPhotos = async function(files) {
  const allowed = (file) => file.type.startsWith("image/") || file.type.startsWith("video/");
  const selected = [...files].filter(allowed);
  if (state.privateGallery && !state.currentAlbum) return toast("Buka salah satu album pribadi atau buat album pribadi terlebih dahulu.", "error");
  if (state.currentAlbum?.is_encrypted && (!state.privateUnlocked || !state.privateKey)) { await requireVault(); return; }
  if (!selected.length) return toast("Pilih file foto atau video yang didukung.", "error");
  const unsupported = files.length - selected.length;
  if (unsupported) toast(`${unsupported} file bukan foto/video dan dilewati.`, "error");
  const tooLarge = selected.filter((file) => file.size > 100 * 1024 * 1024);
  if (tooLarge.length) return toast(`${tooLarge.length} file melebihi batas 100 MB per file.`, "error");
  if (state.uploadBusy) return;
  if (state.currentAlbum?.is_encrypted && (!state.privateKey || !state.privateUnlocked)) return requireVault();
  state.uploadBusy = true;
  const queued = [...selected]; let uploaded = 0; let failed = 0;
  await ensureDefaultAlbums(); await loadAlbums();
  setProgressDialog("Mengunggah media", `Menyiapkan ${selected.length} file...`, "Foto dan video akan masuk ke album sesuai jenisnya.");
  try {
    while (queued.length) {
      const file = queued.shift();
      const mediaType = file.type.startsWith("video/") ? "video" : "image";
      let album = state.currentAlbum;
      if (!album || album.media_type !== mediaType) album = state.albums.find((item) => item.name === (mediaType === "video" ? "Video" : "Foto") && item.media_type === mediaType && !item.is_archived && !item.deleted_at);
      if (!album) throw new Error(`Album ${mediaType} belum tersedia.`);
      const now = new Date(file.lastModified || Date.now());
      let takenAt = now;
      if (mediaType === "image") {
        try {
          const exifr = await import("https://cdn.jsdelivr.net/npm/exifr@7.1.3/+esm");
          const metadata = await exifr.parse(file, ["DateTimeOriginal", "CreateDate"]);
          const date = metadata?.DateTimeOriginal || metadata?.CreateDate;
          if (date && !Number.isNaN(new Date(date).getTime())) takenAt = new Date(date);
        } catch (_) { /* use file modified date */ }
      }
      const dayKey = dateKeyFromDate(takenAt);
      let blob = file; let encrypted = false;
      if (album.is_encrypted) { blob = await encryptBlob(file); encrypted = true; }
      const path = encrypted ? `${state.user.id}/private/${album.id}/${crypto.randomUUID()}.enc` : `${state.user.id}/media/${album.id}/${dayKey.slice(0,7)}/${crypto.randomUUID()}_${safeFileName(file.name)}`;
      const { error: uploadError } = await state.supabase.storage.from("cloud-media").upload(path, blob, { cacheControl: "3600", upsert: false, contentType: encrypted ? "application/octet-stream" : file.type });
      if (uploadError) { failed += 1; console.error(uploadError); continue; }
      const { error: rowError } = await state.supabase.from("photos").insert({ owner_id: state.user.id, album_id: album.id, object_path: path, bucket_id: "cloud-media", file_name: file.name, mime_type: file.type, media_type: mediaType, size_bytes: file.size, taken_at: takenAt.toISOString(), day_key: dayKey, is_encrypted: encrypted });
      if (rowError) { await state.supabase.storage.from("cloud-media").remove([path]); failed += 1; console.error(rowError); }
      else uploaded += 1;
      updateProgressDialog(5 + Math.round(((uploaded + failed) / selected.length) * 90), "Mengunggah media", `${uploaded + failed} dari ${selected.length} file diproses · ${uploaded} berhasil.`);
    }
    await loadAllMedia(); await loadAlbums(); await loadPhotoDays();
    updateProgressDialog(100, failed ? "Unggah selesai dengan catatan" : "Unggah berhasil", `${uploaded} berhasil${failed ? ` · ${failed} gagal` : ""}.`, !failed, Boolean(failed));
    if (!failed) toast(`${uploaded} file berhasil ditambahkan.`);
  } catch (error) { updateProgressDialog(100, "Unggah gagal", error.message || "Terjadi kesalahan.", false, true); }
  finally { state.uploadBusy = false; }
}
openLightbox = function(id) {
  state.lightboxId = id;
  const item = state.dayPhotos.find((row) => row.id === id) || state.allMedia.find((row) => row.id === id);
  if (!item) return;
  renderLightbox();
}
renderLightbox = function() {
  const collection = state.dayPhotos.length ? state.dayPhotos : state.allMedia;
  const index = collection.findIndex((row) => row.id === state.lightboxId);
  if (index < 0) return;
  const item = collection[index];
  const media = item.media_type === "video" ? `<video class="lightbox-video" src="${escapeHTML(item.signedUrl || "")}" controls playsinline></video>` : `<img src="${escapeHTML(item.signedUrl || "")}" alt="${escapeHTML(item.file_name)}">`;
  setModal(`<div class="modal-head"><div><h2>${escapeHTML(item.file_name)}</h2><p>${escapeHTML(dateLabel(item.day_key))} · ${escapeHTML(formatTime(item.taken_at))} · ${humanSize(item.size_bytes)}</p></div><button class="modal-close lightbox-back" data-action="close-modal" aria-label="Kembali ke galeri" title="Kembali ke galeri">${iconMarkup("chevronLeft")}</button></div>
    <div class="lightbox-image-wrap">${media}<button class="lightbox-nav prev" data-action="lightbox-prev" aria-label="Sebelumnya">‹</button><button class="lightbox-nav next" data-action="lightbox-next" aria-label="Berikutnya">›</button></div>
    <div class="modal-foot"><span class="lightbox-index">${index + 1} / ${collection.length}</span><div><button class="secondary-button liquid" data-action="download-one" data-id="${escapeHTML(item.id)}">${iconMarkup("download")} Unduh</button><button class="secondary-button liquid" data-action="archive-media" data-id="${escapeHTML(item.id)}">${iconMarkup("archive")} Arsip</button><button class="secondary-button liquid" data-action="trash-media" data-id="${escapeHTML(item.id)}">${iconMarkup("trash")} Hapus</button></div></div>`, "lightbox-card");
  hydrateIcons($("#modalRoot"));
}
downloadOnePhoto = async function(id) {
  const item = state.dayPhotos.find((row) => row.id === id) || state.allMedia.find((row) => row.id === id);
  if (!item) return;
  const { data, error } = await state.supabase.storage.from(v223PhotoBucket(item)).createSignedUrl(item.object_path, 180, { download: item.file_name });
  if (error) return toast(error.message, "error");
  try {
    const response = await fetch(data.signedUrl); if (!response.ok) throw new Error("File tidak dapat diunduh.");
    let blob = await response.blob(); if (item.is_encrypted) blob = await decryptBlob(blob, item.mime_type);
    triggerDownload(blob, safeFileName(item.file_name));
  } catch (error) { toast(error.message || "Unduhan gagal.", "error"); }
}
deletePhoto = async function(id) { return trashMedia(id); }
async function downloadMediaSelection(selectedDays) {
  if (state.downloadBusy) return;
  state.downloadBusy = true; clearModal(); setProgressDialog("Menyiapkan file", "Mengumpulkan media pilihanmu...", "Menghubungkan ke penyimpanan pribadi.");
  try {
    let records = [];
    if (state.selectionScope === "days") {
      for (const day of selectedDays) {
        let query = state.supabase.from("photos").select("*").eq("day_key", day).is("deleted_at", null).eq("is_archived", false);
        if (state.currentAlbum?.id) query = query.eq("album_id", state.currentAlbum.id);
        if (state.dayPinnedOnly) query = query.eq("is_pinned", true);
        const { data, error } = await query.order("taken_at", { ascending: true }); if (error) throw error;
        records.push(...(data || []));
      }
    } else {
      const { data, error } = await state.supabase.from("photos").select("*").in("id", [...state.selectedPhotos]);
      if (error) throw error; records = data || [];
    }
    if (!records.length) throw new Error("Media yang dipilih tidak ditemukan.");
    const { default: JSZip } = await import("https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm");
    const zip = new JSZip(); let done = 0; const queue = [...records]; const errors = [];
    const worker = async () => {
      while (queue.length) {
        const item = queue.shift();
        try {
          const { data, error } = await state.supabase.storage.from(v223PhotoBucket(item)).createSignedUrl(item.object_path, 600);
          if (error || !data?.signedUrl) throw error || new Error("URL file tidak tersedia.");
          const response = await fetch(data.signedUrl); if (!response.ok) throw new Error(`Tidak dapat mengunduh ${item.file_name}.`);
          let blob = await response.blob(); if (item.is_encrypted) blob = await decryptBlob(blob, item.mime_type);
          const folder = zip.folder(dateShort(item.day_key));
          folder.file(`${String(done + 1).padStart(3,"0")}_${safeFileName(item.file_name)}`, blob, { binary:true, date:new Date(item.taken_at) });
        } catch (error) { errors.push(error.message || item.file_name); }
        done += 1; updateProgressDialog(5 + done / records.length * 85, "Mengunduh media", `${done} dari ${records.length} file diproses.`);
      }
    };
    await Promise.all(Array.from({length:Math.min(3,records.length)},worker));
    if (errors.length) throw new Error(`${errors.length} file gagal diunduh. ${errors[0]}`);
    updateProgressDialog(92,"Mengemas ZIP","Menyusun arsip...");
    const blob = await zip.generateAsync({type:"blob",compression:"STORE",streamFiles:true},(meta)=>updateProgressDialog(92+meta.percent*.08,"Mengemas ZIP",`Menyelesaikan ${Math.round(meta.percent)}%.`));
    triggerDownload(blob,`Cloud-in_${selectedDays?.[0] || dateKeyFromDate(new Date())}.zip`);
    updateProgressDialog(100,"Unduhan berhasil",`${records.length} file siap disimpan.`,true);
    setTimeout(()=>{clearModal();cancelSelection();},1500);
  } catch (error) { updateProgressDialog(100,"Unduhan gagal",error.message,false,true); }
  finally { state.downloadBusy = false; }
}
confirmDownloadSelection = async function() {
  const days = state.selectionScope === "days" ? [...state.selectedDays].sort() : [...new Set(state.dayPhotos.filter((item)=>state.selectedPhotos.has(item.id)).map((item)=>item.day_key))].sort();
  let recordsCount = 0;
  if (state.selectionScope === "days") recordsCount = state.photoDays.filter((day)=>state.selectedDays.has(day.day_key)).reduce((n,day)=>n+Number(day.photo_count),0);
  else recordsCount = state.selectedPhotos.size;
  if (!recordsCount) return toast("Pilih minimal satu foto/video atau tanggal.","error");
  const dates = days.length === 1 ? dateShort(days[0]) : days.map(dateShort).join(", ");
  const label = state.currentAlbum?.media_type === "video" ? "video" : "file";
  const ok = await confirmDialog("Konfirmasi unduhan",`Anda akan mengunduh ${recordsCount} ${label} pada tanggal ${dates}. File akan dikemas menjadi ZIP.`,`Unduh ${recordsCount} file`);
  if (ok) await downloadMediaSelection(days);
}
startSelection = function() {
  if (!state.currentAlbum && !state.dayPinnedOnly) return toast("Buka album terlebih dahulu untuk memilih file.");
  state.selectionMode = true; state.selectionScope = (state.galleryDay || state.dayPinnedOnly) ? "photos" : "days"; state.selectedDays.clear(); state.selectedPhotos.clear();
  document.body.classList.add("selection-mode"); renderGallery();
}
cancelSelection = function() { state.selectionMode=false;state.selectedDays.clear();state.selectedPhotos.clear();document.body.classList.remove("selection-mode");renderGallery(); }
updateSelectionBar = function() {
  const bar=$("#selectionBar");if(!bar)return;bar.classList.toggle("is-hidden",!state.selectionMode);
  let detail="0 dipilih";
  if(state.selectionMode&&state.selectionScope==="days"){const selected=state.photoDays.filter((day)=>state.selectedDays.has(day.day_key));detail=`${selected.length} hari · ${selected.reduce((n,d)=>n+Number(d.photo_count),0)} file`;}
  else if(state.selectionMode)detail=`${state.selectedPhotos.size} file dipilih`;
  $("#selectionCount").textContent=detail;
}
toggleDaySelection = function(day) { state.selectedDays.has(day)?state.selectedDays.delete(day):state.selectedDays.add(day);renderGallery(); }
togglePhotoSelection = function(id) { state.selectedPhotos.has(id)?state.selectedPhotos.delete(id):state.selectedPhotos.add(id);renderGallery(); }

/* Storage dashboard */
async function refreshStorageStats() {
  if (!state.user) return;
  let mediaRows = [], attachmentRows = [], noteInventoryRows = [];
  try {
    [mediaRows, attachmentRows, noteInventoryRows] = await Promise.all([
      fetchAllCloudRows(() => state.supabase.from("photos").select("id,file_name,mime_type,media_type,size_bytes,day_key,deleted_at,is_archived,album_id,is_pinned,is_encrypted,bucket_id,object_path,taken_at,created_at")),
      fetchAllCloudRows(() => state.supabase.from("note_attachments").select("id,file_name,mime_type,size_bytes,object_path,note_id,created_at")),
      fetchAllCloudRows(() => state.supabase.from("notes").select("id,title,body_html,is_draft,is_pinned,is_archived,deleted_at,updated_at,created_at"))
    ]);
  } catch (error) {
    console.warn("Storage inventory:", error);
    return toast("Data penyimpanan gagal dimuat lengkap. Periksa koneksi lalu coba lagi.", "error");
  }
  const previousUrls = new Map((state.allMedia || []).map((row)=>[row.id,row.signedUrl]));
  state.allMedia = mediaRows.map((row)=>({ ...row, signedUrl: previousUrls.get(row.id) || "" }));
  state.attachments = attachmentRows;
  state.storageNotesInventory = noteInventoryRows;
  const inventoryNotes = state.storageNotesInventory;
  const notesActive = inventoryNotes.filter((n)=>!n.deleted_at&&!n.is_archived);
  const notesArchived = inventoryNotes.filter((n)=>n.is_archived&&!n.deleted_at);
  const notesTrash = inventoryNotes.filter((n)=>n.deleted_at);
  const size = (items) => items.reduce((sum,item)=>sum+Number(item.size_bytes||0),0);
  const mediaActive = state.allMedia.filter((m)=>!m.deleted_at&&!m.is_archived);
  const trashMedia = state.allMedia.filter((m)=>m.deleted_at);
  const archiveMedia = state.allMedia.filter((m)=>m.is_archived&&!m.deleted_at);
  const noteIds=(items)=>new Set(items.map((note)=>note.id));
  const activeNoteIds=noteIds(notesActive), trashNoteIds=noteIds(notesTrash), archivedNoteIds=noteIds(notesArchived);
  const attachmentBytes=(ids)=>size(state.attachments.filter((file)=>ids.has(file.note_id)));
  const notesBytes = attachmentBytes(activeNoteIds) + notesActive.reduce((sum,n)=>sum+new TextEncoder().encode(`${n.title||""}${n.body_html||""}`).length,0);
  const photoBytes = size(mediaActive.filter((m)=>m.media_type!=="video"));
  const videoBytes = size(mediaActive.filter((m)=>m.media_type==="video"));
  const trashBytes = size(trashMedia)+attachmentBytes(trashNoteIds);
  const archiveBytes = size(archiveMedia)+attachmentBytes(archivedNoteIds);
  const used = photoBytes+videoBytes+notesBytes+trashBytes+archiveBytes;
  state.storageStats={photoBytes,videoBytes,notesBytes,trashBytes,archiveBytes,used,available:Math.max(0,state.storageQuotaBytes-used),mediaActive,trashMedia,archiveMedia};
  const percent=Math.min(100,used/state.storageQuotaBytes*100);
  $("#storageBar").style.width=`${percent}%`;
  $("#storageLabel").textContent=`${percent.toFixed(1)}%`;
  $("#storageSummary").textContent=`${humanSize(used)} dari ${humanSize(state.storageQuotaBytes)} digunakan`;
  if(state.activeView==="storage")renderStorage();
}
function renderStorage() {
  const stats=state.storageStats;if(!stats)return;
  const pct=(value)=>Math.max(0,Math.min(100,value/state.storageQuotaBytes*100));
  const segments=[['Foto',stats.photoBytes,'photo'],['Video',stats.videoBytes,'video'],['Catatan',stats.notesBytes,'notes'],['Arsip',stats.archiveBytes,'archive'],['Sampah',stats.trashBytes,'trash'],['Tersedia',stats.available,'available']];
  const used=stats.used;const quota=state.storageQuotaBytes;
  const stack=segments.map(([,bytes,cls])=>`<span class="storage-segment ${cls}" style="width:${pct(bytes)}%"></span>`).join("");
  const legend=segments.map(([label,bytes,cls])=>`<div class="storage-legend-row"><i class="storage-dot ${cls}"></i><span>${label}</span><strong>${humanSize(bytes)}</strong></div>`).join("");
  const largest=[...stats.mediaActive].filter((item)=>!item.is_encrypted || state.privateUnlocked).sort((a,b)=>Number(b.size_bytes)-Number(a.size_bytes)).slice(0,5);
  const suggestions=largest.length?largest.map((item)=>`<div class="suggestion-row"><span class="suggestion-icon">${iconMarkup(item.media_type==="video"?"video":"image")}</span><div><strong>${escapeHTML(item.file_name)}</strong><small>${humanSize(item.size_bytes)} · ${escapeHTML(dateShort(item.day_key))}</small></div><button class="secondary-button liquid" data-action="storage-trash-media" data-id="${escapeHTML(item.id)}">Pindahkan ke sampah</button></div>`).join(""):`<p class="muted-copy">Belum ada file besar yang perlu dirapikan.</p>`;
  $("#storageContent").innerHTML=`<div class="storage-overview-grid"><article class="storage-summary-card glass-panel"><span class="eyebrow">RUANG TERPAKAI</span><div class="storage-total"><strong>${humanSize(used)}</strong><span>dari ${humanSize(quota)}</span></div><div class="storage-meter">${stack}</div><p>${pct(used).toFixed(1)}% kapasitas tampilan telah digunakan.</p><div class="storage-legend">${legend}</div></article><article class="storage-summary-card glass-panel"><span class="eyebrow">RUANG TERSEDIA</span><strong class="available-value">${humanSize(stats.available)}</strong><p>Ruang tersisa berdasarkan kapasitas yang kamu atur.</p><button class="secondary-button liquid" data-view="settings">Atur kapasitas</button><p class="storage-footnote">Kuota ini adalah batas tampilan Cloud-in. Kuota paket Supabase tidak dapat dibaca otomatis dari publishable key.</p></article></div><article class="storage-advisor glass-panel"><div class="advisor-head"><div><span class="eyebrow">SMART CLEANUP</span><h2>Saran penghematan ruang</h2><p>Analisis lokal mengurutkan file berdasarkan ukuran, tanpa mengirim isi file ke layanan AI.</p></div><span class="advisor-badge">${iconMarkup("sparkles")} Analisis otomatis</span></div><div class="suggestion-list">${suggestions}</div></article><article class="storage-cleanup glass-panel"><div><span class="eyebrow">KEBERSIHAN CLOUD</span><h2>Sampah otomatis dibersihkan setelah 30 hari</h2><p>Cloud-in menjalankan jadwal harian melalui Vercel Cron. Item yang berada di sampah selama 30 hari akan dihapus permanen beserta objek storage.</p></div><button class="secondary-button liquid" data-view="trash">Buka sampah</button></article>`;
  hydrateIcons($("#storageContent"));
}

/* Settings */
function applyDeviceMode(mode) {
  state.deviceMode=mode;localStorage.setItem("cloudin-device",mode);
  const shell=$("#appShell");["auto","mobile","tablet","desktop"].forEach((name)=>shell.classList.toggle(`device-${name}`,name===mode));
  $$("[data-device-mode]").forEach((node)=>node.classList.toggle("is-selected",node.dataset.deviceMode===mode));
}
function renderSettings() {
  const vaultLabel=state.vaultSettings?"Keamanan telah dibuat":"Belum ada kunci pribadi";
  const connection= navigator.onLine ? "Terhubung ke internet" : "Perangkat sedang offline";
  $("#settingsContent").innerHTML=`<div class="settings-grid"><section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("sun")}<div><strong>Tampilan</strong><small>Tema dan tata letak perangkat</small></div></div><div class="settings-row"><span>Mode warna</span><div class="segmented-filter"><button data-theme-choice="light" class="${state.localTheme==="light"?"is-selected":""}">Terang</button><button data-theme-choice="dark" class="${state.localTheme==="dark"?"is-selected":""}">Gelap</button></div></div><div class="settings-row"><span>Pratinjau perangkat</span><select id="deviceModeSelect"><option value="auto">Otomatis</option><option value="mobile">Mobile</option><option value="tablet">Tablet</option><option value="desktop">Desktop</option></select></div></section>
  <section class="settings-card glass-panel" id="languageSettingsCard"><div class="settings-card-title">${iconMarkup("globe")}<div><strong>Bahasa / Language</strong><small>Bahasa seluruh antarmuka aplikasi</small></div></div><div class="settings-row"><span>Bahasa aplikasi</span><select id="languageSelect"><option value="id">Bahasa Indonesia</option><option value="en">English</option></select></div><p class="settings-help">Preferensi bahasa disimpan di perangkat ini.</p></section>
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("lock")}<div><strong>Keamanan pribadi</strong><small>PIN, password, pola, dan pemulihan</small></div></div><div class="settings-row"><span>${vaultLabel}</span><span class="connection-state ${state.vaultSettings?"good":"warning"}">${state.vaultSettings?"Aktif":"Belum dibuat"}</span></div><p class="settings-help">${state.vaultSettings?`Jenis kunci: ${escapeHTML(state.vaultSettings.credential_mode)}. File pribadi dienkripsi di browser dengan AES-GCM.`:"Buat keamanan sekali saja. Pertanyaan keamanan digunakan untuk memulihkan kunci."}</p><button class="secondary-button liquid" data-action="settings-vault">${state.vaultSettings?"Buka ruang pribadi":"Buat PIN / password / pola"}</button></section>
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("wallet")}<div><strong>Pengaturan keuangan</strong><small>Kategori, anggaran, target tabungan, dan dompet</small></div></div><p class="settings-help">Kelola preferensi pencatatan uang, kategori transaksi, batas anggaran, dan rencana tabungan dari satu tempat.</p><button class="secondary-button liquid" data-action="settings-finance">Buka pengaturan keuangan</button></section>
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("cloud")}<div><strong>Kapasitas penyimpanan</strong><small>Atur kapasitas yang ditampilkan pada dashboard</small></div></div><div class="settings-row"><span>Kapasitas tampilan</span><select id="quotaSelect"><option value="1073741824">1 GB</option><option value="2147483648">2 GB</option><option value="5368709120">5 GB</option><option value="10737418240">10 GB</option><option value="21474836480">20 GB</option></select></div><p class="settings-help">Pilih sesuai kuota paket Supabase. Nilai ini hanya untuk visualisasi kapasitas, bukan pengunci upload di sisi Supabase.</p></section>
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("refresh")}<div><strong>Koneksi database</strong><small>Periksa koneksi Cloud-in ke Supabase</small></div></div><div class="settings-row"><span>Status koneksi</span><span id="databaseStatus" class="connection-state">Belum diperiksa</span></div><button class="secondary-button liquid" data-action="test-connection">Tes koneksi</button><p class="settings-help">${connection}</p></section>
  <section class="settings-card glass-panel account-card"><div class="settings-card-title">${iconMarkup("logout")}<div><strong>Akun</strong><small>${escapeHTML(state.user?.email||"Admin")}</small></div></div><p class="settings-help">Logout hanya mengakhiri sesi pada perangkat ini. Data cloud tetap tersimpan dan tidak akan dihapus.</p><button class="secondary-button liquid" data-action="settings-logout">Logout</button></section>
  <section class="settings-card danger-card"><div class="settings-card-title">${iconMarkup("trash")}<div><strong>Danger Zone</strong><small>Penghapusan permanen</small></div></div><p class="settings-help">Hapus seluruh catatan, lampiran, album, foto, video, arsip, sampah, dan pengaturan ruang pribadi milik akun ini.</p><button class="danger-button liquid" data-action="delete-all-data">Hapus semua data</button></section></div>`;
  $("#deviceModeSelect").value=state.deviceMode;
  $("#quotaSelect").value=String(state.storageQuotaBytes);
  const languageSelect=$("#languageSelect");if(languageSelect)languageSelect.value=state.language||localStorage.getItem("cloudin-language")||"id";
  hydrateIcons($("#settingsContent"));
}
async function testDatabaseConnection() {
  const status=$("#databaseStatus");if(status){status.textContent="Memeriksa...";status.className="connection-state warning";}
  const {error}=await state.supabase.from("notes").select("id",{head:true,count:"exact"});
  if(status){status.textContent=error?"Terputus / bermasalah":"Terhubung";status.className=`connection-state ${error?"danger":"good"}`;}
  if(error)toast(`Tes database gagal: ${error.message}`,"error");else toast("Koneksi database berjalan normal.");
}
async function deleteAllCloudData() {
  const first=await confirmDialog("Hapus seluruh data?","Semua catatan, media, album, Vault, data keuangan, riwayat, dan data aplikasi akan dihapus permanen. Backup cloud yang tersimpan di Pusat Backup tetap dipertahankan.","Lanjutkan");
  if(!first)return;
  const second=await confirmDialog("Konfirmasi terakhir","Penghapusan tidak dapat dibatalkan. Semua data aplikasi selain file dan riwayat Backup cloud akan dihapus.","Ya, hapus semuanya");
  if(!second)return;
  setProgressDialog("Menghapus data Cloud-in","Mengumpulkan file...","Backup yang tersimpan pada Pusat Backup tidak akan disentuh.");
  try{
    const uid=state.user.id;
    const [media,attachments,categories]=await Promise.all([
      state.supabase.from("photos").select("object_path,bucket_id").eq("owner_id",uid),
      state.supabase.from("note_attachments").select("object_path").eq("owner_id",uid),
      state.supabase.from("finance_categories").select("icon").eq("owner_id",uid)
    ]);
    if(media.error)throw media.error;if(attachments.error)throw attachments.error;
    if(categories.error&&!/does not exist|schema cache/i.test(categories.error.message))throw categories.error;
    setProgressStage(0,`${(media.data||[]).length} media, ${(attachments.data||[]).length} lampiran, dan referensi ikon terdata.`,8);
    const buckets=new Map();
    for(const row of media.data||[]){if(!row.object_path)continue;for(const bucket of v223PhotoBucketCandidates(row)){if(!buckets.has(bucket))buckets.set(bucket,[]);buckets.get(bucket).push(row.object_path);}}
    for(const row of attachments.data||[]){if(row.object_path){if(!buckets.has("note-attachments"))buckets.set("note-attachments",[]);buckets.get("note-attachments").push(row.object_path);}}
    for(const row of categories.data||[]){if(String(row.icon||"").startsWith("custom:")){const path=row.icon.slice(7);if(path){if(!buckets.has("finance-category-icons"))buckets.set("finance-category-icons",[]);buckets.get("finance-category-icons").push(path);}}}
    const totalObjects=[...buckets.values()].reduce((n,paths)=>n+new Set(paths).size,0);setProgressStage(1,`Menghapus ${totalObjects} objek dari ${buckets.size} bucket Storage...`,12);
    let removedObjects=0;for(const [bucket,paths] of buckets){const unique=[...new Set(paths)];for(let i=0;i<unique.length;i+=100){const batch=unique.slice(i,i+100);const {error}=await state.supabase.storage.from(bucket).remove(batch);if(error)throw new Error(`Gagal menghapus Storage ${bucket}: ${error.message}`);removedObjects+=batch.length;updateProgressDialog(12+Math.round((removedObjects/Math.max(1,totalObjects))*38),'Menghapus file Storage',`${removedObjects}/${totalObjects} objek berhasil diproses · ${bucket}.`,false);}}
    setProgressStage(2,'File Storage selesai. Menghapus record aplikasi dari tabel terkait...',52);
    // Child tables first. cloudin_backups and the cloud-backups bucket are intentionally excluded.
    const tables=["note_versions","note_attachments","finance_recurring_runs","finance_liabilities","finance_recurring_rules","finance_transactions","finance_budgets","finance_goals","finance_categories","finance_wallets","photos","albums","notes","private_vault_settings","cloudin_activity_logs","cloudin_devices"];
    let removedTables=0;for(const table of tables){const {error}=await state.supabase.from(table).delete().eq("owner_id",uid);if(error&&!/does not exist|schema cache/i.test(error.message))throw new Error(`Gagal menghapus ${table}: ${error.message}`);removedTables++;updateProgressDialog(52+Math.round((removedTables/tables.length)*25),'Menghapus metadata aplikasi',`${removedTables}/${tables.length} tabel selesai · ${table}.`,false);}
    setProgressStage(3,'Seluruh tabel aplikasi selesai. Membersihkan database offline dan preferensi lokal...',79);
    // Local offline content is also application data; retain only the cloud backup bucket/records.
    try{const db=await v22OpenOfflineDB();const stores=[...db.objectStoreNames];await new Promise((resolve,reject)=>{const tx=db.transaction(stores,"readwrite");stores.forEach(name=>tx.objectStore(name).clear());tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Pembersihan data lokal dibatalkan."));});db.close();}catch(error){console.warn("Offline cache clear:",error);}
    // Clear app-specific preferences/device identifiers but retain login session and backup provenance.
    const keepLocal=new Set(['cloudin-last-backup-version','cloudin-last-restored-app-version','cloudin-last-restored-at']);
    for(const key of Object.keys(localStorage)){if((key.startsWith('cloudin-')||key==='aura-theme')&&!keepLocal.has(key))localStorage.removeItem(key);}
    state.notes=[];state.allMedia=[];state.albums=[];state.financeTransactions=[];state.financeWallets=[];state.financeCategoryRows=[];state.v20RecurringRules=[];state.v20Liabilities=[];
    state.privateKey=null;state.privateUnlocked=false;state.vaultSettings=null;state.currentAlbum=null;state.privateGallery=false;state.galleryDay=null;state.dayPhotos=[];state.photoDays=[];
    setProgressStage(4,'Cache lokal dan preferensi dibersihkan. Menyiapkan ulang album sistem serta memuat data kosong...',91);
    await ensureDefaultAlbums();await Promise.all([loadNotes(),loadAlbums(),loadAllMedia(),loadPhotoDays(),loadFinanceData(),refreshStorageStats()]);
    updateProgressDialog(100,"Data berhasil dihapus","Data aplikasi telah dibersihkan. Backup cloud tetap tersimpan di Pusat Backup.",true);toast("Data aplikasi berhasil dihapus. Backup cloud tetap aman.");
  }catch(error){updateProgressDialog(100,"Penghapusan gagal",error.message||"Terjadi kesalahan.",false,true);}
}
async function purgeExpiredTrashClient() {
  // Safety net for old deployments; daily deletion itself is handled by the Vercel Cron API.
  const expired=new Date(Date.now()-30*86400000).toISOString();
  const {data,error}=await state.supabase.from("photos").select("id,object_path,bucket_id").eq("is_encrypted",false).lt("deleted_at",expired).limit(150);
  if(error||!data?.length)return;
  const grouped=new Map();for(const row of data){const bucket=v223PhotoBucket(row);if(!grouped.has(bucket))grouped.set(bucket,[]);grouped.get(bucket).push(row);}
  for(const [bucket,rows] of grouped){await state.supabase.storage.from(bucket).remove(rows.map((row)=>row.object_path));await state.supabase.from("photos").delete().in("id",rows.map((row)=>row.id));}
}

/* Menus */
function closeContextMenu(immediate = false) {
  state.contextMenuOpen = false;
  state.contextMenuAnchor = null;
  const root = $("#contextMenuRoot");
  const menu = root?.firstElementChild;
  if (!root || !menu) { if (root) root.innerHTML = ""; return; }
  if (immediate || menu.classList.contains("is-closing")) { root.innerHTML = ""; return; }
  menu.classList.add("is-closing");
  window.setTimeout(() => { if (root.firstElementChild === menu) root.innerHTML = ""; }, 190);
}
function createContextMenu(title, entries, anchor) {
  const root = $("#contextMenuRoot");
  if (!root || !entries?.length) return;
  if (state.contextMenuOpen && state.contextMenuAnchor === anchor && root.firstElementChild) return;
  closeContextMenu(true);
  const menu = document.createElement("div");
  menu.className = "context-menu glass-panel";
  menu.setAttribute("role", "menu");
  menu.innerHTML = `<div class="context-menu-title">${escapeHTML(title)}</div>${entries.map((entry) => `<button class="context-menu-item ${entry.danger ? "is-danger" : ""}" type="button" role="menuitem" data-action="${escapeHTML(entry.action || "")}" ${entry.id ? `data-id="${escapeHTML(entry.id)}"` : ""} ${entry.view ? `data-view="${escapeHTML(entry.view)}"` : ""} ${entry.pinned ? `data-pinned="1"` : ""}>${iconMarkup(entry.icon || "file")}<span>${escapeHTML(entry.label)}</span></button>`).join("")}`;
  root.append(menu);
  hydrateIcons(menu);
  state.contextMenuOpen = true;
  state.contextMenuAnchor = anchor || null;
  const rect = anchor?.getBoundingClientRect?.();
  const menuRect = menu.getBoundingClientRect();
  const x = Math.min(window.innerWidth - menuRect.width - 12, Math.max(12, rect ? rect.right - menuRect.width : window.innerWidth - menuRect.width - 16));
  const y = rect ? Math.min(window.innerHeight - menuRect.height - 12, Math.max(12, rect.top - menuRect.height - 9)) : window.innerHeight - menuRect.height - 90;
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  if (rect) {
    const originX = Math.max(8, Math.min(menuRect.width - 8, rect.left + rect.width / 2 - x));
    const originY = Math.max(8, Math.min(menuRect.height - 8, rect.top + rect.height / 2 - y));
    menu.style.setProperty("--morph-origin-x", `${originX}px`);
    menu.style.setProperty("--morph-origin-y", `${originY}px`);
  }
}

function menuEntriesFor(menuKey, target) {
  if(menuKey==="menu")return [
    {label:"Dashboard",view:"dashboard",icon:"home"},{label:"Catatan",view:"notes",icon:"note"},{label:"Foto / video",view:"gallery",icon:"gallery"},{label:"Keuangan",view:"finance",icon:"wallet"},{label:"Asisten AI",view:"assistant",icon:"sparkles"}
  ];
  if(menuKey==="dashboard")return [
    {label:"Catatan",view:"notes",icon:"note"},{label:"Foto / video",view:"gallery",icon:"gallery"},{label:"Keuangan",view:"finance",icon:"wallet"},{label:"Asisten AI",view:"assistant",icon:"sparkles"}
  ];
  if(menuKey==="finance")return [
    {label:"+ Pemasukan",action:"finance-add-income",icon:"arrowDownLeft"},{label:"+ Pengeluaran",action:"finance-add-expense",icon:"arrowUpRight"},{label:"Riwayat transaksi",action:"finance-open-transactions",icon:"list"},{label:"Pengaturan keuangan",action:"finance-open-settings",icon:"settings"}
  ];
  if(menuKey==="assistant")return [
    {label:"Reset chat",action:"assistant-reset",icon:"refresh",danger:true}
  ];
  if(menuKey==="notes")return [
    {label:"Catatan baru",action:"new-note",icon:"plus"},{label:"Draf",view:"drafts",icon:"note"},{label:"Pinned catatan",view:"pinned-notes",icon:"pin"},{label:"Arsip",view:"archive",icon:"archive"},{label:"Sampah",view:"trash",icon:"trash"}
  ];
  if(menuKey==="pinned")return [
    {label:"Semua yang pinned",view:"pinned",icon:"pin"},{label:"Pinned catatan",view:"pinned-notes",icon:"note"},{label:"Pinned foto",view:"pinned-media",icon:"gallery"},{label:"Pinned album",action:"pinned-albums",icon:"folderPlus"}
  ];
  if(menuKey==="create")return [
    {label:"Catatan baru",action:"new-note",icon:"note"},{label:"Foto / video",action:"upload-photos",icon:"upload"},{label:"Album baru",action:"create-album",icon:"folderPlus"}
  ];
  if(menuKey==="gallery")return [
    {label:"Tambah foto / video",action:"upload-photos",icon:"upload"},{label:"Pinned album",action:"pinned-albums",icon:"pin"},{label:"Arsip",view:"archive",icon:"archive"},{label:"Sampah",view:"trash",icon:"trash"},{label:"Pribadi",action:"private-vault",icon:"lock"}
  ];
  if(menuKey==="storage")return [
    {label:"Buka penyimpanan",view:"storage",icon:"cloud"},{label:"Perbarui statistik",action:"refresh-storage",icon:"refresh"}
  ];
  if(menuKey==="archive")return [{label:"Lihat semua arsip",view:"archive",icon:"archive"},{label:"Buka galeri",view:"gallery",icon:"gallery"}];
  if(menuKey==="trash")return [{label:"Lihat sampah",view:"trash",icon:"trash"},{label:"Penyimpanan",view:"storage",icon:"cloud"}];
  if(menuKey==="settings")return [{label:"Pengaturan",view:"settings",icon:"settings"},{label:"Logout",action:"settings-logout",icon:"logout",danger:true}];
  return [
    {label:"Arsip",view:"archive",icon:"archive"},{label:"Sampah",view:"trash",icon:"trash"},{label:"Penyimpanan",view:"storage",icon:"cloud"},
    {label:"Enkripsi / Ruang pribadi",action:"private-vault",icon:"lock"},{label:"Pengaturan keuangan",action:"finance-open-settings",icon:"settings"},
    {label:"Bahasa / Language",action:"open-language-settings",icon:"globe"},{label:"Pengaturan aplikasi",view:"settings",icon:"settings"},{label:"Logout",action:"settings-logout",icon:"logout",danger:true}
  ];
}
function openNavigationMenu(element) {
  const key=element.dataset.menu||"more";
  const title={menu:"Menu",dashboard:"Dashboard",notes:"Menu catatan",pinned:"Menu pinned",create:"Tambah baru",gallery:"Foto & video",finance:"Menu keuangan",assistant:"Menu Asisten AI",storage:"Penyimpanan",settings:"Pengaturan",more:"Lainnya",archive:"Arsip",trash:"Sampah"}[key]||"Menu";
  createContextMenu(title,menuEntriesFor(key,element),element);
}
function openCardContextMenu(type,id,element) {
  let entries=[];let title="Pilihan";
  if(type==="note"){
    const note=state.notes.find((row)=>row.id===id);if(!note)return;
    title="Aksi catatan";
    entries=note.deleted_at
      ? [{label:"Pulihkan catatan",action:"context-note-restore",icon:"refresh",id},{label:"Hapus permanen",action:"context-note-permanent",icon:"trash",id,danger:true}]
      : note.is_archived
        ? [{label:"Kembalikan dari arsip",action:"context-note-unarchive",icon:"refresh",id},{label:"Pindahkan ke sampah",action:"context-note-trash",icon:"trash",id,danger:true}]
        : [{label:"Jadikan draf",action:"context-note-draft",icon:"note",id},{label:note.is_pinned?"Lepas pinned":"Pinned",action:"context-note-pin",icon:"pin",id},{label:"Arsip",action:"context-note-archive",icon:"archive",id},{label:"Hapus",action:"context-note-trash",icon:"trash",id,danger:true}];
  } else if(type==="media"){
    const media=state.allMedia.find((row)=>row.id===id);title="Aksi media";
    entries=media?.deleted_at
      ? [{label:"Pulihkan",action:"context-media-restore",icon:"refresh",id},{label:"Hapus permanen",action:"context-media-permanent",icon:"trash",id,danger:true}]
      : media?.is_archived
        ? [{label:"Detail",action:"context-media-detail",icon:"file",id},{label:"Pulihkan dari arsip",action:"context-media-unarchive",icon:"refresh",id},{label:"Hapus permanen",action:"context-media-permanent",icon:"trash",id,danger:true}]
        : [{label:"Detail",action:"context-media-detail",icon:"file",id},{label:media?.is_pinned?"Lepas pinned":"Pinned",action:"context-media-pin",icon:"pin",id},{label:"Tambahkan ke enkripsi / jadikan pribadi",action:"context-media-encrypt",icon:"lock",id},{label:"Arsip",action:"context-media-archive",icon:"archive",id},{label:"Hapus",action:"context-media-trash",icon:"trash",id,danger:true}];
  } else if(type==="day"){
    title="Tumpukan media";entries=[{label:element?.dataset.pinned?"Lepas pinned dari tumpukan":"Pinned semua media",action:"context-day-pin",icon:"pin",id,pinned:Boolean(element?.dataset.pinned)},{label:"Tambahkan tumpukan ke enkripsi",action:"context-day-encrypt",icon:"lock",id},{label:"Arsipkan semua media",action:"context-day-archive",icon:"archive",id},{label:"Hapus semua media",action:"context-day-trash",icon:"trash",id,danger:true}];
  } else if(type==="album"){
    const album=state.albums.find((row)=>row.id===id);title="Kelola album";
    entries=album?.is_system
      ? [{label:album.is_pinned?"Lepas pinned":"Pinned",action:"context-album-pin",icon:"pin",id}]
      : album?.deleted_at
        ? [{label:"Pulihkan album",action:"context-album-restore",icon:"refresh",id},{label:"Hapus permanen",action:"context-album-permanent",icon:"trash",id,danger:true}]
        : album?.is_archived
          ? [{label:"Ubah nama",action:"context-album-rename",icon:"file",id},{label:"Kembalikan dari arsip",action:"context-album-unarchive",icon:"refresh",id},{label:"Hapus album",action:"context-album-trash",icon:"trash",id,danger:true}]
          : [{label:"Ubah nama",action:"context-album-rename",icon:"file",id},{label:album?.is_pinned?"Lepas pinned":"Pinned",action:"context-album-pin",icon:"pin",id},{label:"Arsip",action:"context-album-archive",icon:"archive",id},{label:album?.is_encrypted?"Sudah terenkripsi":"Enkripsi",action:"context-album-encrypt",icon:"lock",id},{label:"Hapus album",action:"context-album-trash",icon:"trash",id,danger:true}];
  }
  createContextMenu(title,entries,element);
}
toggleMoreMenu = function() { if(state.contextMenuOpen){closeContextMenu();return;}openNavigationMenu($("[data-menu='more']")||$(".dock-btn[data-action='toggle-more']")); }
cancelMoreMenu = function() { closeContextMenu(); }
function openCreateMenu(element) { openNavigationMenu(element||$("[data-menu='create']")); }

/* Click actions that are new in Cloud-in. The original note-editor handlers remain active. */
const CLOUDIN_ACTIONS = new Set([
  "open-create-menu","topbar-add","topbar-toggle-selection","gallery-album-back","create-private-album","create-album","save-album","refresh-storage","settings-vault","test-connection","settings-logout","delete-all-data","save-vault-setup","vault-unlock","vault-forgot","vault-recover","pattern-dot","private-vault","pinned-albums","pinned-album-open","storage-trash-media","context-note-draft","context-note-pin","context-note-archive","context-note-unarchive","context-note-trash","context-note-restore","context-note-permanent","context-media-detail","context-media-archive","context-media-pin","context-media-unarchive","context-media-restore","context-day-pin","context-media-trash","context-media-permanent","context-day-archive","context-day-trash","context-album-rename","context-album-pin","context-album-archive","context-album-unarchive","context-album-restore","context-album-encrypt","context-album-trash","context-album-permanent","archive-media","trash-media","restore-media"
]);
[
  "refresh-storage","settings-vault","settings-logout","settings-finance","delete-all-data","test-connection","toggle-primary-menu","finance-add-income","finance-add-expense","finance-open-transactions","finance-open-settings","open-language-settings",
  "context-note-restore","context-media-pin","context-media-unarchive","context-media-restore","context-day-pin",
  "context-stack-restore","context-stack-trash","context-stack-permanent","context-album-restore"
].forEach((action)=>CLOUDIN_ACTIONS.add(action));

async function handleCloudInAction(action,id,element,event) {
  switch(action){
    case "toggle-primary-menu": if(state.contextMenuOpen){closeContextMenu();}else{openNavigationMenu(element);} break;
    case "finance-add-income":
    case "finance-add-expense": switchView("finance",false); await loadFinanceData(); renderFinance(); financeTransactionModal(action==="finance-add-income"?"income":"expense"); break;
    case "finance-open-transactions": switchView("finance",false); await loadFinanceData(); state.financePage="transactions"; state.financePageStack=["dashboard"]; renderFinance(); break;
    case "finance-open-settings":
    case "settings-finance": switchView("finance",false); await loadFinanceData(); state.financePage="settings"; state.financePageStack=["dashboard"]; renderFinance(); break;
    case "open-language-settings": switchView("settings"); setTimeout(()=>{const card=$("#languageSettingsCard");card?.scrollIntoView({behavior:"smooth",block:"center"});$("#languageSelect")?.focus();},120); break;
    case "open-create-menu":openCreateMenu(element);break;
    case "topbar-add":openTopbarAddMenu(element);break;
    case "topbar-toggle-selection":toggleTopbarSelection();break;
    case "gallery-album-back":await returnToAlbumLibrary();break;
    case "create-private-album":createPrivateAlbum();break;
    case "create-album":createAlbum();break;
    case "save-album":await saveAlbum();break;
    case "refresh-storage":await refreshStorageStats();toast("Statistik penyimpanan diperbarui.");break;
    case "settings-vault":await requireVault();break;
    case "test-connection":await testDatabaseConnection();break;
    case "settings-logout":await logout();break;
    case "delete-all-data":await deleteAllCloudData();break;
    case "save-vault-setup":{
      const mode=$("#vaultMode")?.value||"pin";const credential=credentialForMode(mode);const question=$("#vaultQuestion")?.value.trim()||"";const answer=$("#vaultRecoveryAnswer")?.value||"";
      if(mode==="pattern"&&state.patternInput.length<4)return $("#vaultMessage").textContent="Pilih minimal 4 titik untuk pola.";
      if(mode==="pin"&&!/^\d{6,12}$/.test(credential))return $("#vaultMessage").textContent="PIN harus 6–12 angka.";
      if(mode==="password"&&credential.length<8)return $("#vaultMessage").textContent="Password minimal 8 karakter.";
      if(!question||answer.trim().length<3)return $("#vaultMessage").textContent="Isi pertanyaan dan jawaban pemulihan.";
      try{await createVaultSetup(mode,credential,question,answer);clearModal();await completeVaultAuthentication();toast("Keamanan ruang pribadi berhasil dibuat.");}catch(error){$("#vaultMessage").textContent=error.message||"Gagal menyimpan keamanan.";}break;
    }
    case "vault-unlock":{
      const mode=state.vaultSettings.credential_mode;const credential=credentialForMode(mode);
      if(mode==="pattern"&&state.patternInput.length<4)return $("#vaultMessage").textContent="Masukkan pola minimal 4 titik.";
      if(!credential)return $("#vaultMessage").textContent="Masukkan kunci keamanan.";
      try{await unlockVault(credential);clearModal();await completeVaultAuthentication();toast("Ruang pribadi berhasil dibuka.");}catch(_){$("#vaultMessage").textContent="Kunci tidak cocok. Coba lagi atau gunakan pemulihan.";}break;
    }
    case "vault-forgot":openVaultRecoveryModal();break;
    case "vault-recover":{
      const answer=$("#vaultRecoveryInput")?.value||"";const mode=$("#vaultRecoveryMode")?.value||"pin";const credential=mode==="pattern"?`pattern:${state.patternInput.join("-")}`:$("#vaultNewCredential")?.value||"";
      if(mode==="pin"&&!/^\d{6,12}$/.test(credential))return $("#vaultMessage").textContent="PIN baru harus 6–12 angka.";
      if(mode==="password"&&credential.length<8)return $("#vaultMessage").textContent="Password baru minimal 8 karakter.";
      if(mode==="pattern"&&state.patternInput.length<4)return $("#vaultMessage").textContent="Pola baru minimal 4 titik.";
      try{
        const key=await unlockVaultRecovery(answer);const main=await wrapVaultKey(await crypto.subtle.exportKey("raw",key),credential);
        const {error}=await state.supabase.from("private_vault_settings").update({credential_mode:mode,key_salt:main.salt,key_iv:main.iv,wrapped_key:main.wrapped}).eq("owner_id",state.user.id);
        if(error)throw error;state.privateKey=key;state.privateUnlocked=true;await loadVaultSettings();clearModal();await completeVaultAuthentication();toast("Kunci baru berhasil disimpan.");
      }catch(error){$("#vaultMessage").textContent=error.message.includes("decrypt")?"Jawaban pemulihan tidak cocok.":error.message;}break;
    }
    case "pattern-dot":{
      const n=Number(element.dataset.index);if(!state.patternInput.includes(n))state.patternInput.push(n);
      element.classList.add("is-selected");const caption=$("#patternCaption");if(caption)caption.textContent=`${state.patternInput.length} titik dipilih`;
      const mode=$("#vaultMode")?.value||$("#vaultRecoveryMode")?.value||state.vaultSettings?.credential_mode;
      break;
    }
    case "private-vault":await requireVault();break;
    case "pinned-albums":if(state.privateGallery){state.privateKey=null;state.privateUnlocked=false;state.privateObjectUrls.forEach((url)=>URL.revokeObjectURL(url));state.privateObjectUrls.clear();}state.privateGallery=false;state.currentAlbum=null;state.galleryMode="pinned-albums";switchView("gallery");renderGallery();break;
    case "storage-trash-media":await trashMedia(id);await refreshStorageStats();break;
    case "context-note-draft":await setNoteById(id,{is_draft:true},"Catatan dipindahkan ke draf.");break;
    case "context-note-pin":{const note=state.notes.find((row)=>row.id===id);if(note)await setNoteById(id,{is_pinned:!note.is_pinned},note.is_pinned?"Pinned dilepas.":"Catatan disematkan.");break;}
    case "context-note-archive":await setNoteById(id,{is_archived:true},"Catatan diarsipkan.");break;
    case "context-note-unarchive":await setNoteById(id,{is_archived:false},"Catatan dikembalikan.");break;
    case "context-note-trash":await setNoteById(id,{deleted_at:new Date().toISOString(),is_archived:false},"Catatan dipindahkan ke sampah.");break;
    case "context-note-restore":await setNoteById(id,{deleted_at:null,is_archived:false},"Catatan dipulihkan.");break;
    case "context-note-permanent":{const ok=await confirmDialog("Hapus catatan permanen?","Catatan dan lampirannya akan dihapus permanen.","Hapus permanen");if(ok){const {data:files}=await state.supabase.from("note_attachments").select("object_path").eq("note_id",id);if(files?.length)await state.supabase.storage.from("note-attachments").remove(files.map((file)=>file.object_path));const {error}=await state.supabase.from("notes").delete().eq("id",id);if(error)toast(error.message,"error");else{await loadNotes();await refreshStorageStats();toast("Catatan dihapus permanen.");}}break;}
    case "context-media-detail":state.dayPhotos=state.allMedia.filter((item)=>item.day_key===state.allMedia.find((m)=>m.id===id)?.day_key);await attachSignedUrls(state.dayPhotos,true);openLightbox(id);break;
    case "context-media-archive":await archiveMedia(id);break;
    case "context-media-pin":{const item=state.allMedia.find((row)=>row.id===id);if(item){const {error}=await state.supabase.from("photos").update({is_pinned:!item.is_pinned}).eq("id",id);if(error)toast(error.message,"error");else{await loadAllMedia();if(state.galleryDay&&state.activeView==="gallery")await loadDayPhotos(true);else renderNotes();toast(item.is_pinned?"Pinned dilepas.":"Media disematkan.");}}break;}
    case "context-media-unarchive":await state.supabase.from("photos").update({is_archived:false}).eq("id",id);await loadAllMedia();await loadPhotoDays();renderNotes();break;
    case "context-media-restore":await restoreMedia(id);break;
    case "context-media-trash":await trashMedia(id);break;
    case "context-media-permanent":{const item=state.allMedia.find((row)=>row.id===id);const ok=await confirmDialog("Hapus file permanen?","File tidak akan bisa dipulihkan setelah dihapus.","Hapus permanen");if(ok&&item){await state.supabase.storage.from(v223PhotoBucket(item)).remove([item.object_path]);const {error}=await state.supabase.from("photos").delete().eq("id",id);if(error)toast(error.message,"error");else{await loadAllMedia();await renderNotes();toast("File dihapus permanen.");}}break;}
    case "context-day-pin":{let query=state.supabase.from("photos").update({is_pinned:!Boolean(element?.dataset.pinned)}).eq("day_key",id).is("deleted_at",null);if(state.currentAlbum?.id)query=query.eq("album_id",state.currentAlbum.id);if(state.dayPinnedOnly)query=query.eq("is_pinned",true);const {error}=await query;if(error)toast(error.message,"error");else{await loadAllMedia();if(state.galleryDay&&state.activeView==="gallery")await loadDayPhotos(true);else renderNotes();toast("Status pinned tumpukan diperbarui.");}break;}
    case "context-day-archive":await archiveDay(id);break;
    case "context-day-trash":await trashDay(id);break;
    case "context-album-rename":await renameAlbum(id);break;
    case "context-album-pin":await toggleAlbumPin(id);break;
    case "context-album-archive":await archiveAlbum(id);break;
    case "context-album-unarchive":await updateAlbumState(id,{is_archived:false},"Album dikembalikan.");break;
    case "context-album-restore":await restoreAlbum(id);break;
    case "context-album-encrypt":await encryptAlbum(id);break;
    case "context-album-trash":await trashAlbum(id);break;
    case "context-album-permanent":{const ok=await confirmDialog("Hapus album permanen?","Album dan semua file di dalamnya akan dihapus permanen.","Hapus permanen");if(ok){const rows=state.allMedia.filter((item)=>item.album_id===id);for(const row of rows)await state.supabase.storage.from(v223PhotoBucket(row)).remove([row.object_path]);await state.supabase.from("photos").delete().eq("album_id",id);await state.supabase.from("albums").delete().eq("id",id);await loadAlbums();await loadAllMedia();renderGallery();toast("Album dihapus permanen.");}break;}
    case "archive-media":await archiveMedia(id);break;
    case "trash-media":await trashMedia(id);break;
    case "restore-media":await restoreMedia(id);break;
  }
}

/* Override install messaging and old upload dialog behavior. */
openUploadDialog = function() { openUploadPicker(); }

/* Unified long-press controller. Pointer hold and native contextmenu share one idempotent menu opener. */
let cloudinLiquidElement = null;
const CLOUDIN_HOLD_DELAY = 470;
function clearCloudinPress() {
  const press = state.pressInteraction;
  if (press?.timer) clearTimeout(press.timer);
  if (cloudinLiquidElement) {
    cloudinLiquidElement.classList.remove("is-pressed", "cloudin-press-surface");
    cloudinLiquidElement.style.transform = "";
    cloudinLiquidElement = null;
  }
  state.pressInteraction = null;
  clearDockLiquidIndicatorV192();
}
document.addEventListener("pointerdown", (event) => {
  clearCloudinPress();
  const target = event.target.closest("[data-menu], [data-context-type]");
  const liquid = event.target.closest(".liquid, select, .segmented-filter button, button, a[href], [role='button'], [data-action], [data-view], [data-menu], [data-context-type], .note-card, .day-card, .photo-card, .album-card, .finance-quick-action, .finance-transaction-row, .finance-wallet-row, .storage-ai-file");
  if (liquid) {
    cloudinLiquidElement = liquid;
    const rect = liquid.getBoundingClientRect();
    liquid.style.setProperty("--press-x", `${event.clientX - rect.left}px`);
    liquid.style.setProperty("--press-y", `${event.clientY - rect.top}px`);
    liquid.classList.add("is-pressed", "cloudin-press-surface");
  }
  if (!target || event.button !== 0) return;
  const press = {
    target, pointerId: event.pointerId, pointerType: event.pointerType,
    startX: event.clientX, startY: event.clientY, long: false, drag: false,
    timer: null, lastMenu: target.dataset.menu || ""
  };
  press.timer = window.setTimeout(() => {
    if (state.pressInteraction !== press) return;
    press.long = true;
    state.longPressFired = true;
    state.suppressClickTarget = target;
    state.suppressClickUntil = Date.now() + 1100;
    state.suppressNativeContextUntil = Date.now() + 1300;
    if (target.closest(".mobile-dock")) moveDockLiquidIndicatorV192(target, true);
    openUnifiedPressMenu(target);
  }, CLOUDIN_HOLD_DELAY);
  state.pressInteraction = press;
}, { passive: true });
function ensureDockLiquidIndicatorV192() {
  const dock = $(".mobile-dock");
  if (!dock) return null;
  let indicator = dock.querySelector(".dock-liquid-indicator");
  if (!indicator) {
    indicator = document.createElement("span");
    indicator.className = "dock-liquid-indicator";
    indicator.setAttribute("aria-hidden", "true");
    dock.prepend(indicator);
  }
  return { dock, indicator };
}
function moveDockLiquidIndicatorV192(target, visible = true) {
  const parts = ensureDockLiquidIndicatorV192();
  if (!parts || !target) return;
  const dockRect = parts.dock.getBoundingClientRect();
  const rect = target.getBoundingClientRect();
  parts.indicator.style.width = `${rect.width}px`;
  parts.indicator.style.height = `${rect.height}px`;
  parts.indicator.style.transform = `translate3d(${rect.left-dockRect.left}px,${rect.top-dockRect.top}px,0)`;
  parts.indicator.classList.toggle("is-visible", visible);
  parts.dock.classList.toggle("is-dragging", visible);
}
function clearDockLiquidIndicatorV192() {
  const parts = ensureDockLiquidIndicatorV192();
  if (!parts) return;
  parts.indicator.classList.remove("is-visible");
  parts.dock.classList.remove("is-dragging");
  parts.dock.querySelectorAll(".is-drag-target").forEach((node)=>node.classList.remove("is-drag-target"));
}
document.addEventListener("pointermove", (event) => {
  const press = state.pressInteraction;
  if (!press || press.pointerId !== event.pointerId) return;
  const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
  if (distance > 14 && !press.long) {
    if (press.timer) clearTimeout(press.timer);
    press.timer = null;
    return;
  }
  // Match the v1.8.3 gesture contract: only a held navigation item can become
  // a swipe-navigation session. Holding a media/note card must never hijack a
  // finger that later passes over the dock.
  if (!press.long || !press.target.dataset.menu || distance <= 14) return;

  press.drag = true;
  const over = document.elementFromPoint(event.clientX, event.clientY)?.closest(
    ".mobile-dock [data-menu], #sidebar .nav-link[data-menu], #contextMenuRoot .context-menu-item[data-view]"
  );
  if (!over) return;

  if (over.closest(".mobile-dock")) moveDockLiquidIndicatorV192(over, true);
  else clearDockLiquidIndicatorV192();
  document.querySelectorAll(".mobile-dock .is-drag-target, #sidebar .is-drag-target, #contextMenuRoot .is-drag-target").forEach((node)=>{
    if (node !== over) node.classList.remove("is-drag-target");
  });
  over.classList.add("is-drag-target");

  const view = over.dataset.view;
  const menuKey = over.dataset.menu;
  const key = view ? `view:${view}` : menuKey ? `menu:${menuKey}` : "";
  if (!key || key === press.lastMenu) return;
  press.lastMenu = key;

  if (view) {
    if (state.activeView !== view) switchView(view);
    if (over.closest("#contextMenuRoot")) closeContextMenu();
  } else if (menuKey) {
    // Menu, Create and More are valid swipe destinations too. Their liquid
    // popovers are opened once per target and remain attached to that target.
    if (!state.contextMenuOpen || state.contextMenuAnchor !== over) openNavigationMenu(over);
  }
}, { passive: true });
function releaseCloudinPress(event) {
  const press = state.pressInteraction;
  if (press && event?.pointerId !== undefined && press.pointerId !== event.pointerId) return;
  if (press?.long) {
    state.suppressClickTarget = press.target;
    state.suppressClickUntil = Date.now() + 900;
    state.suppressNativeContextUntil = Date.now() + 1200;
  }
  state.ignoreClickUntil = 0; // do not block taps on the newly opened menu
  clearCloudinPress();
}
document.addEventListener("pointerup", releaseCloudinPress, { passive: true });
document.addEventListener("pointercancel", releaseCloudinPress, { passive: true });
document.addEventListener("click", (event) => {
  if (state.suppressClickTarget && Date.now() < state.suppressClickUntil &&
      !event.target.closest("#contextMenuRoot") &&
      (event.target === state.suppressClickTarget || state.suppressClickTarget.contains(event.target))) {
    event.preventDefault();
    event.stopImmediatePropagation();
    state.suppressClickTarget = null;
    state.suppressClickUntil = 0;
  }
}, true);
function openUnifiedPressMenu(target) {
  if (!target) return;
  // A pointer long-press and the browser contextmenu event may arrive for the
  // same physical gesture. Treat them as one request and keep one menu anchor.
  if (state.contextMenuOpen && state.contextMenuAnchor === target && $("#contextMenuRoot")?.firstElementChild) return;
  if (target.dataset.menu) openNavigationMenu(target);
  else if (target.dataset.contextType) openCardContextMenu(target.dataset.contextType, target.dataset.contextId, target);
}
document.addEventListener("contextmenu", (event) => {
  const target = event.target.closest("[data-menu], [data-context-type]");
  if (!target) return;
  // Always prevent the native context menu on Cloud-in interactive surfaces.
  // On mobile this event can race the hold timer; the shared opener is idempotent.
  event.preventDefault();
  event.stopImmediatePropagation();
  state.suppressClickTarget = target;
  state.suppressClickUntil = Date.now() + 900;
  state.suppressNativeContextUntil = Date.now() + 1300;
  // If the browser contextmenu event beats the JS hold timer, promote the
  // active pointer session to a long press so drag-to-navigate still works.
  const press = state.pressInteraction;
  if (press?.target === target) {
    if (press.timer) clearTimeout(press.timer);
    press.timer = null;
    press.long = true;
    state.longPressFired = true;
  }
  openUnifiedPressMenu(target);
}, true);

/* Add small, consistent SVG symbols for menu entries that use legacy names. */
CLOUDIN_ICONS.chevronDown='<path d="m6 9 6 6 6-6"/>';
CLOUDIN_ICONS.chevronLeft='<path d="m15 18-6-6 6-6"/>';
CLOUDIN_ICONS.sparkles='<path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3ZM19 16l.8 2.2L22 19l-2.2.10L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>';
CLOUDIN_ICONS.mail='<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>';
CLOUDIN_ICONS.eye='<path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>';
CLOUDIN_ICONS.arrowUpRight='<path d="M7 17 17 7M7 7h10v10"/>';
CLOUDIN_ICONS.paperclip='<path d="m8 12.5 6.6-6.6a3.2 3.2 0 0 1 4.5 4.5l-8.3 8.3a5 5 0 0 1-7.1-7.1l8.1-8.1"/>';
CLOUDIN_ICONS.quote='<path d="M10 11H5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-6a7 7 0 0 0-7-7m17 7h-5a2 2 0 0 0-2 2v4a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-6a7 7 0 0 0-7-7"/>';
CLOUDIN_ICONS.wallet='<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 9h18M16 14h2"/><path d="M6 6V4h12v2"/>';
CLOUDIN_ICONS.arrowDownLeft='<path d="M7 7 17 17M17 7v10H7"/>';
CLOUDIN_ICONS.repeat='<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>';
CLOUDIN_ICONS.chart='<path d="M4 19V5m0 14h17M8 15l3-4 3 2 5-7"/>';
CLOUDIN_ICONS.arrowUp='<path d="M12 19V5m-6 6 6-6 6 6"/>';
CLOUDIN_ICONS.globe='<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>';

// Hydrate dynamic icon tags after the application DOM is ready.
hydrateIcons();

// Convert a vertical mouse wheel into sideways movement only while the topbar is horizontally scrollable.
const topbarViewport = document.getElementById('topbarActionsViewport');
topbarViewport?.addEventListener('wheel', event => {
  if (topbarViewport.scrollWidth <= topbarViewport.clientWidth + 2) return;
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    topbarViewport.scrollLeft += event.deltaY;
    event.preventDefault();
  }
}, {passive:false});

/* ------------------------------ Unified Cloud-in event handling ------------------------------ */
document.addEventListener("submit", (event) => {
  if (event.target.id === "loginForm") login(event);
});
document.addEventListener("input", (event) => {
  if (event.target.id === "notesSearch") { state.noteSearch = event.target.value; state.assistantNoteSearchResults = null; renderNotes(); }
  if (event.target.id === "galleryDateFilter") { state.galleryDateFilter = event.target.value; renderGallery(); }
});
document.addEventListener("change", (event) => {
  if (event.target.id === "noteAttachmentInput") { uploadNoteFiles([...event.target.files]); event.target.value = ""; }
  if (event.target.id === "deviceModeSelect") applyDeviceMode(event.target.value);
  if (event.target.id === "languageSelect") setCloudinLanguageV190(event.target.value);
  if (event.target.id === "quotaSelect") {
    state.storageQuotaBytes = Number(event.target.value) || 2147483648;
    localStorage.setItem("cloudin-quota", String(state.storageQuotaBytes));
    refreshStorageStats();
  }
  if (event.target.id === "photoInput") {
    const files = [...event.target.files];
    if (files.length) uploadPhotos(files);
    event.target.value = "";
  }
  if (event.target.id === "vaultMode") {
    state.patternInput = [];
    const target = $("#vaultCredentialField");
    if (target) target.innerHTML = vaultCredentialField(event.target.value);
  }
  if (event.target.id === "vaultRecoveryMode") {
    state.patternInput = [];
    const target = $("#vaultRecoveryCredential");
    if (target) target.innerHTML = event.target.value === "pattern" ? patternGridHTML() : `<input id="vaultNewCredential" type="password" placeholder="PIN / password baru">`;
  }
});
document.addEventListener("click", async (event) => {
  if (Date.now() < state.ignoreClickUntil && !event.target.closest("#contextMenuRoot")) { event.preventDefault(); event.stopImmediatePropagation(); return; }
  const layoutButton = event.target.closest("[data-note-layout]");
  if (layoutButton) {
    state.noteLayout = layoutButton.dataset.noteLayout === "list" ? "list" : "grid";
    $$('[data-note-layout]').forEach((button) => button.classList.toggle("is-selected", button.dataset.noteLayout === state.noteLayout));
    renderNotes(); return;
  }
  const pinnedFilter = event.target.closest("[data-pinned-filter]");
  if (pinnedFilter) { state.pinnedFilter = pinnedFilter.dataset.pinnedFilter; renderNotes(); return; }
  const themeChoice = event.target.closest("[data-theme-choice]");
  if (themeChoice) { setTheme(themeChoice.dataset.themeChoice); return; }
  const navButton = event.target.closest("[data-view]");
  if (navButton) {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeContextMenu();
    event.__cloudinViewHandled = true;
    switchView(navButton.dataset.view);
    return;
  }
  const commandButton = event.target.closest("[data-command]");
  if (commandButton) {
    event.preventDefault(); $("#editorContent")?.focus();
    document.execCommand(commandButton.dataset.command, false, commandButton.dataset.value || null); return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (!actionElement) {
    if (!event.target.closest("#contextMenuRoot")) closeContextMenu();
    if (event.target.matches(".modal-backdrop")) {
      if ($(".confirm-dialog")) return;
      if ($(".note-editor")) closeEditorSafely(); else clearModal();
    }
    if ((window.matchMedia("(max-width: 820px)").matches || $("#appShell")?.classList.contains("device-mobile")) && !event.target.closest("#sidebar, [data-action='toggle-sidebar']")) $("#sidebar")?.classList.remove("is-open");
    return;
  }
  const action = actionElement.dataset.action;
  const id = actionElement.dataset.id;
  if (CLOUDIN_ACTIONS.has(action)) {
    event.preventDefault(); event.stopImmediatePropagation(); closeContextMenu();
    await handleCloudInAction(action, id, actionElement, event); return;
  }
  if (action === "upload-photos") { event.preventDefault(); openUploadPicker(); return; }
  if (action === "open-media-record") {
    const item = state.allMedia.find((row)=>row.id===id); if(!item)return;
    state.dayPhotos = state.allMedia.filter((row)=>row.day_key===item.day_key);
    await attachSignedUrls(state.dayPhotos,true); openLightbox(id); return;
  }
  if (action === "open-album") {
    const album = state.albums.find((row) => row.id === id); if (!album) return;
    if (album.is_encrypted && (!state.privateUnlocked || !state.privateKey)) { await requireVault(); return; }
    state.galleryRootMode = state.privateGallery ? "private" : (state.galleryMode || "albums");
    state.currentAlbum = album; state.privateGallery = Boolean(album.is_encrypted); state.galleryMode = "albums"; state.galleryDay = null; state.dayPinnedOnly = false; state.galleryDateFilter = "";
    await loadPhotoDays(); return;
  }
  if (action === "open-day") {
    if (state.selectionMode) toggleDaySelection(actionElement.dataset.day);
    else {
      if (state.activeView === "pinned") { state.galleryReturnView = "pinned"; state.currentAlbum = null; state.privateGallery = false; state.galleryMode = "albums"; switchView("gallery", false); }
      else state.galleryReturnView = null;
      state.dayPinnedOnly = Boolean(actionElement.dataset.pinned);
      await openGalleryDay(actionElement.dataset.day);
    }
    return;
  }
  if (action === "toggle-day") { event.stopPropagation(); toggleDaySelection(actionElement.dataset.day); return; }
  if (action === "open-photo") { if (state.selectionMode) togglePhotoSelection(id); else openLightbox(id); return; }
  if (action === "toggle-photo") { event.stopPropagation(); togglePhotoSelection(id); return; }
  switch (action) {
    case "toggle-theme": toggleTheme(); break;
    case "toggle-password": { const input = $("#loginPassword"); input.type = input.type === "password" ? "text" : "password"; break; }
    case "forgot-password": forgotPassword(); break;
    case "save-new-password": saveNewPassword(); break;
    case "logout": await logout(); break;
    case "toggle-sidebar": $("#sidebar").classList.toggle("is-open"); break;
    case "new-note": createNote(); break;
    case "open-note": openEditor(id); break;
    case "close-editor": await closeEditorSafely(); break;
    case "save-draft": await closeEditorSafely(); break;
    case "save-note": await saveNote(true); break;
    case "attach-note": $("#noteAttachmentInput")?.click(); break;
    case "remove-note-attachment": removeNoteAttachment(id); break;
    case "download-note-attachment": downloadNoteAttachment(id); break;
    case "toggle-note-pin": updateNoteFlag("is_pinned", !state.editor?.is_pinned); break;
    case "archive-note": await archiveCurrentNote(); break;
    case "unarchive-note": await unarchiveCurrentNote(); break;
    case "trash-note": await trashCurrentNote(); break;
    case "restore-note": await restoreCurrentNote(); break;
    case "sort-notes": state.notesSort = state.notesSort === "newest" ? "oldest" : "newest"; actionElement.querySelector("span:last-child")?.replaceChildren(document.createTextNode(state.notesSort === "newest" ? "Terbaru" : "Terlama")); renderNotes(); break;
    case "choose-photos": openUploadPicker(); break;
    case "upload-selected": { const files = [...($("#uploadDialogInput")?.files || [])]; if (files.length) uploadPhotos(files); break; }
    case "download-start": startSelection(); break;
    case "toggle-gallery-sort": state.gallerySort = state.gallerySort === "newest" ? "oldest" : "newest"; renderGallery(); break;
    case "clear-date": state.galleryDateFilter = ""; renderGallery(); break;
    case "gallery-back":
      state.galleryDay = null; state.dayPinnedOnly = false; state.selectionMode = false; state.selectedPhotos.clear(); document.body.classList.remove("selection-mode");
      if (state.galleryReturnView === "pinned") { state.galleryReturnView = null; switchView("pinned"); }
      else renderGallery();
      break;
    case "gallery-album-back": await returnToAlbumLibrary(); break;
    case "selection-cancel": cancelSelection(); break;
    case "selection-confirm": await confirmDownloadSelection(); break;
    case "load-more-photos": await loadDayPhotos(false); break;
    case "close-modal": clearModal(); break;
    case "confirm-ok": break;
    case "confirm-cancel": break;
    case "lightbox-prev": navigateLightbox(-1); break;
    case "lightbox-next": navigateLightbox(1); break;
    case "download-one": await downloadOnePhoto(id); break;
    case "delete-photo": await trashMedia(id); break;
    case "toggle-more": toggleMoreMenu(); break;
    case "open-create-menu": openCreateMenu(actionElement); break;
    case "install-app": installApp(); break;
  }
});
document.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches("[role='button'][data-action]")) { event.preventDefault(); event.target.click(); }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); if (state.activeView !== "gallery") $("#notesSearch")?.focus(); }
  if (event.key === "Escape") {
    if (state.contextMenuOpen) closeContextMenu();
    else if ($("#modalRoot").children.length) { if ($(".note-editor")) closeEditorSafely(); else clearModal(); }
    else if (state.selectionMode) cancelSelection();
    else $("#sidebar").classList.remove("is-open");
  }
  if (event.key === "ArrowLeft" && $(".lightbox-card")) navigateLightbox(-1);
  if (event.key === "ArrowRight" && $(".lightbox-card")) navigateLightbox(1);
});


/* ============================== CLOUD-IN v1.6 PRIVATE VAULT + BULK ACTIONS ============================== */
const renderNotesV152 = renderNotes;
const renderGalleryV152 = renderGallery;
const renderAlbumLibraryV152 = renderAlbumLibrary;
const loadPhotoDaysV152 = loadPhotoDays;
const loadDayPhotosV152 = loadDayPhotos;
const attachSignedUrlsV152 = attachSignedUrls;
const renderMixedStateV152 = renderMixedState;
const createAlbumV152 = createAlbum;
const uploadPhotosV152 = uploadPhotos;

function vaultIsOpen() { return Boolean(state.privateUnlocked && state.privateKey); }
async function encryptPrivateMetadata(metadata) {
  if (!vaultIsOpen()) throw new Error("Buka ruang pribadi terlebih dahulu.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(metadata));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, state.privateKey, plain);
  return `v1.${b64(iv)}.${b64(new Uint8Array(cipher))}`;
}
async function decryptPrivateMetadata(packed) {
  if (!packed || !vaultIsOpen() || !String(packed).startsWith("v1.")) return null;
  const [, ivText, cipherText] = String(packed).split(".");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivText) }, state.privateKey, fromB64(cipherText));
  return JSON.parse(new TextDecoder().decode(plain));
}
async function hydratePrivateMetadata(rows) {
  if (!vaultIsOpen()) return rows;
  for (const row of rows || []) {
    if (!row.is_encrypted || !row.private_metadata) continue;
    try {
      const metadata = await decryptPrivateMetadata(row.private_metadata);
      if (metadata?.file_name) row.file_name = metadata.file_name;
      if (metadata?.mime_type) row.mime_type = metadata.mime_type;
      if (metadata?.taken_at) row.taken_at = metadata.taken_at;
    } catch (error) {
      console.warn("Private metadata could not be opened:", error.message);
    }
  }
  return rows;
}

// Idempotent menus: the same press + native contextmenu event cannot create two overlays.
const createContextMenuV152 = createContextMenu;
createContextMenu = function(title, entries, anchor) {
  const root = $("#contextMenuRoot");
  if (state.contextMenuOpen && state.contextMenuAnchor === anchor && root?.firstElementChild) return;
  createContextMenuV152(title, entries, anchor);
  state.contextMenuAnchor = anchor || null;
};

// Only show the new Vault action on ordinary, non-archived items.
openCardContextMenu = function(type, id, element) {
  if (type === "media") {
    const media = state.allMedia.find((row) => row.id === id);
    if (!media) return;
    if (media.is_encrypted) {
      // Private items stay inside the Vault. Do not expose actions that move
      // them to the ordinary Archive/Trash, where they would become hidden.
      createContextMenu("Media pribadi", [{label:"Detail",action:"context-media-detail",icon:"file",id}], element);
      return;
    }
    const entries = media.deleted_at
      ? [{label:"Pulihkan",action:"context-media-restore",icon:"refresh",id},{label:"Hapus permanen",action:"context-media-permanent",icon:"trash",id,danger:true}]
      : media.is_archived
        ? [{label:"Detail",action:"context-media-detail",icon:"file",id},{label:"Pulihkan dari arsip",action:"context-media-unarchive",icon:"refresh",id},{label:"Hapus permanen",action:"context-media-permanent",icon:"trash",id,danger:true}]
        : [
          {label:"Detail",action:"context-media-detail",icon:"file",id},
          {label:media.is_pinned?"Lepas pinned":"Pinned",action:"context-media-pin",icon:"pin",id},
          {label:"Tambahkan ke enkripsi / jadikan pribadi",action:"context-media-encrypt",icon:"lock",id},
          {label:"Arsip",action:"context-media-archive",icon:"archive",id},
          {label:"Hapus",action:"context-media-trash",icon:"trash",id,danger:true}
        ];
    createContextMenu("Aksi media", entries, element);
    return;
  }
  if (type === "day") {
    const privateView = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted);
    if (privateView) {
      createContextMenu("Tumpukan pribadi", [{label:"Buka tumpukan",action:"open-private-day",icon:"gallery",id}], element);
      return;
    }
    const entries = [
      {label:element?.dataset.pinned?"Lepas pinned dari tumpukan":"Pinned semua media",action:"context-day-pin",icon:"pin",id,pinned:Boolean(element?.dataset.pinned)},
      {label:"Tambahkan tumpukan ke enkripsi",action:"context-day-encrypt",icon:"lock",id},
      {label:"Arsipkan semua media",action:"context-day-archive",icon:"archive",id},
      {label:"Hapus semua media",action:"context-day-trash",icon:"trash",id,danger:true}
    ];
    createContextMenu("Tumpukan media", entries, element);
    return;
  }
  if (type === "album") {
    const album = state.albums.find((row) => row.id === id);
    if (album?.is_encrypted) {
      createContextMenu("Album pribadi", [
        {label:"Ubah nama",action:"context-album-rename",icon:"file",id},
        {label:album.is_pinned?"Lepas pinned":"Pinned",action:"context-album-pin",icon:"pin",id}
      ], element);
      return;
    }
  }
  return openCardContextMenuV152(type, id, element);
};

const ensureDefaultAlbumsV152 = ensureDefaultAlbums;
ensureDefaultAlbums = async function() {
  if (state.user && state.supabase) {
    const {data,error}=await state.supabase.from("albums").select("id,name,media_type,is_system,is_encrypted").eq("owner_id",state.user.id).in("name",["Foto","Video"]);
    if (!error) {
      for (const row of data || []) {
        if (row.is_system && row.is_encrypted) {
          const privateName = `${row.name} Pribadi`;
          const {error:renameError}=await state.supabase.from("albums").update({name:privateName,is_system:false}).eq("id",row.id);
          if (renameError) console.warn("Could not separate old encrypted system album:",renameError.message);
        }
      }
    }
  }
  await ensureDefaultAlbumsV152();
};

// Query split: normal photo lists always use is_encrypted=false; Vault lists use true.
loadPhotoDays = async function() {
  if (!state.user) return;
  const albumId = state.currentAlbum?.id || null;
  const privateOnly = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted);
  const unassignedOnly = Boolean(privateOnly && !albumId);
  const { data, error } = await state.supabase.rpc("get_media_days", {
    p_album_id: albumId,
    p_private_only: privateOnly,
    p_unassigned_only: unassignedOnly
  });
  if (error) {
    console.warn("get_media_days:", error.message);
    if (state.activeView === "gallery") toast(`Filter galeri belum siap: ${error.message}. Jalankan migrasi v1.6 Cloud-in di Supabase.`, "error");
    state.photoDays = [];
    if (state.activeView === "gallery") renderGallery();
    return;
  }
  const rows = data || [];
  const paths = [...new Set(rows.flatMap((row) => row.cover_paths || []))];
  let coverRows = [];
  if (paths.length) {
    const { data: found, error: coverError } = await state.supabase.from("photos")
      .select("object_path,bucket_id,is_encrypted,mime_type,media_type,file_name,private_metadata")
      .in("object_path", paths)
      .eq("is_encrypted", privateOnly);
    if (coverError) console.warn("Cover rows:", coverError.message);
    coverRows = found || [];
    await attachSignedUrls(coverRows, privateOnly);
  }
  const byPath = new Map(coverRows.map((row) => [row.object_path, {url:row.signedUrl || "",type:row.media_type || "image"}]));
  state.photoDays = rows.map((row) => ({...row,coverUrls:(row.cover_paths || []).map((path) => byPath.get(path) || {url:"",type:"image"})}));
  const publicCount = state.allMedia.filter((item) => !item.is_encrypted && !item.deleted_at && !item.is_archived).length;
  $("#photosCount").textContent = String(publicCount);
  if (state.activeView === "gallery") renderGallery();
};

const attachSignedUrlsWithVaultMetadata = attachSignedUrls;
attachSignedUrls = async function(rows, decryptPrivate = false) {
  if (decryptPrivate) await hydratePrivateMetadata(rows);
  return attachSignedUrlsWithVaultMetadata(rows, decryptPrivate);
};

loadDayPhotos = async function(reset = false) {
  if (!state.galleryDay) return;
  if (reset) {
    state.dayPhotos = []; state.dayPage = 0;
    $("#galleryContainer").innerHTML = `<div class="loading-state"><span class="loader"></span><p>Membuka media...</p></div>`;
  }
  const privateOnly = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted);
  const from = state.dayPage * 120;
  let query = state.supabase.from("photos").select("*")
    .eq("day_key", state.galleryDay).eq("is_encrypted", privateOnly)
    .is("deleted_at", null).eq("is_archived", false)
    .order("taken_at", {ascending:false}).range(from, from + 119);
  if (state.currentAlbum?.id) query = query.eq("album_id", state.currentAlbum.id);
  else if (privateOnly) query = query.is("album_id", null);
  if (state.dayPinnedOnly) query = query.eq("is_pinned", true);
  const {data,error} = await query;
  if (error) return toast(`Media gagal dimuat: ${error.message}`, "error");
  const rows = data || [];
  await attachSignedUrls(rows, privateOnly);
  state.dayPhotos.push(...rows);
  state.dayHasMore = rows.length === 120;
  state.dayPage += 1;
  renderGallery();
};

// Open the Vault root with only encrypted albums and unassigned encrypted items.
showPrivateVault = async function() {
  if (!vaultIsOpen()) return openVaultUnlockModal();
  state.currentAlbum = null;
  state.galleryRootMode = null;
  state.galleryDay = null;
  state.dayPhotos = [];
  state.dayPinnedOnly = false;
  state.privateGallery = true;
  state.galleryMode = "private";
  await Promise.all([loadAllMedia(), loadAlbums()]);
  await loadPhotoDays();
  switchView("gallery", false);
  renderGallery();
};

// Resume the selected encryption operation only after PIN/password/pattern is valid.
async function completeVaultAuthentication() {
  const pending = state.pendingVaultAction;
  state.pendingVaultAction = null;
  if (!pending) return showPrivateVault();
  if (pending.type === "media") return moveMediaToVault(pending.id);
  if (pending.type === "day") return moveDayToVault(pending.id);
  if (pending.type === "album") return encryptAlbum(pending.id);
  return showPrivateVault();
}
async function requestVaultForAction(type, id) {
  state.pendingVaultAction = { type, id };
  await loadVaultSettings();
  if (!state.vaultSettings) openVaultSetupModal();
  else if (!vaultIsOpen()) openVaultUnlockModal();
  else await completeVaultAuthentication();
}
async function returnToAlbumLibrary() {
  const rootMode = state.galleryRootMode || (state.privateGallery ? "private" : "albums");
  state.currentAlbum = null;
  state.galleryDay = null;
  state.dayPhotos = [];
  state.dayPage = 0;
  state.dayPinnedOnly = false;
  state.galleryMode = rootMode;
  state.privateGallery = rootMode === "private";
  state.galleryRootMode = null;
  await loadPhotoDays();
  renderGallery();
}

function renderPrivateLibrary() {
  const container = $("#galleryContainer");
  const privateAlbums = state.albums.filter((album) => album.is_encrypted && !album.deleted_at && !album.is_archived);
  const looseDays = visiblePhotoDays();
  renderAlbumLibraryV152();
  const albumMarkup = privateAlbums.length ? container.innerHTML : "";
  const dayMarkup = looseDays.length ? `<section class="private-loose-media"><h2 class="content-subtitle">File pribadi</h2><div class="gallery-days">${looseDays.map(renderDayCard).join("")}</div></section>` : "";
  const albumsSection = albumMarkup ? `<section class="private-albums-section"><h2 class="content-subtitle">Album pribadi</h2>${albumMarkup}</section>` : "";
  container.innerHTML = `${albumsSection}${dayMarkup}${!albumsSection&&!dayMarkup?emptyState(iconMarkup("lock"),"Ruang pribadi masih kosong.","Tambahkan foto, video, atau album pribadi melalui tombol Tambah pada navbar.",""):""}`;
  hydrateIcons(container);
  decorateBulkCards(container);
}

renderGallery = function() {
  const privateRoot = Boolean(state.privateGallery && !state.currentAlbum && !state.galleryDay);
  if (privateRoot) {
    $("#breadcrumbTitle").textContent = "Pribadi";
    $("#galleryHeading").innerHTML = "Ruang <em>pribadi.</em>";
    $("#gallerySubheading").textContent = "Media yang dienkripsi hanya tampil di sini setelah PIN diverifikasi.";
    $("#galleryContext").textContent = "Ruang pribadi";
    $(".gallery-toolbar")?.classList.add("is-hidden");
    $(".gallery-actions [data-action='download-start']")?.classList.add("is-hidden");
    renderPrivateLibrary();
  } else {
    renderGalleryV152();
  }
  const privateMode = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted);
  $("#privateUploadButton")?.classList.toggle("is-hidden", !privateMode);
  $(".gallery-actions [data-action='upload-photos']")?.classList.toggle("is-hidden", privateMode);
  $(".gallery-actions [data-action='create-album']")?.classList.toggle("is-hidden", Boolean(state.privateGallery));
  $("#gallerySelectButton")?.classList.toggle("is-hidden", privateMode);
  decorateBulkCards($("#galleryContainer"));
  updateEntityBulkBar();
};

// Private uploads are explicit. Normal uploads are always clear files in ordinary albums.
function openPrivateUploadPicker() {
  if (!vaultIsOpen()) { requireVault(); return; }
  const input = $("#privatePhotoInput");
  if (!input) return toast("Input upload pribadi tidak tersedia.", "error");
  input.value = "";
  input.click();
}
function createPrivateAlbum() {
  if (!vaultIsOpen()) { requireVault(); return; }
  createAlbumV152();
  const checkbox = $("#albumPrivate");
  if (checkbox) { checkbox.checked = true; checkbox.disabled = true; }
  const title = $("#modalRoot h2");
  if (title) title.textContent = "Tambah album pribadi";
}
async function uploadPhotosV16(files, options = {}) {
  const selected = [...(files || [])].filter((file) => file && (file.type.startsWith("image/") || file.type.startsWith("video/")));
  const privateMode = Boolean(options.privateMode || state.currentAlbum?.is_encrypted);
  if (!selected.length) return toast("Pilih file foto atau video yang didukung.", "error");
  if (privateMode && !vaultIsOpen()) { await requireVault(); return; }
  if (state.uploadBusy) return;
  const unsupported = (files?.length || 0) - selected.length;
  if (unsupported) toast(`${unsupported} file bukan foto/video dan dilewati.`, "error");
  const tooLarge = selected.filter((file) => file.size > 100 * 1024 * 1024);
  if (tooLarge.length) return toast(`${tooLarge.length} file melebihi batas 100 MB per file.`, "error");
  if (!privateMode) { await ensureDefaultAlbums(); await loadAlbums(); }
  if (privateMode && state.currentAlbum && !state.currentAlbum.is_encrypted) return toast("Media pribadi hanya dapat dimasukkan ke ruang pribadi atau album yang sudah dienkripsi.", "error");
  if (privateMode && state.currentAlbum && selected.some((file) => (file.type.startsWith("video/") ? "video" : "image") !== state.currentAlbum.media_type)) {
    return toast(`Album ini hanya menerima ${state.currentAlbum.media_type === "video" ? "video" : "foto"}.`, "error");
  }
  state.uploadBusy = true;
  let uploaded = 0, failed = 0;
  const chartCreatedItems = [];
  const queue = [...selected];
  setProgressDialog(privateMode ? "Mengenkripsi media pribadi" : "Mengunggah media", `Menyiapkan ${selected.length} file...`, privateMode ? "File dan metadata akan dienkripsi sebelum disimpan." : "File masuk ke album Foto atau Video tanpa enkripsi Vault.");
  try {
    while (queue.length) {
      const file = queue.shift();
      const mediaType = file.type.startsWith("video/") ? "video" : "image";
      const takenAt = new Date(file.lastModified || Date.now());
      const safeTakenAt = Number.isNaN(takenAt.getTime()) ? new Date() : takenAt;
      // Vault rows expose only the date they were stored, not the original capture date.
      const storedAt = privateMode ? new Date() : safeTakenAt;
      const dayKey = dateKeyFromDate(storedAt);
      let album = privateMode ? (state.currentAlbum?.is_encrypted ? state.currentAlbum : null) : state.currentAlbum;
      if (!privateMode && (!album || album.media_type !== mediaType || album.is_encrypted || album.deleted_at || album.is_archived)) {
        album = state.albums.find((item) => item.name === (mediaType === "video" ? "Video" : "Foto") && item.media_type === mediaType && !item.is_encrypted && !item.is_archived && !item.deleted_at);
      }
      if (!privateMode && !album) throw new Error(`Album ${mediaType === "video" ? "Video" : "Foto"} belum tersedia.`);
      const encryptedBlob = privateMode ? await encryptBlob(file) : file;
      const objectId = crypto.randomUUID();
      const path = privateMode
        ? `${state.user.id}/private/${album?.id || "items"}/${objectId}.enc`
        : `${state.user.id}/media/${album.id}/${dayKey.slice(0,7)}/${objectId}_${safeFileName(file.name)}`;
      const metadata = privateMode ? await encryptPrivateMetadata({file_name:file.name,mime_type:file.type,taken_at:safeTakenAt.toISOString()}) : null;
      const {error:uploadError} = await state.supabase.storage.from("cloud-media").upload(path, encryptedBlob, {
        cacheControl:"3600",upsert:false,contentType:privateMode?"application/octet-stream":file.type
      });
      if (uploadError) { failed += 1; console.error(uploadError); continue; }
      const row = {
        id:objectId,owner_id:state.user.id,album_id:album?.id || null,object_path:path,bucket_id:"cloud-media",
        file_name:privateMode?"File pribadi":file.name,mime_type:privateMode?"application/octet-stream":file.type,
        private_metadata:metadata,media_type:mediaType,size_bytes:file.size,taken_at:storedAt.toISOString(),
        day_key:dayKey,is_encrypted:privateMode
      };
      const {error:rowError} = await state.supabase.from("photos").insert(row);
      if (rowError) { await state.supabase.storage.from("cloud-media").remove([path]); failed += 1; console.error(rowError); }
      else {
        uploaded += 1;
        chartCreatedItems.push({ type: "media", id: objectId, kind: privateMode ? "encrypted" : mediaType === "video" ? "video" : "photo", occurredAt: new Date().toISOString() });
      }
      updateProgressDialog(5 + Math.round(((uploaded + failed) / selected.length) * 90), privateMode?"Mengenkripsi media pribadi":"Mengunggah media", `${uploaded + failed} dari ${selected.length} file diproses · ${uploaded} berhasil.`);
    }
    if (chartCreatedItems.length) await v300LogCreatedItems(chartCreatedItems).catch(error => console.warn("Dashboard media event:", error));
    await Promise.all([loadAllMedia(),loadAlbums()]);
    await loadPhotoDays();
    updateProgressDialog(100,failed?"Unggah selesai dengan catatan":"Unggah berhasil",`${uploaded} berhasil${failed?` · ${failed} gagal`:""}.`,!failed,Boolean(failed));
    if (!failed) toast(privateMode?`${uploaded} file terenkripsi di ruang pribadi.`:`${uploaded} file berhasil ditambahkan.`);
  } catch (error) {
    updateProgressDialog(100,"Unggah gagal",error.message||"Terjadi kesalahan.",false,true);
  } finally { state.uploadBusy = false; }
}
uploadPhotos = uploadPhotosV16;

async function transferMediaToVault(item, {keepAlbum=false} = {}) {
  if (!vaultIsOpen()) throw new Error("Buka ruang pribadi sebelum mengenkripsi media.");
  if (item.is_encrypted) return false;
  const source = await v223CreateMediaSignedUrl(item,300);
  const sourceBucket = source.bucket || v223PhotoBucket(item);
  if (!source.signedUrl) throw source.error || new Error("Tautan file sumber tidak tersedia.");
  const response = await fetch(source.signedUrl);
  if (!response.ok) throw new Error(`Tidak dapat membaca ${item.file_name || "file"}.`);
  const originalBlob = await response.blob();
  const encryptedBlob = await encryptBlob(originalBlob);
  const metadata = await encryptPrivateMetadata({file_name:item.file_name,mime_type:item.mime_type,taken_at:item.taken_at});
  const newPath = `${state.user.id}/private/${keepAlbum && item.album_id ? item.album_id : "items"}/${crypto.randomUUID()}.enc`;
  const {error:uploadError} = await state.supabase.storage.from("cloud-media").upload(newPath,encryptedBlob,{contentType:"application/octet-stream",upsert:false});
  if (uploadError) throw uploadError;
  const storedAt = new Date();
  const patch = {
    object_path:newPath,bucket_id:"cloud-media",is_encrypted:true,
    file_name:"File pribadi",mime_type:"application/octet-stream",private_metadata:metadata,
    taken_at:storedAt.toISOString(),day_key:dateKeyFromDate(storedAt),
    album_id:keepAlbum?item.album_id:null,is_pinned:false,is_archived:false,deleted_at:null
  };
  const {error:updateError} = await state.supabase.from("photos").update(patch).eq("id",item.id);
  if (updateError) { await state.supabase.storage.from("cloud-media").remove([newPath]); throw updateError; }
  const {error:removeError} = await state.supabase.storage.from(sourceBucket).remove([item.object_path]);
  if (removeError) {
    // Do not leave a clear file orphaned if its original object could not be removed.
    const rollback = {
      object_path:item.object_path,bucket_id:sourceBucket,is_encrypted:false,
      file_name:item.file_name,mime_type:item.mime_type,private_metadata:item.private_metadata || null,
      taken_at:item.taken_at,day_key:item.day_key,album_id:item.album_id,
      is_pinned:item.is_pinned,is_archived:item.is_archived,deleted_at:item.deleted_at
    };
    const {error:rollbackError} = await state.supabase.from("photos").update(rollback).eq("id",item.id);
    const {error:discardError} = await state.supabase.storage.from("cloud-media").remove([newPath]);
    if (rollbackError || discardError) {
      console.error("Vault transfer rollback:", {rollbackError,discardError});
      throw new Error("Pembersihan file sumber gagal dan pembatalan pemindahan tidak sempurna. Jangan ulangi tindakan; periksa record serta objek Storage ini.");
    }
    throw new Error(`File sumber tidak dapat dihapus (${removeError.message}); item tetap berada di galeri biasa dan salinan terenkripsi dibatalkan.`);
  }
  Object.assign(item,patch);
  return true;
}
encryptAlbum = async function(id) {
  const album=state.albums.find((item)=>item.id===id);
  if(!album)return;
  if(album.is_encrypted)return toast("Album ini sudah menjadi album pribadi.");
  if(!vaultIsOpen()){await requestVaultForAction("album", id);return;}
  const items=state.allMedia.filter((row)=>row.album_id===id&&!row.is_encrypted&&!row.deleted_at&&!row.is_archived);
  const ok=await confirmDialog("Enkripsi album?",`Album ${album.name} dan ${items.length} file di dalamnya akan dipindahkan ke Ruang pribadi. Nama file dan tipe MIME juga dienkripsi.`,"Enkripsi album");
  if(!ok)return;
  setProgressDialog("Mengenkripsi album",`Menyiapkan ${items.length} file...`,"File dienkripsi di perangkat sebelum penyimpanan biasa dibersihkan.");
  let completed=[];let done=0;
  try{
    for(const item of items){await transferMediaToVault(item,{keepAlbum:true});completed.push(item.id);done++;updateProgressDialog(Math.round(done/Math.max(items.length,1)*92),"Mengenkripsi album",`${done} dari ${items.length} file diproses.`);}
    const {error}=await state.supabase.from("albums").update({is_encrypted:true}).eq("id",id);if(error)throw error;
    await Promise.all([loadAlbums(),loadAllMedia()]);await loadPhotoDays();
    updateProgressDialog(100,"Album berhasil dienkripsi",`${done} file sekarang hanya dapat dibuka dari Ruang pribadi.`,true);
    await showPrivateVault();
  }catch(error){
    // A partially encrypted album remains an ordinary album; successfully converted files are moved to the Vault root.
    if(completed.length){const {error:detachError}=await state.supabase.from("photos").update({album_id:null}).in("id",completed);if(detachError)console.warn("Detach partial Vault items:",detachError.message);}
    await Promise.all([loadAlbums(),loadAllMedia()]);await loadPhotoDays();
    updateProgressDialog(100,"Enkripsi album belum selesai",`${completed.length} file berhasil dipindahkan ke Ruang pribadi; file yang gagal tetap berada di album biasa. ${error.message||"Periksa koneksi lalu coba lagi."}`,false,true);
  }
};

async function moveMediaToVault(id) {
  const item = state.allMedia.find((row) => row.id === id);
  if (!item || item.is_encrypted || item.deleted_at || item.is_archived) return toast("Media ini tidak tersedia untuk dipindahkan ke ruang pribadi.","error");
  if (!vaultIsOpen()) { await requestVaultForAction("media", id); return; }
  const ok = await confirmDialog("Jadikan media pribadi?","Media akan dienkripsi dan dihapus dari album serta galeri biasa. Setelah dipindahkan, file hanya terlihat dari Ruang pribadi.","Enkripsi dan pindahkan");
  if (!ok) return;
  setProgressDialog("Mengenkripsi media",`Memindahkan ${item.file_name || "media"}...`,"File dienkripsi di perangkat sebelum objek biasa dihapus.");
  try {
    await transferMediaToVault(item);
    await Promise.all([loadAllMedia(),loadAlbums()]);
    await loadPhotoDays();
    updateProgressDialog(100,"Media berhasil dijadikan pribadi","File tidak lagi muncul di galeri biasa.",true);
    await showPrivateVault();
  } catch (error) { updateProgressDialog(100,"Enkripsi gagal",error.message||"Media tidak dapat dienkripsi.",false,true); }
}
async function moveDayToVault(dayKey) {
  if (!vaultIsOpen()) { await requestVaultForAction("day", dayKey); return; }
  let query = state.supabase.from("photos").select("*").eq("day_key",dayKey).eq("is_encrypted",false).is("deleted_at",null).eq("is_archived",false);
  if (state.currentAlbum?.id) query = query.eq("album_id",state.currentAlbum.id);
  if (state.dayPinnedOnly) query = query.eq("is_pinned",true);
  const {data,error} = await query;
  if (error) return toast(error.message,"error");
  const rows = data || [];
  if (!rows.length) return toast("Tidak ada media biasa pada tumpukan ini.","warning");
  const ok = await confirmDialog("Enkripsi seluruh tumpukan?",`${rows.length} foto/video pada ${dateShort(dayKey)} akan dipindahkan ke Ruang pribadi dan tidak lagi muncul pada album biasa.`,"Enkripsi tumpukan");
  if (!ok) return;
  setProgressDialog("Mengenkripsi tumpukan",`Menyiapkan ${rows.length} file...`,"Setiap file dan metadata akan dienkripsi sebelum objek lama dihapus.");
  let done = 0, failed = 0;
  for (const row of rows) {
    try { await transferMediaToVault(row); } catch (err) { failed++; console.error(err); }
    done++;
    updateProgressDialog(Math.round(done/rows.length*96),"Mengenkripsi tumpukan",`${done} dari ${rows.length} file diproses.`);
  }
  await Promise.all([loadAllMedia(),loadAlbums()]);
  await loadPhotoDays();
  updateProgressDialog(100,failed?"Sebagian media belum dipindahkan":"Tumpukan berhasil dienkripsi",`${rows.length-failed} berhasil${failed?` · ${failed} gagal`:""}.`,!failed,Boolean(failed));
  if (!failed) await showPrivateVault();
}

// Hide encrypted rows from public Archive/Trash even after Vault has been unlocked.
renderMixedState = function(view) {
  const deleted = view === "trash";
  const notes = state.notes.filter((item) => deleted ? Boolean(item.deleted_at) : Boolean(item.is_archived) && !item.deleted_at);
  const media = state.allMedia.filter((item) => !item.is_encrypted && (deleted ? Boolean(item.deleted_at) : Boolean(item.is_archived) && !item.deleted_at));
  const albums = state.albums.filter((item) => !item.is_encrypted && (deleted ? Boolean(item.deleted_at) : Boolean(item.is_archived) && !item.deleted_at));
  const noteCards = notes.map((note) => `<article class="mixed-card liquid" data-action="open-note" data-id="${escapeHTML(note.id)}" data-context-type="note" data-context-id="${escapeHTML(note.id)}"><span class="mixed-icon">${iconMarkup("note")}</span><div><strong>${escapeHTML(note.title || "Catatan tanpa judul")}</strong><small>Catatan · ${escapeHTML(formatDate(note.updated_at || note.created_at))}</small></div></article>`).join("");
  const mediaCards = media.map((item) => `<article class="mixed-card liquid" data-action="open-media-record" data-id="${escapeHTML(item.id)}" data-context-type="media" data-context-id="${escapeHTML(item.id)}"><span class="mixed-icon">${iconMarkup(item.media_type === "video" ? "video" : "image")}</span><div><strong>${escapeHTML(item.file_name)}</strong><small>${item.media_type === "video" ? "Video" : "Foto"} · ${escapeHTML(formatDate(item.taken_at))} · ${humanSize(item.size_bytes)}</small></div><span class="mixed-status">${deleted?"Sampah":"Arsip"}</span></article>`).join("");
  const albumCards = albums.map((album) => `<article class="mixed-card liquid" data-context-type="album" data-context-id="${escapeHTML(album.id)}"><span class="mixed-icon">${iconMarkup("folderPlus")}</span><div><strong>${escapeHTML(album.name)}</strong><small>Album ${album.media_type === "video" ? "video" : "foto"}</small></div><span class="mixed-status">${deleted?"Sampah":"Arsip"}</span></article>`).join("");
  const section = (title,content) => content ? `<section class="mixed-section"><h2 class="content-subtitle">${title}</h2><div class="mixed-grid">${content}</div></section>` : "";
  const content = section("Catatan",noteCards)+section("Foto & video",mediaCards)+section("Album",albumCards);
  return content || emptyState(iconMarkup(deleted?"trash":"archive"),deleted?"Sampah kosong.":"Arsip kosong.",deleted?"Item di sampah akan dihapus permanen setelah 30 hari.":"Catatan, media, dan album yang diarsipkan akan muncul di sini.","");
};

/* ------------------------------ Contextual topbar actions ------------------------------ */
function updateTopbarControls() {
  const select = $("#topbarSelectButton"), add = $("#topbarAddButton");
  const restore = $("#topbarArchiveRestoreButton"), empty = $("#topbarTrashEmptyButton");
  const view = state.activeView;
  const selectable = ["notes","drafts","pinned","archive","trash"].includes(view) || view === "gallery";
  const canAddNote = view === "notes" || view === "drafts";
  const canAddMedia = view === "gallery";
  if (select) {
    select.classList.toggle("is-hidden", !selectable);
    select.classList.toggle("is-active", Boolean(state.bulkMode));
    select.innerHTML = `${iconMarkup(state.bulkMode ? "check" : "checkSquare")}<span class="topbar-tool-label">${state.bulkMode ? "Selesai" : "Pilih"}</span>`;
    select.setAttribute("aria-label", state.bulkMode ? "Selesai memilih" : "Pilih item");
  }
  if (add) {
    add.classList.toggle("is-hidden", !(canAddNote || canAddMedia));
    const label = canAddNote ? "Catatan baru" : (state.privateGallery || state.currentAlbum?.is_encrypted) ? "Tambah pribadi" : "Tambah media";
    add.innerHTML = `${iconMarkup("plus")}<span class="topbar-tool-label">${label}</span>`;
    add.setAttribute("aria-label", canAddNote ? "Buat catatan baru" : "Tambah foto atau video");
  }
  restore?.classList.toggle("is-hidden", view !== "archive");
  empty?.classList.toggle("is-hidden", view !== "trash");
  $("#notesSelectButton")?.classList.add("is-hidden");
  $("#gallerySelectButton")?.classList.add("is-hidden");
  $("#archiveRestoreAllButton")?.classList.add("is-hidden");
  $("#trashEmptyAllButton")?.classList.add("is-hidden");
}
function toggleTopbarSelection() {
  if (state.bulkMode) return cancelBulkSelection();
  if (state.activeView === "gallery") return beginBulkSelection("gallery");
  if (["notes","drafts","pinned","archive","trash"].includes(state.activeView)) return beginBulkSelection(state.activeView);
}
function openTopbarAddMenu(anchor) {
  if (["notes","drafts"].includes(state.activeView)) return createNote();
  if (state.activeView !== "gallery") return;
  const privateMode = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted);
  const entries = privateMode
    ? [{label:"Tambah foto / video pribadi",action:"upload-private-media",icon:"lock"},{label:"Buat album pribadi",action:"create-private-album",icon:"folderPlus"}]
    : [{label:"Tambah foto / video",action:"upload-photos",icon:"upload"},{label:"Buat album",action:"create-album",icon:"folderPlus"}];
  createContextMenu(privateMode ? "Tambah ke Ruang pribadi" : "Tambah ke galeri", entries, anchor);
}
function addGalleryAlbumBackControl() {
  const container = $("#galleryContainer");
  if (!container || state.activeView !== "gallery" || !state.currentAlbum || state.galleryDay) {
    container?.querySelector(":scope > .gallery-album-heading")?.remove();
    return;
  }
  if (container.querySelector(":scope > .gallery-album-heading")) return;
  const heading = document.createElement("div");
  heading.className = "gallery-album-heading";
  heading.innerHTML = `<button class="icon-button liquid" type="button" data-action="gallery-album-back" aria-label="Kembali ke album">${iconMarkup("chevronLeft")}</button><div><strong>${escapeHTML(state.currentAlbum.name || (state.currentAlbum.is_encrypted ? "Album pribadi" : "Album"))}</strong><small>${state.currentAlbum.is_encrypted ? "Ruang pribadi" : "Foto & video"}</small></div>`;
  container.prepend(heading);
  hydrateIcons(heading);
}

/* ------------------------------ Multi-select for notes, media, Archive and Trash ------------------------------ */
function bulkKey(kind,id) { return `${kind}:${id}`; }
function bulkIsSelected(kind,id) { return state.bulkSelection.has(bulkKey(kind,id)); }
function decorateBulkCards(root=document) {
  if (!root) return;
  const nodes = root.querySelectorAll?.('[data-context-type], .note-card') || [];
  nodes.forEach((node) => {
    let kind = node.dataset.contextType || "";
    let id = node.dataset.contextId || node.dataset.id || node.dataset.day || "";
    if (kind === "note") { kind = "note"; id = node.dataset.contextId || node.dataset.id; }
    else if (kind === "media") { kind = "media"; id = node.dataset.contextId || node.dataset.id; }
    else if (kind === "day") { kind = "day"; id = node.dataset.contextId || node.dataset.day; }
    else if (kind === "album") { kind = "album"; id = node.dataset.contextId || node.dataset.id; }
    if (!kind || !id || !["note","media","day","album"].includes(kind)) return;
    node.dataset.bulkItem = "1";
    node.dataset.bulkKind = kind;
    node.dataset.bulkId = id;
    node.classList.toggle("bulk-item-selected",bulkIsSelected(kind,id));
    if (!node.querySelector(":scope > .bulk-check")) {
      const check = document.createElement("span");
      check.className = "bulk-check";
      check.setAttribute("aria-hidden","true");
      check.innerHTML = iconMarkup("check");
      node.append(check);
    }
  });
  document.body.classList.toggle("bulk-selection-mode",Boolean(state.bulkMode));
}
function visibleBulkItems() {
  const root = state.activeView === "gallery" ? $("#galleryContainer") : $("#notesContainer");
  if (!root) return [];
  const out = new Map();
  root.querySelectorAll('[data-bulk-item="1"]').forEach((node)=>{
    const kind=node.dataset.bulkKind,id=node.dataset.bulkId;
    if(kind&&id) out.set(bulkKey(kind,id),{kind,id});
  });
  return [...out.values()];
}
function updateEntityBulkBar() {
  const bar = $("#selectionBar");
  if (!bar) return;
  if (!state.bulkMode) {
    const actionHost=$("#selectionActions"); if(actionHost) actionHost.innerHTML="";
    bar.querySelector(".selection-confirm")?.classList.remove("is-hidden");
    if (!state.selectionMode) bar.classList.add("is-hidden");
    return;
  }
  bar.classList.remove("is-hidden");
  const selected = [...state.bulkSelection.values()];
  $("#selectionCount").textContent = `${selected.length} item dipilih`;
  bar.querySelector(".selection-confirm")?.classList.add("is-hidden");
  const actions = $("#selectionActions");
  const view = state.bulkScope;
  const specs = view === "archive"
    ? [["Pulihkan","restore"],["Pindahkan ke sampah","trash"]]
    : view === "trash"
      ? [["Pulihkan","restore"],["Hapus permanen","permanent"]]
      : view === "vault"
        ? [["Hapus permanen","permanent"]]
        : [["Arsipkan","archive"],["Pindahkan ke sampah","trash"]];
  if (actions) actions.innerHTML = `<button class="secondary-button liquid" data-action="bulk-select-all">Pilih semua</button>${specs.map(([label,action])=>`<button class="${action==="permanent"?"danger-button":"secondary-button"} liquid" data-action="bulk-apply" data-bulk-action="${action}" ${selected.length?"":"disabled"}>${label}</button>`).join("")}`;
}
function renderBulkAwareNotes() {
  renderNotesV152();
  $("#notesSelectButton")?.classList.add("is-hidden");
  $("#archiveRestoreAllButton")?.classList.add("is-hidden");
  $("#trashEmptyAllButton")?.classList.add("is-hidden");
  decorateBulkCards($("#notesContainer"));
  updateEntityBulkBar();
  updateTopbarControls();
}
renderNotes = renderBulkAwareNotes;
function renderBulkAwareGallery() {
  renderGalleryV16Previous();
}
const renderGalleryV16Previous = renderGallery;
renderGallery = function() {
  renderGalleryV16Previous();
  $("#gallerySelectButton")?.classList.add("is-hidden");
  decorateBulkCards($("#galleryContainer"));
  addGalleryAlbumBackControl();
  updateEntityBulkBar();
  updateTopbarControls();
};
function beginBulkSelection(scope) {
  if (state.selectionMode) cancelSelection();
  state.bulkMode=true;
  state.bulkScope=scope === "gallery" && (state.privateGallery || state.currentAlbum?.is_encrypted) ? "vault" : scope;
  state.bulkSelection=new Map();
  closeContextMenu();
  renderBulkScope();
}
function renderBulkScope() {
  if (state.activeView === "gallery" || state.bulkScope === "gallery" || state.bulkScope === "vault") renderGallery();
  else renderNotes();
}
function cancelBulkSelection() {
  state.bulkMode=false;state.bulkScope=null;state.bulkSelection.clear();
  document.body.classList.remove("bulk-selection-mode");
  updateEntityBulkBar();
  renderBulkScopeAfterCancel();
}
function renderBulkScopeAfterCancel() {
  if(state.activeView==="gallery") renderGallery(); else renderNotes();
}
function toggleBulkItem(node) {
  const kind=node.dataset.bulkKind,id=node.dataset.bulkId;
  if(!kind||!id)return;
  const key=bulkKey(kind,id);
  if(state.bulkSelection.has(key))state.bulkSelection.delete(key);else state.bulkSelection.set(key,{kind,id});
  renderBulkScope();
}
function selectAllBulkItems() {
  for(const item of visibleBulkItems())state.bulkSelection.set(bulkKey(item.kind,item.id),item);
  renderBulkScope();
}
async function removeNotePermanently(id) {
  const {data:files,error:fileError}=await state.supabase.from("note_attachments").select("object_path").eq("note_id",id);
  if(fileError)throw fileError;
  if(files?.length) { const {error}=await state.supabase.storage.from("note-attachments").remove(files.map((f)=>f.object_path)); if(error)throw error; }
  const {error}=await state.supabase.from("notes").delete().eq("id",id);if(error)throw error;
}
async function removeMediaPermanently(id) {
  const {data:item,error:readError}=await state.supabase.from("photos").select("id,object_path,bucket_id").eq("id",id).maybeSingle();
  if(readError)throw readError;if(!item)return;
  const {error:storageError}=await state.supabase.storage.from(item.bucket_id||"cloud-media").remove([item.object_path]);if(storageError)throw storageError;
  const {error}=await state.supabase.from("photos").delete().eq("id",id);if(error)throw error;
}
async function applyBulkAction(action) {
  const selected=[...state.bulkSelection.values()];
  if(!selected.length)return toast("Pilih setidaknya satu item.","warning");
  if (state.bulkScope === "vault" && action !== "permanent") return toast("Media pribadi hanya dapat dihapus permanen dari dalam Vault.","warning");
  const names={archive:"Arsipkan item terpilih?",trash:"Pindahkan item terpilih ke sampah?",restore:"Pulihkan item terpilih?",permanent:"Hapus item terpilih secara permanen?"};
  const messages={archive:"Item yang dipilih akan dipindahkan ke Arsip.",trash:"Item yang dipilih akan masuk ke Sampah.",restore:"Item yang dipilih akan dikembalikan ke lokasi normal.",permanent:"File storage dan data terpilih akan dihapus. Tindakan ini tidak dapat dibatalkan."};
  const ok=await confirmDialog(names[action]||"Konfirmasi tindakan",`${messages[action]} Total ${selected.length} item.`,action==="permanent"?"Hapus permanen":action==="restore"?"Pulihkan":action==="archive"?"Arsipkan":"Pindahkan ke sampah");
  if(!ok)return;
  setProgressDialog("Memproses pilihan",`Menyiapkan ${selected.length} item...`,"Perubahan diproses ke database dan penyimpanan.");
  let done=0;
  try {
    for(const item of selected){
      if(item.kind==="note"){
        if(action==="permanent") await removeNotePermanently(item.id);
        else {
          const patch=action==="archive"?{is_archived:true,is_draft:false}:action==="trash"?{deleted_at:new Date().toISOString(),is_archived:false,is_draft:false}:{deleted_at:null,is_archived:false,is_draft:false};
          const {error}=await state.supabase.from("notes").update(patch).eq("id",item.id);if(error)throw error;
        }
      } else if(item.kind==="media") {
        if(action==="permanent") await removeMediaPermanently(item.id);
        else {
          const patch=action==="archive"?{is_archived:true}:action==="trash"?{deleted_at:new Date().toISOString(),is_archived:false}:{deleted_at:null,is_archived:false};
          const {error}=await state.supabase.from("photos").update(patch).eq("id",item.id).eq("is_encrypted",false);if(error)throw error;
        }
      } else if(item.kind==="day") {
        if (state.bulkScope === "vault" && action === "permanent") {
          const media = await fetchAllCloudRows(() => state.supabase.from("photos")
            .select("id,object_path,bucket_id").eq("day_key",item.id).eq("is_encrypted",true).is("deleted_at",null));
          const buckets = new Map();
          for (const row of media) { const bucket=row.bucket_id||"cloud-media"; if(!buckets.has(bucket))buckets.set(bucket,[]); buckets.get(bucket).push(row); }
          for (const [bucket,rows] of buckets) for(let i=0;i<rows.length;i+=100){const {error}=await state.supabase.storage.from(bucket).remove(rows.slice(i,i+100).map(row=>row.object_path));if(error)throw error;}
          const ids=media.map(row=>row.id);
          for(let i=0;i<ids.length;i+=100){const {error}=await state.supabase.from("photos").delete().in("id",ids.slice(i,i+100)).eq("is_encrypted",true);if(error)throw error;}
        } else {
          if(!["archive","trash"].includes(action)) continue;
          let q=state.supabase.from("photos").update(action==="archive"?{is_archived:true}:{deleted_at:new Date().toISOString(),is_archived:false}).eq("day_key",item.id).eq("is_encrypted",false).is("deleted_at",null);
          if(state.currentAlbum?.id)q=q.eq("album_id",state.currentAlbum.id);
          if(state.dayPinnedOnly)q=q.eq("is_pinned",true);
          const {error}=await q;if(error)throw error;
        }
      } else if(item.kind==="album") {
        const privateOnly = state.bulkScope === "vault";
        if(action==="permanent"){
          const media = await fetchAllCloudRows(() => state.supabase.from("photos")
            .select("id,object_path,bucket_id").eq("album_id",item.id).eq("is_encrypted",privateOnly));
          const buckets = new Map();
          for (const row of media) { const bucket=row.bucket_id||"cloud-media"; if(!buckets.has(bucket))buckets.set(bucket,[]); buckets.get(bucket).push(row); }
          for (const [bucket,rows] of buckets) {
            const paths=rows.map(row=>row.object_path);
            for(let i=0;i<paths.length;i+=100){const {error}=await state.supabase.storage.from(bucket).remove(paths.slice(i,i+100));if(error)throw error;}
          }
          const mediaIds=media.map(row=>row.id);
          for(let i=0;i<mediaIds.length;i+=100){const {error}=await state.supabase.from("photos").delete().in("id",mediaIds.slice(i,i+100)).eq("is_encrypted",privateOnly);if(error)throw error;}
          const {error:delAlbum}=await state.supabase.from("albums").delete().eq("id",item.id).eq("is_encrypted",privateOnly);if(delAlbum)throw delAlbum;
        } else {
          const patch=action==="archive"?{is_archived:true}:action==="trash"?{deleted_at:new Date().toISOString(),is_archived:false}:{deleted_at:null,is_archived:false};
          const {error}=await state.supabase.from("albums").update(patch).eq("id",item.id).eq("is_encrypted",false);if(error)throw error;
          const {error:mediaError}=await state.supabase.from("photos").update(patch).eq("album_id",item.id).eq("is_encrypted",false);if(mediaError)throw mediaError;
        }
      }
      done++;updateProgressDialog(Math.round(done/selected.length*95),"Memproses pilihan",`${done} dari ${selected.length} item selesai.`);
    }
    state.bulkMode=false;state.bulkScope=null;state.bulkSelection.clear();document.body.classList.remove("bulk-selection-mode");
    await Promise.all([loadNotes(),loadAlbums(),loadAllMedia()]);await loadPhotoDays();
    if(state.activeView==="gallery")renderGallery();else renderNotes();
    updateProgressDialog(100,"Selesai",`${done} item berhasil diproses.`,true);toast(`${done} item berhasil diproses.`);
  } catch(error) {
    updateProgressDialog(100,"Sebagian tindakan gagal",error.message||"Terjadi kesalahan saat memproses item.",false,true);
    await Promise.all([loadNotes(),loadAlbums(),loadAllMedia()]);await loadPhotoDays();
    if(state.activeView==="gallery")renderGallery();else renderNotes();
  }
}
async function restoreAllArchived() {
  const totals=[state.notes.filter(n=>n.is_archived&&!n.deleted_at).length,state.allMedia.filter(m=>m.is_archived&&!m.deleted_at&&!m.is_encrypted).length,state.albums.filter(a=>a.is_archived&&!a.deleted_at&&!a.is_encrypted).length];
  const count=totals.reduce((a,b)=>a+b,0);if(!count)return toast("Arsip kosong.","warning");
  const ok=await confirmDialog("Kembalikan semua arsip?",`${count} item arsip (catatan, media, album) akan dikembalikan.`,"Kembalikan semua");if(!ok)return;
  setProgressDialog("Memulihkan arsip","Mengembalikan item...","Data terenkripsi tidak disentuh dan tetap berada di Ruang pribadi.");
  setProgressStage(0,"Memeriksa jumlah catatan, media, dan album yang akan dikembalikan...",6);
  try {
    const archiveTables=[["notes",{is_archived:true}],["photos",{is_archived:true,is_encrypted:false}],["albums",{is_archived:true,is_encrypted:false}]];
    for(let index=0;index<archiveTables.length;index++){
      const [table,filter]=archiveTables[index];setProgressStage(1,`Mengembalikan status arsip ${table}...`,20+index*22);
      let q=state.supabase.from(table).update({is_archived:false});for(const [k,v] of Object.entries(filter))q=q.eq(k,v);q=q.is("deleted_at",null);const {error}=await q;if(error)throw error;
    }
    setProgressStage(2,"Status arsip diperbarui. Memuat ulang catatan, galeri, dan statistik...",88);
    await Promise.all([loadNotes(),loadAlbums(),loadAllMedia()]);await loadPhotoDays();renderNotes();updateProgressDialog(100,"Arsip dikembalikan",`${count} item berhasil dikembalikan.`,true);
  }catch(error){updateProgressDialog(100,"Gagal memulihkan arsip",error.message||"Terjadi kesalahan.",false,true);}
}
async function fetchAllCloudRows(queryFactory, pageSize = 500, orderColumn = "id", signal = null) {
  const rows = [];
  let offset = 0;
  while (true) {
    if (signal?.aborted) throw signal.reason || new Error("Permintaan dibatalkan.");
    let query = queryFactory()
      .order(orderColumn, { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (signal && typeof query.abortSignal === "function") query = query.abortSignal(signal);
    const { data, error } = await query;
    if (signal?.aborted) throw signal.reason || new Error("Permintaan dibatalkan.");
    if (error) throw error;
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}
async function emptyTrashPermanently() {
  const ok = await confirmDialog(
    "Hapus semua sampah permanen?",
    "Semua catatan, foto/video, dan album biasa di Sampah akan dihapus permanen, termasuk file asli dan lampirannya. Item Ruang Pribadi tidak disentuh. Tindakan ini tidak dapat dibatalkan.",
    "Hapus semua permanen"
  );
  if (!ok) return;
  setProgressDialog("Mengosongkan sampah", "Mengumpulkan item...", "Data diambil bertahap agar daftar besar tetap diproses seluruhnya.");
  setProgressStage(0,"Mengumpulkan catatan, album, foto/video, serta lampiran yang berada di Sampah...",4);
  try {
    const deletedAlbums = await fetchAllCloudRows(() => state.supabase.from("albums")
      .select("id").not("deleted_at", "is", null).eq("is_encrypted", false));
    const albumIds = deletedAlbums.map((row) => row.id);
    const deletedPhotos = await fetchAllCloudRows(() => state.supabase.from("photos")
      .select("id,object_path,bucket_id").not("deleted_at", "is", null).eq("is_encrypted", false));
    const photosInDeletedAlbums = [];
    for (let i = 0; i < albumIds.length; i += 80) {
      const ids = albumIds.slice(i, i + 80);
      const rows = await fetchAllCloudRows(() => state.supabase.from("photos")
        .select("id,object_path,bucket_id").in("album_id", ids).eq("is_encrypted", false));
      photosInDeletedAlbums.push(...rows);
    }
    const photoMap = new Map([...deletedPhotos, ...photosInDeletedAlbums].map((row) => [row.id, row]));
    const photoRows = [...photoMap.values()];
    const deletedNotes = await fetchAllCloudRows(() => state.supabase.from("notes")
      .select("id").not("deleted_at", "is", null));
    const noteIds = deletedNotes.map((row) => row.id);
    const attachmentRows = [];
    for (let i = 0; i < noteIds.length; i += 80) {
      const ids = noteIds.slice(i, i + 80);
      const rows = await fetchAllCloudRows(() => state.supabase.from("note_attachments")
        .select("id,object_path").in("note_id", ids));
      attachmentRows.push(...rows);
    }
    const total = photoRows.length + deletedNotes.length + deletedAlbums.length;
    if (!total) {
      updateProgressDialog(100, "Sampah kosong", "Tidak ada item untuk dihapus.", true);
      return toast("Sampah kosong.", "warning");
    }
    setProgressStage(1,`${total} item ditemukan. Menghapus objek media dan lampiran dari Storage...`,12);

    const bucketPaths = new Map();
    for (const row of photoRows) {
      const bucket = row.bucket_id || "cloud-media";
      if (!bucketPaths.has(bucket)) bucketPaths.set(bucket, []);
      bucketPaths.get(bucket).push(row.object_path);
    }
    for (const [bucket, paths] of bucketPaths) {
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await state.supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) throw error;
      }
    }
    const attachmentPaths = attachmentRows.map((row) => row.object_path);
    for (let i = 0; i < attachmentPaths.length; i += 100) {
      const { error } = await state.supabase.storage.from("note-attachments").remove(attachmentPaths.slice(i, i + 100));
      if (error) throw error;
    }

    setProgressStage(2,"Objek Storage selesai. Menghapus metadata foto, catatan, dan album dari database...",58);
    const photoIds = photoRows.map((row) => row.id);
    for (let i = 0; i < photoIds.length; i += 100) {
      const { error } = await state.supabase.from("photos").delete().in("id", photoIds.slice(i, i + 100)).eq("is_encrypted", false);
      if (error) throw error;
    }
    for (let i = 0; i < noteIds.length; i += 100) {
      const { error } = await state.supabase.from("notes").delete().in("id", noteIds.slice(i, i + 100));
      if (error) throw error;
    }
    for (let i = 0; i < albumIds.length; i += 100) {
      const { error } = await state.supabase.from("albums").delete().in("id", albumIds.slice(i, i + 100)).eq("is_encrypted", false);
      if (error) throw error;
    }

    setProgressStage(3,"Metadata terhapus. Memuat ulang Sampah, galeri, dan statistik...",90);
    await Promise.all([loadNotes(), loadAlbums(), loadAllMedia()]);
    await loadPhotoDays();
    renderNotes();
    updateProgressDialog(100, "Sampah berhasil dikosongkan", `${total} item dihapus permanen.`, true);
  } catch (error) {
    updateProgressDialog(100, "Pengosongan sampah gagal", error.message || "Terjadi kesalahan.", false, true);
  }
}

// Restore/archive/trash view buttons remain visible and selection is shared by all item types.
const loadAllMediaBeforeVaultV16 = loadAllMedia;
loadAllMedia = async function() {
  await loadAllMediaBeforeVaultV16();
  $("#photosCount").textContent = String(state.allMedia.filter((m) => !m.is_encrypted && !m.deleted_at && !m.is_archived).length);
};

pinnedMediaGroups = function() {
  const items = state.allMedia.filter((item) => item.is_pinned && !item.is_archived && !item.deleted_at && !item.is_encrypted);
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.day_key)) groups.set(item.day_key, []);
    groups.get(item.day_key).push(item);
  }
  return [...groups.entries()].map(([day_key, rows]) => ({day_key,photo_count:rows.length,coverUrls:rows.slice(0,3).map((row)=>({url:row.signedUrl||"",type:row.media_type||"image"})),pinned:true}));
};

const renderNotesBeforeBulkV16 = renderNotes;
renderNotes = function() {
  renderNotesBeforeBulkV16();
  $("#notesSelectButton")?.classList.add("is-hidden");
  $("#archiveRestoreAllButton")?.classList.add("is-hidden");
  $("#trashEmptyAllButton")?.classList.add("is-hidden");
  decorateBulkCards($("#notesContainer"));
  updateEntityBulkBar();
  updateTopbarControls();
};

// Capture phase owns all revision actions so the old click delegate cannot double-run them.
document.addEventListener("click", async (event) => {
  const actionEl=event.target.closest("[data-action]");
  const action=actionEl?.dataset.action;
  if (action === "topbar-toggle-selection") {event.preventDefault();event.stopImmediatePropagation();toggleTopbarSelection();return;}
  if (action === "topbar-add") {event.preventDefault();event.stopImmediatePropagation();openTopbarAddMenu(actionEl);return;}
  if (action === "gallery-album-back") {event.preventDefault();event.stopImmediatePropagation();await returnToAlbumLibrary();return;}
  if (action === "close-modal" && state.pendingVaultAction) state.pendingVaultAction=null;
  if (action === "bulk-start-notes") {event.preventDefault();event.stopImmediatePropagation();beginBulkSelection(state.activeView);return;}
  if (action === "bulk-start-gallery") {event.preventDefault();event.stopImmediatePropagation();if(state.privateGallery||state.currentAlbum?.is_encrypted)return toast("Pemilihan massal galeri biasa tidak tersedia di ruang pribadi.","warning");beginBulkSelection("gallery");return;}
  if (action === "upload-private-media") {event.preventDefault();event.stopImmediatePropagation();openPrivateUploadPicker();return;}
  if (action === "create-private-album") {event.preventDefault();event.stopImmediatePropagation();createPrivateAlbum();return;}
  if (action === "context-media-encrypt") {event.preventDefault();event.stopImmediatePropagation();closeContextMenu();await moveMediaToVault(actionEl.dataset.id);return;}
  if (action === "context-day-encrypt") {event.preventDefault();event.stopImmediatePropagation();closeContextMenu();await moveDayToVault(actionEl.dataset.id);return;}
  if (action === "open-private-day") {event.preventDefault();event.stopImmediatePropagation();closeContextMenu();await openGalleryDay(actionEl.dataset.id);return;}
  if (action === "bulk-select-all") {event.preventDefault();event.stopImmediatePropagation();selectAllBulkItems();return;}
  if (action === "bulk-apply") {event.preventDefault();event.stopImmediatePropagation();await applyBulkAction(actionEl.dataset.bulkAction);return;}
  if (action === "archive-restore-all") {event.preventDefault();event.stopImmediatePropagation();await restoreAllArchived();return;}
  if (action === "trash-empty-all") {event.preventDefault();event.stopImmediatePropagation();await emptyTrashPermanently();return;}
  if (action === "selection-cancel" && state.bulkMode) {event.preventDefault();event.stopImmediatePropagation();cancelBulkSelection();return;}
  if (state.bulkMode) {
    const card=event.target.closest('[data-bulk-item="1"]');
    if(card){event.preventDefault();event.stopImmediatePropagation();toggleBulkItem(card);return;}
  }
}, true);
document.addEventListener("change", (event) => {
  if (event.target.id === "privatePhotoInput") {
    const files=[...event.target.files];event.target.value="";
    if(files.length)uploadPhotos(files,{privateMode:true});
  }
});
document.addEventListener("keydown", (event) => {
  if(event.key==="Escape"&&state.bulkMode){event.preventDefault();cancelBulkSelection();}
}, true);

function lockVaultAndScrubMemory() {
  for (const url of state.privateObjectUrls || []) URL.revokeObjectURL(url);
  state.privateObjectUrls?.clear();
  for (const row of state.allMedia || []) {
    if (!row.is_encrypted) continue;
    row.file_name = "File pribadi";
    row.mime_type = "application/octet-stream";
    row.signedUrl = "";
    row.private_metadata = row.private_metadata || null;
    // Do not keep the decrypted capture timestamp in the in-memory public model.
    row.taken_at = row.created_at || row.taken_at;
  }
  state.dayPhotos = (state.dayPhotos || []).filter((row) => !row.is_encrypted);
  state.privateKey = null;
  state.privateUnlocked = false;
  state.vaultSettings = null;
  state.privateGallery = false;
  state.currentAlbum = null;
  state.galleryDay = null;
  state.photoDays = [];
  state.galleryMode = "albums";
}

const switchViewBeforeVaultAndBulkCleanup = switchView;
switchView = function(view, load = true) {
  const leavingPrivate = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted) && (view !== "gallery" || (view === "gallery" && load));
  if (leavingPrivate) lockVaultAndScrubMemory();
  if (state.bulkMode) {
    state.bulkMode = false;
    state.bulkScope = null;
    state.bulkSelection.clear();
    document.body.classList.remove("bulk-selection-mode");
  }
  const result = switchViewBeforeVaultAndBulkCleanup(view, load);
  // Restore normal gallery day groups after leaving Vault (its prior list was private-only).
  if (leavingPrivate) void loadPhotoDays().catch((error) => console.warn("Public gallery refresh after Vault:", error));
  updateTopbarControls();
  return result;
};

// Wrap the render functions once more after declarations so cards always receive select markers.
const renderGalleryFinalBase = renderGallery;
renderGallery = function() { renderGalleryFinalBase(); if(state.activeView==="gallery"){decorateBulkCards($("#galleryContainer"));addGalleryAlbumBackControl();} updateEntityBulkBar(); updateTopbarControls(); };




/* ------------------------------ Finance + Cloud-in AI ------------------------------ */
state.financeWallets = state.financeWallets || [];
state.financeTransactions = state.financeTransactions || [];
state.financeBudgets = state.financeBudgets || [];
state.financeGoals = state.financeGoals || [];
state.assistantHistory = state.assistantHistory || [];
const financeCategories = ["Makanan & Minuman","Transportasi","Belanja","Tagihan","Pendidikan","Kesehatan","Hiburan","Gaji","Bisnis","Hadiah","Tabungan","Lainnya"];
const rupiah = (value) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
const financeMonthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString(); };
async function loadFinanceData() {
  if (!state.supabase || !state.user) return;
  const [wallets, txs, budgets, goals] = await Promise.all([
    state.supabase.from("finance_wallets").select("*").order("created_at"),
    state.supabase.from("finance_transactions").select("*").gte("transaction_at", financeMonthStart()).order("transaction_at", { ascending: false }).limit(300),
    state.supabase.from("finance_budgets").select("*").order("category"),
    state.supabase.from("finance_goals").select("*").order("created_at", { ascending: false })
  ]);
  for (const [name, result] of [["dompet",wallets],["transaksi",txs],["anggaran",budgets],["target",goals]]) if (result.error && !/does not exist|schema cache/i.test(result.error.message)) console.warn(`Finance ${name}:`,result.error.message);
  state.financeWallets = wallets.data || []; state.financeTransactions = txs.data || []; state.financeBudgets = budgets.data || []; state.financeGoals = goals.data || [];
  if (!state.financeWallets.length && !wallets.error) {
    const { error } = await state.supabase.from("finance_wallets").insert({ owner_id: state.user.id, name: "Dompet Utama", wallet_type: "cash", opening_balance: 0, current_balance: 0, is_default: true });
    if (!error) { const again = await state.supabase.from("finance_wallets").select("*").order("created_at"); state.financeWallets = again.data || []; }
  }
}
function financeTotals() {
  const income = state.financeTransactions.filter(x=>x.type==="income").reduce((a,x)=>a+Number(x.amount),0);
  const expense = state.financeTransactions.filter(x=>x.type==="expense").reduce((a,x)=>a+Number(x.amount),0);
  const balance = state.financeWallets.reduce((a,x)=>a+Number(x.current_balance||0),0);
  return { income, expense, balance, net: income-expense };
}
function renderFinance() {
  const root=$("#financeContent"); if(!root)return;
  const t=financeTotals();
  const recent=state.financeTransactions.slice(0,8);
  const budgetRows=state.financeBudgets.map(b=>{const used=state.financeTransactions.filter(x=>x.type==="expense"&&x.category===b.category).reduce((a,x)=>a+Number(x.amount),0);const pct=Math.min(100,Math.round(used/Number(b.amount)*100));return `<div class="finance-budget-row"><div><strong>${escapeHTML(b.category)}</strong><small>${rupiah(used)} dari ${rupiah(b.amount)}</small></div><b class="${pct>=100?'is-danger':pct>=80?'is-warning':''}">${pct}%</b><div class="finance-progress"><i style="width:${pct}%"></i></div></div>`}).join("");
  root.innerHTML=`<div class="finance-summary-grid"><article class="finance-balance-card"><span class="eyebrow">TOTAL SALDO DOMPET</span><strong>${rupiah(t.balance)}</strong><small>${state.financeWallets.length} dompet terhubung</small><div class="finance-balance-actions"><button data-action="finance-wallet-add">+ Dompet</button><button data-action="finance-adjust">Sesuaikan saldo</button></div></article><article class="finance-stat-card"><span>Pemasukan bulan ini</span><strong class="positive">${rupiah(t.income)}</strong><small>Semua sumber pemasukan</small></article><article class="finance-stat-card"><span>Pengeluaran bulan ini</span><strong class="negative">${rupiah(t.expense)}</strong><small>Pengeluaran tercatat</small></article><article class="finance-stat-card"><span>Arus kas bersih</span><strong>${rupiah(t.net)}</strong><small>Pemasukan dikurangi pengeluaran</small></article></div>
  <div class="finance-action-grid"><button class="finance-action income-action" data-action="finance-add" data-type="income"><span data-icon="arrowDownLeft"></span><b>Pemasukan</b><small>Catat uang masuk</small></button><button class="finance-action expense-action" data-action="finance-add" data-type="expense"><span data-icon="arrowUpRight"></span><b>Pengeluaran</b><small>Catat uang keluar</small></button><button class="finance-action" data-action="finance-transfer"><span data-icon="repeat"></span><b>Transfer</b><small>Antar dompet</small></button><button class="finance-action" data-action="finance-report"><span data-icon="chart"></span><b>Laporan</b><small>Analisis arus kas</small></button></div>
  <div class="finance-columns"><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">WALLET OVERVIEW</span><h2>Dompet saya</h2></div><button class="text-action" data-action="finance-wallet-add">Tambah</button></div><div class="finance-wallet-list">${state.financeWallets.map(w=>`<div class="finance-wallet-row"><span class="finance-wallet-icon" data-icon="wallet"></span><div><b>${escapeHTML(w.name)}</b><small>${escapeHTML(w.wallet_type)}</small></div><strong>${rupiah(w.current_balance)}</strong></div>`).join("")||'<p class="muted">Belum ada dompet.</p>'}</div></section><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">BUDGET MONITOR</span><h2>Anggaran</h2></div><button class="text-action" data-action="finance-budget-add">Atur</button></div><div class="finance-budget-list">${budgetRows||'<p class="muted">Belum ada anggaran. Tambahkan batas per kategori untuk memantau pengeluaran.</p>'}</div></section></div>
  <section class="finance-panel glass-panel finance-transactions"><div class="finance-panel-head"><div><span class="eyebrow">RECENT ACTIVITY</span><h2>Riwayat transaksi</h2></div><button class="text-action" data-action="finance-report">Lihat laporan</button></div>${recent.length?recent.map(x=>`<div class="finance-transaction-row"><span class="transaction-mark ${x.type}">${x.type==='income'?'↙':x.type==='expense'?'↗':'⇄'}</span><div><b>${escapeHTML(x.title)}</b><small>${escapeHTML(x.category)} · ${formatDate(x.transaction_at)}</small></div><strong class="${x.type==='income'?'positive':'negative'}">${x.type==='income'?'+':'−'}${rupiah(x.amount)}</strong></div>`).join(""):'<p class="muted">Belum ada transaksi pada bulan ini. Mulai dengan mencatat pemasukan atau pengeluaran.</p>'}</section>
  <section class="finance-ai-tip"><span data-icon="sparkles"></span><div><b>Analisis keuangan dengan AI</b><p>Temukan kategori yang mendekati batas anggaran dan pola pengeluaran yang perlu diperhatikan.</p></div><button class="secondary-button liquid" data-action="finance-ai-analyze">Analisis</button></section>`;
  hydrateIcons(root);
}
function financeTransactionModal(type="expense") {
  const walletOptions=state.financeWallets.map(w=>`<option value="${w.id}">${escapeHTML(w.name)}</option>`).join("");
  setModal(`<div class="modal-head"><div><span class="eyebrow">MONEY FLOW</span><h2>Catat transaksi</h2><p>Catat pemasukan atau pengeluaran dengan detail.</p></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeTransactionForm" class="modal-body finance-form"><label>Jenis transaksi</label><div class="segmented-filter"><button type="button" data-finance-type="income" class="${type==='income'?'is-active':''}">Pemasukan</button><button type="button" data-finance-type="expense" class="${type==='expense'?'is-active':''}">Pengeluaran</button></div><input type="hidden" id="financeType" value="${type}"><label>Nama transaksi</label><input id="financeTitle" required maxlength="100" placeholder="Contoh: Belanja mingguan"><label>Nominal (Rp)</label><input id="financeAmount" required type="number" min="1" step="1" inputmode="numeric" placeholder="0"><label>Kategori</label><select id="financeCategory">${financeCategories.map(c=>`<option>${c}</option>`).join("")}</select><label>Dompet</label><select id="financeWallet" required>${walletOptions}</select><label>Tanggal</label><input id="financeDate" type="datetime-local" value="${new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)}"><label>Catatan (opsional)</label><textarea id="financeNote" rows="2" placeholder="Keterangan tambahan"></textarea><div class="modal-foot"><span></span><button class="primary-button liquid" type="submit">Simpan transaksi</button></div></form>`,"finance-modal");
}
async function saveFinanceTransaction(event) {
  event.preventDefault(); const type=$("#financeType").value, amount=Number($("#financeAmount").value), walletId=$("#financeWallet").value;
  if(!Number.isFinite(amount)||amount<=0||!walletId)return toast("Periksa nominal dan dompet transaksi.","error");
  const wallet=state.financeWallets.find(w=>w.id===walletId); const delta=type==="income"?amount:-amount;
  const payload={owner_id:state.user.id,wallet_id:walletId,type,amount,category:$("#financeCategory").value,title:$("#financeTitle").value.trim(),note:$("#financeNote").value.trim(),transaction_at:new Date($("#financeDate").value||Date.now()).toISOString()};
  const {error}=await state.supabase.rpc("finance_apply_transaction",{p_wallet_id:walletId,p_type:type,p_amount:amount,p_category:payload.category,p_title:payload.title,p_note:payload.note,p_transaction_at:payload.transaction_at,p_transfer_wallet_id:null,p_adjusted_balance:null}); if(error)return toast(error.message,"error");
  clearModal(); await loadFinanceData(); renderFinance(); toast("Transaksi berhasil disimpan."); const budget=state.financeBudgets.find(b=>b.category===payload.category); if(type==="expense"&&budget){const used=state.financeTransactions.filter(x=>x.type==="expense"&&x.category===budget.category).reduce((a,x)=>a+Number(x.amount),0);const ratio=used/Number(budget.amount);if(ratio>=1)toast(`Peringatan: anggaran ${budget.category} sudah terlampaui.`,"error",6000);else if(ratio>=.8)toast(`Perhatian: anggaran ${budget.category} sudah terpakai ${Math.round(ratio*100)}%.`,"warning",6000);}
}
function financeWalletModal(){setModal(`<div class="modal-head"><div><span class="eyebrow">YOUR WALLETS</span><h2>Tambah dompet</h2></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeWalletForm" class="modal-body finance-form"><label>Nama dompet</label><input id="walletName" required placeholder="Contoh: Bank utama"><label>Jenis</label><select id="walletType"><option value="cash">Tunai</option><option value="bank">Bank</option><option value="ewallet">E-wallet</option><option value="other">Lainnya</option></select><label>Saldo awal</label><input id="walletBalance" type="number" min="0" step="1" value="0"><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan dompet</button></div></form>`,"finance-modal")}
async function saveFinanceWallet(e){e.preventDefault();const balance=Number($("#walletBalance").value||0);const {error}=await state.supabase.from("finance_wallets").insert({owner_id:state.user.id,name:$("#walletName").value.trim(),wallet_type:$("#walletType").value,opening_balance:balance,current_balance:balance});if(error)return toast(error.message,"error");clearModal();await loadFinanceData();renderFinance();toast("Dompet ditambahkan.")}
function financeTransferModal(){const opts=state.financeWallets.map(w=>`<option value="${w.id}">${escapeHTML(w.name)} · ${rupiah(w.current_balance)}</option>`).join("");setModal(`<div class="modal-head"><div><span class="eyebrow">WALLET TRANSFER</span><h2>Transfer antar dompet</h2></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeTransferForm" class="modal-body finance-form"><label>Dari dompet</label><select id="transferFrom">${opts}</select><label>Ke dompet</label><select id="transferTo">${opts}</select><label>Nominal (Rp)</label><input id="transferAmount" type="number" min="1" required placeholder="0"><label>Catatan</label><input id="transferNote" maxlength="100" placeholder="Opsional"><div class="modal-foot"><span></span><button class="primary-button liquid">Transfer</button></div></form>`,"finance-modal");}
async function saveFinanceTransfer(e){e.preventDefault();const from=$("#transferFrom").value,to=$("#transferTo").value,amount=Number($("#transferAmount").value);if(from===to||!to)return toast("Pilih dua dompet yang berbeda.","error");const source=state.financeWallets.find(w=>w.id===from),dest=state.financeWallets.find(w=>w.id===to);if(amount<=0||amount>Number(source.current_balance))return toast("Nominal tidak valid atau saldo tidak mencukupi.","error");const {error}=await state.supabase.rpc("finance_apply_transaction",{p_wallet_id:from,p_type:"transfer",p_amount:amount,p_category:"Transfer",p_title:`Transfer ${source.name} ke ${dest.name}`,p_note:$("#transferNote").value,p_transaction_at:new Date().toISOString(),p_transfer_wallet_id:to,p_adjusted_balance:null});if(error)return toast(error.message,"error");clearModal();await loadFinanceData();renderFinance();toast("Transfer berhasil.");}
function financeAdjustModal(){const opts=state.financeWallets.map(w=>`<option value="${w.id}">${escapeHTML(w.name)} · ${rupiah(w.current_balance)}</option>`).join("");setModal(`<div class="modal-head"><div><span class="eyebrow">BALANCE ADJUSTMENT</span><h2>Sesuaikan saldo</h2><p>Masukkan saldo aktual sesuai rekening/dompet.</p></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeAdjustForm" class="modal-body finance-form"><label>Dompet</label><select id="adjustWallet">${opts}</select><label>Saldo aktual (Rp)</label><input id="adjustBalance" type="number" min="0" step="1" required><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan penyesuaian</button></div></form>`,"finance-modal");}
async function saveFinanceAdjustment(e){e.preventDefault();const id=$("#adjustWallet").value,amount=Number($("#adjustBalance").value);const wallet=state.financeWallets.find(w=>w.id===id);if(!wallet||amount<0)return;const delta=Math.max(1,Math.abs(amount-Number(wallet.current_balance)));const {error}=await state.supabase.rpc("finance_apply_transaction",{p_wallet_id:id,p_type:"adjustment",p_amount:delta,p_category:"Penyesuaian",p_title:"Penyesuaian saldo",p_note:"Saldo disesuaikan secara manual",p_transaction_at:new Date().toISOString(),p_transfer_wallet_id:null,p_adjusted_balance:amount});if(error)return toast(error.message,"error");clearModal();await loadFinanceData();renderFinance();toast("Saldo dompet diperbarui.");}
function financeBudgetModal(){setModal(`<div class="modal-head"><div><span class="eyebrow">SMART BUDGET</span><h2>Atur anggaran</h2></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeBudgetForm" class="modal-body finance-form"><label>Kategori</label><select id="budgetCategory">${financeCategories.map(c=>`<option>${c}</option>`).join("")}</select><label>Batas anggaran bulanan (Rp)</label><input id="budgetAmount" type="number" min="1" required placeholder="Contoh: 1500000"><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan anggaran</button></div></form>`,"finance-modal")}
async function saveFinanceBudget(e){e.preventDefault();const payload={owner_id:state.user.id,category:$("#budgetCategory").value,amount:Number($("#budgetAmount").value),period:"monthly",starts_on:new Date().toISOString().slice(0,10).replace(/-\d{2}$/,"-01")};const {error}=await state.supabase.from("finance_budgets").upsert(payload,{onConflict:"owner_id,category,period,starts_on"});if(error)return toast(error.message,"error");clearModal();await loadFinanceData();renderFinance();toast("Anggaran diperbarui.")}
function financeReport(){const t=financeTotals();const byCat={};state.financeTransactions.filter(x=>x.type==="expense").forEach(x=>byCat[x.category]=(byCat[x.category]||0)+Number(x.amount));const rows=Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div class="finance-report-row"><span>${escapeHTML(c)}</span><b>${rupiah(v)}</b></div>`).join("");setModal(`<div class="modal-head"><div><span class="eyebrow">MONTHLY REPORT</span><h2>Laporan keuangan</h2><p>Ringkasan transaksi bulan berjalan.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body finance-report"><div><small>Pemasukan</small><b class="positive">${rupiah(t.income)}</b></div><div><small>Pengeluaran</small><b class="negative">${rupiah(t.expense)}</b></div><div><small>Arus kas bersih</small><b>${rupiah(t.net)}</b></div><h3>Pengeluaran per kategori</h3>${rows||'<p>Belum ada data pengeluaran.</p>'}</div>`,"finance-modal")}


document.addEventListener("click",(event)=>{
 if(event.__cloudinViewHandled)return;
 const prompt=event.target.closest("[data-ai-prompt]");if(prompt){switchView("assistant");const input=$("#assistantInput");if(input)input.value=prompt.dataset.aiPrompt;return;}
 const a=event.target.closest("[data-action]")?.dataset.action;
 if(a==="finance-add"){event.preventDefault();event.stopImmediatePropagation();financeTransactionModal(event.target.closest("[data-type]")?.dataset.type||"expense");return;}
 if(a==="finance-wallet-add"){event.preventDefault();event.stopImmediatePropagation();financeWalletModal();return;}
 if(a==="finance-transfer"){event.preventDefault();event.stopImmediatePropagation();financeTransferModal();return;}
 if(a==="finance-adjust"){event.preventDefault();event.stopImmediatePropagation();financeAdjustModal();return;}
 if(a==="finance-budget-add"){event.preventDefault();event.stopImmediatePropagation();financeBudgetModal();return;}
 if(a==="finance-report"){event.preventDefault();event.stopImmediatePropagation();financeReport();return;}
 if(a==="finance-ai-analyze"){event.preventDefault();event.stopImmediatePropagation();switchView("assistant");askAssistant("Analisis keuangan saya berdasarkan pemasukan, pengeluaran, saldo dompet, dan anggaran bulan ini. Beri peringatan jika ada kategori mendekati overbudget.");return;}
},true);
document.addEventListener("click",(event)=>{
 const t=event.target.closest("[data-finance-type]");
 if(t){
  const kind=t.dataset.financeType;$("#financeType").value=kind;
  $$('[data-finance-type]').forEach(x=>x.classList.toggle("is-active",x===t));
  const cats=financeCategoriesForV172(kind);const first=cats[0];
  $("#financeCategory").value=first?.name||"Lainnya";
  const grid=$(".finance-transaction-category-grid");
  if(grid)grid.innerHTML=cats.map(category=>`<button type="button" class="finance-transaction-category ${category.name===first?.name?"is-active":""}" data-finance-transaction-category="${escapeHTML(category.name)}" aria-label="Kategori ${escapeHTML(category.name)}" title="${escapeHTML(category.name)}"><span>${financeCategoryIconV172(category)}</span><b>${escapeHTML(category.name)}</b></button>`).join("");
  return;
 }
 const categoryButton=event.target.closest("[data-finance-transaction-category]");
 if(categoryButton){const value=categoryButton.dataset.financeTransactionCategory;$("#financeCategory").value=value;$$('[data-finance-transaction-category]').forEach(x=>x.classList.toggle("is-active",x===categoryButton));}
});
document.addEventListener("input",event=>{
  if(event.target?.id!=="assistantInput")return;
  const value=event.target.value.trim();
  if(value)setAssistantRobotMood(inferAssistantRobotUserMood(value));
  else setAssistantRobotMood("friendly");
},true);
document.addEventListener("submit",async(event)=>{if(event.target.id==="financeTransactionForm"){await saveFinanceTransaction(event);}else if(event.target.id==="financeWalletForm"){await saveFinanceWallet(event);}else if(event.target.id==="financeBudgetForm"){await saveFinanceBudget(event);}else if(event.target.id==="financeTransferForm"){await saveFinanceTransfer(event);}else if(event.target.id==="financeAdjustForm"){await saveFinanceAdjustment(event);}else if(event.target.id==="assistantForm"){event.preventDefault();const input=$("#assistantInput");const prompt=input.value;input.value="";await askAssistant(prompt);}},true);


/* ====================== Cloud-in v1.7.2: Finance UX, AI and storage intelligence ====================== */
Object.assign(state, {
  financePage: state.financePage || "dashboard",
  financePageStack: state.financePageStack || [],
  financeCategoryRows: state.financeCategoryRows || [],
  financeReportMode: state.financeReportMode || "month",
  financeReportCategory: state.financeReportCategory || "all",
  financeReportFrom: state.financeReportFrom || "",
  financeReportTo: state.financeReportTo || "",
  financeTxSearch: state.financeTxSearch || "",
  financeTxType: state.financeTxType || "all",
  financeTxCategory: state.financeTxCategory || "all",
  financeSchemaReady: state.financeSchemaReady ?? true,
  storageAiBusy: false,
  storageAiResults: null,
  storageAiSelectMode: false,
  storageAiSelected: new Set()
});

Object.assign(CLOUDIN_ICONS, {
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2.5"/><path d="M3 9h18M16 14h2"/><path d="M6 6V4h12v2"/>',
  chart: '<path d="M4 19V9m8 10V5m8 14v-7"/>',
  coffee: '<path d="M4 8h13v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M17 10h2a2 2 0 0 1 0 4h-2M7 4v2m4-2v2"/>',
  car: '<path d="m5 11 1.5-4h11L19 11l1.5 2v5h-17v-5Z"/><path d="M4 13h16M7 18v2m10-2v2M7 15h.01M17 15h.01"/>',
  home: '<path d="m3 11 9-8 9 8v9H3Z"/><path d="M9 20v-6h6v6"/>',
  shopping: '<path d="M4 8h16l-1 12H5L4 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21Z"/><path d="M4 4v17m4-15h8m-8 4h8"/>',
  heart: '<path d="M20.8 8.8c0 5.4-8.8 11-8.8 11s-8.8-5.6-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z"/>',
  gift: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M12 9v12M2 6h20v4H2Z"/><path d="M12 6H8.5a2.5 2.5 0 1 1 2.5-2.5V6Zm0 0h3.5a2.5 2.5 0 1 0-2.5-2.5V6Z"/>',
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11 0v2h4v-2"/>',
  piggy: '<path d="M5 10a7 7 0 0 1 12-1h3v5h-2a7 7 0 0 1-6 4H8l-2 2H4v-4a7 7 0 0 1 1-6Z"/><path d="M13 8V5h4l1 3M9 12h.01"/>',
  plane: '<path d="m21 3-7.5 18-3.5-7-7-3.5Z"/><path d="M10 14 21 3"/>',
  game: '<path d="M6 9h12a4 4 0 0 1 3.8 5.2l-1 3a2 2 0 0 1-3.2 1l-3-2.2h-5l-3 2.2a2 2 0 0 1-3.2-1l-1-3A4 4 0 0 1 6 9Z"/><path d="M8 12v4m-2-2h4m6-1h.01M18 15h.01"/>',
  moreCircle: '<circle cx="12" cy="12" r="9"/><path d="M7.5 12h.01M12 12h.01M16.5 12h.01"/>',
  edit: '<path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5Z"/><path d="m13.8 6.7 3.5 3.5"/>',
  arrowDownLeft: '<path d="M17 7 7 17m0-8v8h8"/>',
  arrowUpRight: '<path d="M7 17 17 7m-10 0h10v10"/>',
  repeat: '<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3"/>',
  calendarClock: '<rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M7 2.5v4m10-4v4M3 9h18m-9 4v4l3 1"/>',
  filter: '<path d="M4 5h16M7 12h10m-7 7h4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  warning: '<path d="M12 3 2.8 20h18.4Z"/><path d="M12 9v4m0 3h.01"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'
});

const FINANCE_DEFAULTS_V172 = [
  {name:"Makanan & Minuman",kind:"expense",icon:"coffee",color:"rose"},
  {name:"Transportasi",kind:"expense",icon:"car",color:"blue"},
  {name:"Belanja",kind:"expense",icon:"shopping",color:"violet"},
  {name:"Tagihan",kind:"expense",icon:"bill",color:"amber"},
  {name:"Pendidikan",kind:"expense",icon:"book",color:"blue"},
  {name:"Kesehatan",kind:"expense",icon:"heart",color:"rose"},
  {name:"Hiburan",kind:"expense",icon:"game",color:"violet"},
  {name:"Rumah",kind:"expense",icon:"home",color:"cyan"},
  {name:"Belanja pribadi",kind:"expense",icon:"shopping",color:"amber"},
  {name:"Lainnya",kind:"expense",icon:"moreCircle",color:"slate"},
  {name:"Gaji",kind:"income",icon:"wallet",color:"mint"},
  {name:"Bisnis",kind:"income",icon:"briefcase",color:"cyan"},
  {name:"Hadiah",kind:"income",icon:"gift",color:"violet"},
  {name:"Investasi",kind:"income",icon:"chart",color:"blue"},
  {name:"Lainnya",kind:"income",icon:"moreCircle",color:"slate"}
];
const FINANCE_ICON_OPTIONS_V172 = ["wallet","coffee","car","shopping","bill","book","heart","gift","briefcase","piggy","plane","game","home","chart","calendar","file","cloud","moreCircle"];
const FINANCE_PAGE_META_V172 = {
  dashboard:{title:"Keuangan",subtitle:"Ringkasan saldo, arus kas, dan aktivitas terbaru."},
  transactions:{title:"Riwayat transaksi",subtitle:"Cari, filter, dan kelola catatan transaksi."},
  wallets:{title:"Dompet",subtitle:"Kelola saldo tunai, rekening, dan e-wallet."},
  reports:{title:"Laporan keuangan",subtitle:"Analisis arus kas berdasarkan periode dan kategori."},
  settings:{title:"Pengaturan keuangan",subtitle:"Atur kategori, anggaran, dan target tabungan."},
  budgets:{title:"Anggaran",subtitle:"Pantau batas pengeluaran per kategori."},
  goals:{title:"Target tabungan",subtitle:"Rencanakan dan pantau tujuan keuangan."}
};

const financeLoadDataV170 = loadFinanceData;
loadFinanceData = async function() {
  await financeLoadDataV170();
  if (!state.supabase || !state.user) return;
  const allTransactions = [];
  for (let offset = 0; ; offset += 1000) {
    const {data,error} = await state.supabase.from("finance_transactions").select("*").order("transaction_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+999);
    if (error) { console.warn("Finance history:",error.message); toast("Sebagian riwayat keuangan gagal dimuat.","warning"); break; }
    allTransactions.push(...(data||[]));
    if (!data || data.length < 1000) break;
  }
  state.financeTransactions = allTransactions;
  const categories = await state.supabase.from("finance_categories").select("*").order("kind").order("name");
  if (categories.error) {
    state.financeSchemaReady = false;
    console.warn("Finance category migration is required:",categories.error.message);
    state.financeCategoryRows = FINANCE_DEFAULTS_V172.map((row,index)=>({...row,id:`local-${index}`}));
  } else {
    state.financeSchemaReady = true;
    let rows = categories.data || [];
    if (!rows.length) {
      const seed = FINANCE_DEFAULTS_V172.map(row=>({...row,owner_id:state.user.id,is_system:true}));
      const {error:seedError} = await state.supabase.from("finance_categories").insert(seed);
      if (!seedError) {
        const again = await state.supabase.from("finance_categories").select("*").order("kind").order("name");
        rows = again.data || [];
      }
    }
    state.financeCategoryRows = rows;
    await Promise.all(state.financeCategoryRows.map(async row=>{
      if (String(row.icon||"").startsWith("custom:")) {
        const path = row.icon.slice(7);
        const {data} = await state.supabase.storage.from("finance-category-icons").createSignedUrl(path,3600);
        row.icon_url = data?.signedUrl || "";
      }
    }));
  }
};

financeTotals = function() {
  const now = new Date();
  const start = new Date(now.getFullYear(),now.getMonth(),1);
  const current = (state.financeTransactions||[]).filter(row=>new Date(row.transaction_at)>=start);
  const income=current.filter(x=>x.type==="income").reduce((sum,x)=>sum+Number(x.amount||0),0);
  const expense=current.filter(x=>x.type==="expense").reduce((sum,x)=>sum+Number(x.amount||0),0);
  const balance=(state.financeWallets||[]).reduce((sum,x)=>sum+Number(x.current_balance||0),0);
  return {income,expense,balance,net:income-expense};
};

function financeCategoryIconV172(category) {
  if (category?.icon_url) return `<img class="finance-category-custom-icon" src="${escapeHTML(category.icon_url)}" alt="" loading="lazy">`;
  return iconMarkup(category?.icon || "wallet");
}
function financeCategoriesForV172(kind="expense") {
  const rows=(state.financeCategoryRows||[]).filter(row=>row.kind===kind);
  return rows.length?rows:FINANCE_DEFAULTS_V172.filter(row=>row.kind===kind);
}
function financeRangeV172(mode=state.financeReportMode) {
  const now=new Date(); const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()); let end=new Date(start);
  if(mode==="day") return {from:start,to:new Date(start.getTime()+86400000)};
  if(mode==="week") { const delta=(start.getDay()+6)%7; start.setDate(start.getDate()-delta); end=new Date(start); end.setDate(end.getDate()+7); return {from:start,to:end}; }
  if(mode==="year") return {from:new Date(now.getFullYear(),0,1),to:new Date(now.getFullYear()+1,0,1)};
  if(mode==="custom") { const from=state.financeReportFrom?new Date(`${state.financeReportFrom}T00:00:00`):new Date(now.getFullYear(),now.getMonth(),1); const to=state.financeReportTo?new Date(`${state.financeReportTo}T00:00:00`):start; to.setDate(to.getDate()+1); return {from,to}; }
  return {from:new Date(now.getFullYear(),now.getMonth(),1),to:new Date(now.getFullYear(),now.getMonth()+1,1)};
}
function financeFilteredTransactionsV172({report=false}={}) {
  let rows=[...(state.financeTransactions||[])];
  if(report) {
    const range=financeRangeV172();
    rows=rows.filter(row=>{const date=new Date(row.transaction_at);return date>=range.from&&date<range.to;});
    if(state.financeReportCategory!=="all") rows=rows.filter(row=>row.category===state.financeReportCategory);
  } else {
    const q=(state.financeTxSearch||"").toLocaleLowerCase("id-ID");
    if(state.financeTxType!=="all") rows=rows.filter(row=>row.type===state.financeTxType);
    if(state.financeTxCategory!=="all") rows=rows.filter(row=>row.category===state.financeTxCategory);
    if(q) rows=rows.filter(row=>`${row.title} ${row.category} ${row.note||""}`.toLocaleLowerCase("id-ID").includes(q));
  }
  return rows.sort((a,b)=>new Date(b.transaction_at)-new Date(a.transaction_at));
}
function financePageHeaderV172(page) {
  const meta=FINANCE_PAGE_META_V172[page]||FINANCE_PAGE_META_V172.dashboard;
  const intro=$("#financeView .page-intro");
  if(!intro)return;
  if(page==="dashboard") intro.innerHTML=`<div><span class="eyebrow">PERSONAL FINANCE</span><h1>Keuangan <em>terkendali.</em></h1><p>Ringkasan keuangan pribadi dalam satu tempat.</p></div><button class="primary-button liquid finance-header-add" data-action="finance-add" data-type="expense"><span data-icon="plus"></span><span>Catat transaksi</span></button>`;
  else intro.innerHTML=`<div class="finance-subpage-heading"><button class="icon-button liquid" type="button" data-action="finance-back" aria-label="Kembali ke Keuangan">${iconMarkup("chevronLeft")}</button><div><span class="eyebrow">PERSONAL FINANCE</span><h1>${escapeHTML(meta.title)}</h1><p>${escapeHTML(meta.subtitle)}</p></div></div>${page==="transactions"?'<button class="primary-button liquid finance-header-add" data-action="finance-add" data-type="expense"><span data-icon="plus"></span><span>Transaksi</span></button>':""}`;
  hydrateIcons(intro);
  $("#breadcrumbTitle").textContent=meta.title;
}
function openFinancePageV172(page) {
  if(!FINANCE_PAGE_META_V172[page]) return;
  if(state.financePage!==page) state.financePageStack.push(state.financePage||"dashboard");
  state.financePage=page;
  renderFinance();
}
function backFinancePageV172() {
  state.financePage=state.financePageStack.pop()||"dashboard";
  renderFinance();
}
function financeTransactionRowV172(row) {
  const category=(state.financeCategoryRows||[]).find(item=>item.name===row.category && item.kind===(row.type==="income"?"income":"expense"));
  const sign=row.type==="income"?"+":row.type==="expense"?"−":"";
  const kindLabel=row.type==="income"?"Pemasukan":row.type==="expense"?"Pengeluaran":row.type==="transfer"?"Transfer":"Penyesuaian";
  return `<article class="finance-transaction-row finance-transaction-card"><span class="transaction-mark ${row.type}">${category?financeCategoryIconV172(category):iconMarkup(row.type==="transfer"?"repeat":"wallet")}</span><div><b>${escapeHTML(row.title||kindLabel)}</b><small>${escapeHTML(row.category||kindLabel)} · ${escapeHTML(formatDate(row.transaction_at))} · ${escapeHTML(formatTime(row.transaction_at))}</small></div><strong class="${row.type==="income"?"positive":row.type==="expense"?"negative":""}">${sign}${rupiah(row.amount)}</strong><button class="icon-button finance-delete-btn liquid" data-action="finance-delete-transaction" data-id="${escapeHTML(row.id)}" aria-label="Hapus transaksi" title="Hapus transaksi">${iconMarkup("trash")}</button></article>`;
}
function renderFinanceDashboardV172(root) {
  const totals=financeTotals();
  const recent=[...(state.financeTransactions||[])].slice(0,5);
  const wallets=(state.financeWallets||[]).slice(0,3);
  const alertCount=(state.financeBudgets||[]).filter(b=>{const spent=state.financeTransactions.filter(t=>t.type==="expense"&&t.category===b.category&&new Date(t.transaction_at)>=new Date(b.starts_on)).reduce((s,t)=>s+Number(t.amount),0);return spent>=Number(b.amount)*.8;}).length;
  root.innerHTML=`
    <section class="finance-balance-card finance-balance-compact"><div><span class="eyebrow">TOTAL SALDO</span><span class="finance-period-label">Seluruh dompet</span></div><strong>${rupiah(totals.balance)}</strong><div class="finance-balance-bottom"><span class="positive">↙ ${rupiah(totals.income)}</span><span class="negative">↗ ${rupiah(totals.expense)}</span></div></section>
    <div class="finance-summary-grid finance-summary-compact"><article class="finance-stat-card" aria-label="Pemasukan bulan ini"><span><i class="finance-stat-icon income" aria-hidden="true">${iconMarkup("arrowDownLeft")}</i><b class="finance-stat-label">Pemasukan bulan ini</b></span><strong class="positive">${rupiah(totals.income)}</strong></article><article class="finance-stat-card" aria-label="Pengeluaran bulan ini"><span><i class="finance-stat-icon expense" aria-hidden="true">${iconMarkup("arrowUpRight")}</i><b class="finance-stat-label">Pengeluaran bulan ini</b></span><strong class="negative">${rupiah(totals.expense)}</strong></article><article class="finance-stat-card" aria-label="Arus kas bersih"><span><i class="finance-stat-icon net" aria-hidden="true">${iconMarkup("chart")}</i><b class="finance-stat-label">Arus kas bersih</b></span><strong>${rupiah(totals.net)}</strong></article></div>
    <section class="finance-quick-grid"><button class="finance-quick-action" aria-label="Catat pemasukan" title="Pemasukan" data-action="finance-add" data-type="income"><span>${iconMarkup("arrowDownLeft")}</span><b>Pemasukan</b></button><button class="finance-quick-action" aria-label="Catat pengeluaran" title="Pengeluaran" data-action="finance-add" data-type="expense"><span>${iconMarkup("arrowUpRight")}</span><b>Pengeluaran</b></button><button class="finance-quick-action" aria-label="Kelola dompet" title="Dompet" data-finance-page="wallets"><span>${iconMarkup("wallet")}</span><b>Dompet</b></button><button class="finance-quick-action" aria-label="Buka laporan" title="Laporan" data-finance-page="reports"><span>${iconMarkup("chart")}</span><b>Laporan</b></button></section>
    <section class="finance-panel glass-panel finance-wallet-preview"><div class="finance-panel-head"><div><span class="eyebrow">MY WALLETS</span><h2>Dompet</h2></div><button class="text-action" data-finance-page="wallets">Lihat semua</button></div><div class="finance-wallet-list">${wallets.map(wallet=>`<div class="finance-wallet-row"><span class="finance-wallet-icon">${iconMarkup(wallet.icon||"wallet")}</span><div><b>${escapeHTML(wallet.name)}</b><small>${escapeHTML(wallet.wallet_type)}</small></div><strong>${rupiah(wallet.current_balance)}</strong></div>`).join("")||'<p class="muted">Belum ada dompet.</p>'}</div></section>
    <section class="finance-panel glass-panel finance-transactions"><div class="finance-panel-head"><div><span class="eyebrow">RECENT ACTIVITY</span><h2>Transaksi terbaru</h2></div><button class="text-action" data-finance-page="transactions">Lihat semua</button></div>${recent.length?recent.map(financeTransactionRowV172).join(""):'<p class="muted">Belum ada transaksi. Catat pemasukan atau pengeluaran pertamamu.</p>'}</section>
    <section class="finance-ai-tip"><span>${iconMarkup("sparkles")}</span><div><b>${alertCount?`${alertCount} anggaran perlu diperhatikan`:"Pantauan keuangan AI"}</b><p>${alertCount?"Ada anggaran yang telah mencapai minimal 80% dari batasnya.":"Minta analisis pola pengeluaran dan rencana anggaran dari data transaksi."}</p></div><button class="secondary-button liquid" data-action="finance-ai-analyze">Analisis</button></section>
    <div class="finance-feature-links"><button data-finance-page="settings"><span>${iconMarkup("settings")}</span><b>Pengaturan keuangan</b><small>Kategori, anggaran, target</small><span>${iconMarkup("chevronRight")}</span></button><button data-finance-page="transactions"><span>${iconMarkup("list")}</span><b>Kelola transaksi</b><small>Cari dan hapus transaksi</small><span>${iconMarkup("chevronRight")}</span></button></div>`;
}
function renderFinanceTransactionsV172(root) {
  const rows=financeFilteredTransactionsV172();
  const categories=[...new Set((state.financeTransactions||[]).map(row=>row.category).filter(Boolean))].sort();
  root.innerHTML=`<section class="finance-filter-panel glass-panel"><label class="finance-search"><span>${iconMarkup("search")}</span><input id="financeTxSearch" type="search" value="${escapeHTML(state.financeTxSearch)}" placeholder="Cari nama, kategori, catatan..."></label><div class="finance-filter-row"><select id="financeTxType"><option value="all">Semua transaksi</option><option value="income" ${state.financeTxType==="income"?"selected":""}>Pemasukan</option><option value="expense" ${state.financeTxType==="expense"?"selected":""}>Pengeluaran</option><option value="transfer" ${state.financeTxType==="transfer"?"selected":""}>Transfer</option><option value="adjustment" ${state.financeTxType==="adjustment"?"selected":""}>Penyesuaian</option></select><select id="financeTxCategory"><option value="all">Semua kategori</option>${categories.map(c=>`<option ${state.financeTxCategory===c?"selected":""}>${escapeHTML(c)}</option>`).join("")}</select></div><small class="finance-results-count">${rows.length} transaksi ditemukan · Riwayat lengkap dari data yang tersimpan</small></section><section class="finance-panel glass-panel finance-transaction-list">${rows.length?rows.map(financeTransactionRowV172).join(""):'<p class="muted">Tidak ada transaksi yang cocok dengan filter.</p>'}</section>`;
}
function financeRangeLabelV172(range) { return `${formatDate(range.from)} – ${formatDate(new Date(range.to.getTime()-86400000))}`; }
function renderFinanceReportsV172(root) {
  const rows=financeFilteredTransactionsV172({report:true});
  const income=rows.filter(x=>x.type==="income").reduce((s,x)=>s+Number(x.amount),0);
  const expense=rows.filter(x=>x.type==="expense").reduce((s,x)=>s+Number(x.amount),0);
  const net=income-expense;
  const categories={}; rows.filter(x=>x.type==="expense").forEach(x=>categories[x.category]=(categories[x.category]||0)+Number(x.amount));
  const max=Math.max(1,...Object.values(categories));
  const cats=Object.entries(categories).sort((a,b)=>b[1]-a[1]);
  const range=financeRangeV172();
  const categoryOptions=[...new Set((state.financeTransactions||[]).map(x=>x.category).filter(Boolean))].sort();
  root.innerHTML=`<section class="finance-report-filters glass-panel"><div class="finance-period-tabs">${[["day","Hari"],["week","Minggu"],["month","Bulan"],["year","Tahun"],["custom","Kustom"]].map(([v,l])=>`<button data-finance-period="${v}" class="${state.financeReportMode===v?"is-active":""}">${l}</button>`).join("")}</div><div class="finance-range-row ${state.financeReportMode==="custom"?"":"is-hidden"}"><label>Dari<input id="financeReportFrom" type="date" value="${escapeHTML(state.financeReportFrom)}"></label><label>Sampai<input id="financeReportTo" type="date" value="${escapeHTML(state.financeReportTo)}"></label></div><label class="finance-report-category">Kategori<select id="financeReportCategory"><option value="all">Semua kategori</option>${categoryOptions.map(c=>`<option ${state.financeReportCategory===c?"selected":""}>${escapeHTML(c)}</option>`).join("")}</select></label><p class="finance-report-range">${escapeHTML(financeRangeLabelV172(range))}</p></section><div class="finance-summary-grid finance-report-summary"><article class="finance-stat-card"><span>Pemasukan</span><strong class="positive">${rupiah(income)}</strong></article><article class="finance-stat-card"><span>Pengeluaran</span><strong class="negative">${rupiah(expense)}</strong></article><article class="finance-stat-card"><span>Arus kas bersih</span><strong class="${net>=0?"positive":"negative"}">${rupiah(net)}</strong></article></div><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">SPENDING BREAKDOWN</span><h2>Pengeluaran per kategori</h2></div></div>${cats.length?cats.map(([name,value])=>`<div class="finance-category-bar"><div><span>${escapeHTML(name)}</span><b>${rupiah(value)}</b></div><i><span style="width:${Math.max(2,value/max*100)}%"></span></i></div>`).join(""):'<p class="muted">Belum ada pengeluaran pada periode ini.</p>'}</section><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">REPORT TRANSACTIONS</span><h2>Rincian transaksi (${rows.length})</h2></div></div>${rows.length?rows.map(financeTransactionRowV172).join(""):'<p class="muted">Tidak ada transaksi pada periode ini.</p>'}</section>`;
}
function financeBudgetUsageV172(budget) {
  const start=new Date(`${budget.starts_on||new Date().toISOString().slice(0,10)}T00:00:00`);
  const end=new Date();
  if(budget.period==="weekly") start.setDate(end.getDate()-6);
  else start.setDate(1);
  return state.financeTransactions.filter(row=>row.type==="expense"&&row.category===budget.category&&new Date(row.transaction_at)>=start&&new Date(row.transaction_at)<=end).reduce((sum,row)=>sum+Number(row.amount),0);
}
function financeSettingsContentV172() {
  const categoryRows=(state.financeCategoryRows||[]).map(row=>`<div class="finance-setting-row"><span class="finance-category-icon">${financeCategoryIconV172(row)}</span><div><b>${escapeHTML(row.name)}</b><small>${row.kind==="income"?"Pemasukan":"Pengeluaran"}${row.is_system?" · Bawaan":" · Kustom"}</small></div><button class="icon-button liquid" data-action="finance-category-edit" data-id="${escapeHTML(row.id)}" aria-label="Edit kategori">${iconMarkup("edit")}</button>${row.is_system?"":`<button class="icon-button liquid" data-action="finance-category-delete" data-id="${escapeHTML(row.id)}" aria-label="Hapus kategori">${iconMarkup("trash")}</button>`}</div>`).join("");
  const budgetRows=(state.financeBudgets||[]).map(b=>{const spent=financeBudgetUsageV172(b);const pct=Number(b.amount)>0?Math.min(100,spent/Number(b.amount)*100):0;return `<div class="finance-setting-row finance-budget-setting"><span class="finance-category-icon">${iconMarkup("target")}</span><div><b>${escapeHTML(b.category)}</b><small>${b.period==="weekly"?"Mingguan":"Bulanan"} · ${rupiah(spent)} dari ${rupiah(b.amount)}</small><i class="finance-progress"><span style="width:${pct}%"></span></i></div><strong class="${pct>=100?"negative":pct>=80?"finance-warning":""}">${pct.toFixed(0)}%</strong><button class="icon-button liquid" data-action="finance-budget-delete" data-id="${escapeHTML(b.id)}" aria-label="Hapus anggaran">${iconMarkup("trash")}</button></div>`;}).join("");
  const goals=(state.financeGoals||[]).map(g=>{const pct=Math.min(100,Number(g.target_amount)>0?Number(g.saved_amount)/Number(g.target_amount)*100:0);return `<div class="finance-setting-row"><span class="finance-category-icon">${iconMarkup("piggy")}</span><div><b>${escapeHTML(g.name)}</b><small>${g.goal_type==='emergency_fund'?'Dana darurat · ':'Tabungan · '}${rupiah(g.saved_amount)} dari ${rupiah(g.target_amount)}${g.target_date?` · target ${formatDate(g.target_date)}`:""}</small><i class="finance-progress"><span style="width:${pct}%"></span></i></div><button class="icon-button liquid" data-action="finance-goal-delete" data-id="${escapeHTML(g.id)}" aria-label="Hapus target">${iconMarkup("trash")}</button></div>`;}).join("");
  return `<div class="finance-settings-grid"><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">CATEGORY LIBRARY</span><h2>Kategori</h2></div><button class="text-action" data-action="finance-category-add">Tambah</button></div>${categoryRows||'<p class="muted">Belum ada kategori.</p>'}</section><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">BUDGET MONITOR</span><h2>Anggaran</h2></div><button class="text-action" data-action="finance-budget-add">Atur anggaran</button></div>${budgetRows||'<p class="muted">Belum ada anggaran. Tambahkan batas pengeluaran per kategori.</p>'}</section><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">SAVING PLAN</span><h2>Target tabungan</h2></div><button class="text-action" data-action="finance-goal-add">Tambah target</button></div>${goals||'<p class="muted">Belum ada target tabungan.</p>'}</section><section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">WALLET PREFERENCES</span><h2>Dompet aktif</h2></div><button class="text-action" data-finance-page="wallets">Kelola</button></div><p class="muted">${state.financeWallets.length} dompet tersimpan. Penyesuaian saldo dan transfer tersedia di halaman Dompet.</p><button class="secondary-button liquid" data-finance-page="wallets">Buka pengelolaan dompet</button></section></div>`;
}
function renderFinanceSettingsV172(root) { root.innerHTML=financeSettingsContentV172(); }
function renderFinanceWalletsV172(root) {
  root.innerHTML=`<div class="finance-wallet-toolbar"><button class="primary-button liquid" data-action="finance-wallet-add">${iconMarkup("plus")} Tambah dompet</button><button class="secondary-button liquid" data-action="finance-transfer">${iconMarkup("repeat")} Transfer</button><button class="secondary-button liquid" data-action="finance-adjust">${iconMarkup("edit")} Sesuaikan saldo</button></div><section class="finance-wallet-grid">${(state.financeWallets||[]).map(wallet=>`<article class="finance-wallet-detail glass-panel"><span class="finance-wallet-icon">${iconMarkup(wallet.icon||"wallet")}</span><small>${escapeHTML(wallet.wallet_type)}</small><h2>${escapeHTML(wallet.name)}</h2><strong>${rupiah(wallet.current_balance)}</strong><p>Saldo pembukaan ${rupiah(wallet.opening_balance)}</p></article>`).join("")||'<p class="muted">Belum ada dompet.</p>'}</section>`;
}
renderFinance = function(root) {
  root=root||$("#financeContent"); if(!root)return;
  const page=state.financePage||"dashboard";
  financePageHeaderV172(page);
  if(!state.financeSchemaReady) {
    root.innerHTML=`<div class="finance-migration-notice glass-panel"><b>Pengaturan kategori belum tersedia.</b><p>Jalankan migrasi <code>20261204_cloudin_finance_v2.sql</code> melalui Supabase SQL Editor, lalu muat ulang data Keuangan.</p><button class="secondary-button liquid" data-action="finance-refresh">Coba lagi</button></div>`;
    return;
  }
  if(page==="dashboard") renderFinanceDashboardV172(root);
  else if(page==="transactions") renderFinanceTransactionsV172(root);
  else if(page==="wallets") renderFinanceWalletsV172(root);
  else if(page==="reports") renderFinanceReportsV172(root);
  else if(page==="settings") renderFinanceSettingsV172(root);
  else if(page==="budgets") renderFinanceSettingsV172(root);
  else if(page==="goals") renderFinanceSettingsV172(root);
  hydrateIcons(root);
  if(page==="transactions") { const input=$("#financeTxSearch"); input?.addEventListener("input",()=>{state.financeTxSearch=input.value;const y=root.scrollTop;renderFinanceTransactionsV172(root);const newInput=$("#financeTxSearch");newInput?.focus();newInput?.setSelectionRange(newInput.value.length,newInput.value.length);root.scrollTop=y;}); }
};

const financeTransactionModalV170 = financeTransactionModal;
financeTransactionModal = function(type="expense") {
  const walletOptions=(state.financeWallets||[]).map(w=>`<option value="${escapeHTML(w.id)}">${escapeHTML(w.name)} · ${rupiah(w.current_balance)}</option>`).join("");
  const categories=financeCategoriesForV172(type);
  const first=categories[0];
  const categoryCards=categories.map(category=>`<button type="button" class="finance-transaction-category ${category.name===first?.name?"is-active":""}" data-finance-transaction-category="${escapeHTML(category.name)}" aria-label="Kategori ${escapeHTML(category.name)}" title="${escapeHTML(category.name)}"><span>${financeCategoryIconV172(category)}</span><b>${escapeHTML(category.name)}</b></button>`).join("");
  setModal(`<div class="modal-head"><div><span class="eyebrow">MONEY FLOW</span><h2>${type==="income"?"Catat pemasukan":"Catat pengeluaran"}</h2><p>Transaksi akan memperbarui saldo dompet secara otomatis.</p></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeTransactionForm" class="modal-body finance-form"><label>Jenis transaksi</label><div class="segmented-filter"><button type="button" data-finance-type="income" class="${type==="income"?"is-active":""}">Pemasukan</button><button type="button" data-finance-type="expense" class="${type==="expense"?"is-active":""}">Pengeluaran</button></div><input type="hidden" id="financeType" value="${type}"><label>Nama transaksi</label><input id="financeTitle" required maxlength="100" placeholder="Contoh: ${type==="income"?"Gaji bulanan":"Belanja mingguan"}"><label>Nominal (Rp)</label><input id="financeAmount" required type="number" min="1" step="1" inputmode="numeric" placeholder="0"><label>Kategori</label><input type="hidden" id="financeCategory" value="${escapeHTML(first?.name||"Lainnya")}"><div class="finance-transaction-category-grid">${categoryCards}</div><label>Dompet</label><select id="financeWallet" required>${walletOptions}</select><label>Tanggal</label><input id="financeDate" type="datetime-local" value="${new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)}"><label>Catatan (opsional)</label><textarea id="financeNote" rows="2" placeholder="Keterangan tambahan"></textarea><div class="modal-foot"><span></span><button class="primary-button liquid" type="submit">Simpan transaksi</button></div></form>`,"finance-modal");
};

financeBudgetModal = function() {
  const categories=financeCategoriesForV172("expense");
  setModal(`<div class="modal-head"><div><span class="eyebrow">BUDGET PLANNER</span><h2>Atur anggaran</h2><p>Tetapkan batas mingguan atau bulanan untuk kategori.</p></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeBudgetForm" class="modal-body finance-form"><label>Kategori</label><select id="budgetCategory">${categories.map(c=>`<option>${escapeHTML(c.name)}</option>`).join("")}</select><label>Periode</label><select id="budgetPeriod"><option value="monthly">Bulanan</option><option value="weekly">Mingguan</option></select><label>Batas anggaran (Rp)</label><input id="budgetAmount" type="number" min="1" required inputmode="numeric" placeholder="Contoh: 1500000"><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan anggaran</button></div></form>` ,"finance-modal");
};
saveFinanceBudget = async function(event) {
  event.preventDefault();
  const category=$("#budgetCategory").value,period=$("#budgetPeriod").value,amount=Number($("#budgetAmount").value);
  if(!Number.isFinite(amount)||amount<=0)return toast("Masukkan batas anggaran yang valid.","error");
  const today=new Date(); const starts=new Date(today.getFullYear(),today.getMonth(),period==="weekly"?today.getDate()-((today.getDay()+6)%7):1);
  const payload={owner_id:state.user.id,category,amount,period,starts_on:starts.toISOString().slice(0,10)};
  const {error}=await state.supabase.from("finance_budgets").upsert(payload,{onConflict:"owner_id,category,period,starts_on"});
  if(error)return toast(error.message,"error");
  clearModal();await loadFinanceData();renderFinance();toast("Anggaran disimpan.");
};
financeReport = function() { openFinancePageV172("reports"); };

function financeCategoryModalV172(existing=null) {
  const current=existing||{id:"",name:"",kind:"expense",icon:"wallet",color:"blue"};
  const icons=FINANCE_ICON_OPTIONS_V172.map(icon=>`<button type="button" class="finance-icon-choice ${current.icon===icon?"is-active":""}" data-finance-icon="${icon}" aria-label="Ikon ${icon}">${iconMarkup(icon)}</button>`).join("");
  setModal(`<div class="modal-head"><div><span class="eyebrow">CATEGORY DESIGN</span><h2>${current.id?"Edit kategori":"Tambah kategori"}</h2><p>Pilih ikon yang mudah dikenali atau unggah ikon sendiri.</p></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeCategoryForm" class="modal-body finance-form"><input type="hidden" id="financeCategoryId" value="${escapeHTML(current.id)}"><label>Nama kategori</label><input id="financeCategoryName" maxlength="48" required value="${escapeHTML(current.name)}" placeholder="Contoh: Perawatan kendaraan"><label>Jenis kategori</label><select id="financeCategoryKind"><option value="expense" ${current.kind==="expense"?"selected":""}>Pengeluaran</option><option value="income" ${current.kind==="income"?"selected":""}>Pemasukan</option></select><label>Ikon kategori</label><input type="hidden" id="financeCategoryIcon" value="${escapeHTML(current.icon||"wallet")}"><div class="finance-icon-picker">${icons}</div><label>Unggah gambar ikon (opsional)</label><input id="financeCategoryIconFile" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml"><small class="muted">PNG, JPG, WEBP, atau SVG · Maksimal 2 MB</small><div class="modal-foot"><span></span><button class="primary-button liquid" type="submit">Simpan kategori</button></div></form>` ,"finance-modal");
}
async function saveFinanceCategoryV172(event) {
  event.preventDefault();
  const id=$("#financeCategoryId").value||null;
  const name=$("#financeCategoryName").value.trim();
  const kind=$("#financeCategoryKind").value;
  const file=$("#financeCategoryIconFile").files?.[0];
  if(!name)return toast("Nama kategori wajib diisi.","error");
  let icon=$("#financeCategoryIcon").value||"wallet";
  if(file){
    if(file.size>2*1024*1024)return toast("Ukuran ikon maksimal 2 MB.","error");
    const allowed=["image/png","image/jpeg","image/webp","image/svg+xml"];
    if(!allowed.includes(file.type))return toast("Format ikon tidak didukung.","error");
    const extension=(file.name.split(".").pop()||"png").toLowerCase();
    const path=`${state.user.id}/${crypto.randomUUID()}.${extension}`;
    const {error:uploadError}=await state.supabase.storage.from("finance-category-icons").upload(path,file,{upsert:false,contentType:file.type});
    if(uploadError)return toast(uploadError.message,"error");
    icon=`custom:${path}`;
  }
  const payload={owner_id:state.user.id,name,kind,icon,color:"blue",is_system:false,updated_at:new Date().toISOString()};
  const result=id?await state.supabase.from("finance_categories").update(payload).eq("id",id):await state.supabase.from("finance_categories").insert(payload);
  if(result.error)return toast(result.error.message,"error");
  clearModal();await loadFinanceData();renderFinance();toast(id?"Kategori diperbarui.":"Kategori ditambahkan.");
}
async function deleteFinanceTransactionV172(id) {
  const row=state.financeTransactions.find(x=>x.id===id);if(!row)return;
  const confirmed=await confirmDialog("Hapus transaksi ini?",`Transaksi “${row.title}” sebesar ${rupiah(row.amount)} akan dihapus. Saldo dompet akan dikoreksi secara atomik.`,"Hapus transaksi");
  if(!confirmed)return;
  const {error}=await state.supabase.rpc("finance_delete_transaction",{p_transaction_id:id});
  if(error)return toast(error.message,"error");
  await loadFinanceData();renderFinance();toast("Transaksi dihapus dan saldo disesuaikan.");
}
async function deleteFinanceCategoryV172(id) {
  const row=state.financeCategoryRows.find(x=>x.id===id);if(!row||row.is_system)return;
  const confirmed=await confirmDialog("Hapus kategori?",`Kategori “${row.name}” akan dihapus dari pilihan baru. Riwayat transaksi lama tetap menyimpan nama kategori ini.`,"Hapus kategori");if(!confirmed)return;
  if(String(row.icon||"").startsWith("custom:"))await state.supabase.storage.from("finance-category-icons").remove([row.icon.slice(7)]);
  const {error}=await state.supabase.from("finance_categories").delete().eq("id",id);if(error)return toast(error.message,"error");
  await loadFinanceData();renderFinance();toast("Kategori dihapus.");
}
function financeGoalModalV172() {
  setModal(`<div class="modal-head"><div><span class="eyebrow">SAVING GOAL</span><h2>Tambah target tabungan</h2></div><button class="modal-close" data-action="close-modal">×</button></div><form id="financeGoalForm" class="modal-body finance-form"><label>Nama target</label><input id="financeGoalName" required maxlength="80" placeholder="Contoh: Dana darurat"><label>Jenis target</label><select id="financeGoalType"><option value="savings">Tabungan umum</option><option value="emergency_fund">Dana darurat</option></select><label>Target nominal (Rp)</label><input id="financeGoalAmount" type="number" min="1" required><label>Tabungan saat ini (Rp)</label><input id="financeGoalSaved" type="number" min="0" value="0"><label>Tanggal target (opsional)</label><input id="financeGoalDate" type="date"><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan target</button></div></form>`,"finance-modal");
}
async function saveFinanceGoalV172(event) {
  event.preventDefault();const target=Number($("#financeGoalAmount").value),saved=Number($("#financeGoalSaved").value||0);if(target<=0||saved<0)return toast("Nominal target tidak valid.","error");
  const {error}=await state.supabase.from("finance_goals").insert({owner_id:state.user.id,name:$("#financeGoalName").value.trim(),target_amount:target,saved_amount:saved,target_date:$("#financeGoalDate").value||null,goal_type:$("#financeGoalType")?.value||"savings"});if(error)return toast(error.message,"error");clearModal();await loadFinanceData();renderFinance();toast("Target tabungan dibuat.");
}

/* Cloud-in AI companion: expressions are selected locally from interaction state and response cues. */
const ASSISTANT_ROBOT_MOODS = Object.freeze({
  neutral: { label: "Netral", captionId: "Siap menemani kamu.", captionEn: "I'm ready when you are." },
  joyful: { label: "Bahagia", captionId: "Senang bisa membantu!", captionEn: "Happy to help!" },
  excited: { label: "Antusias", captionId: "Wah, ini menarik!", captionEn: "Oh, this is exciting!" },
  affectionate: { label: "Ramah", captionId: "Terima kasih, kamu baik!", captionEn: "That's kind of you!" },
  curious: { label: "Penasaran", captionId: "Aku sedang memahami pertanyaanmu.", captionEn: "I'm exploring your question." },
  thinking: { label: "Berpikir", captionId: "Sedang berpikir...", captionEn: "Thinking..." },
  friendly: { label: "Bersahabat", captionId: "Ada yang bisa kubantu?", captionEn: "How can I help?" },
  surprised: { label: "Terkejut", captionId: "Oh, menarik!", captionEn: "Oh, interesting!" },
  wink: { label: "Bercanda", captionId: "Hehe, aku paham.", captionEn: "Hehe, got it." },
  confused: { label: "Bingung", captionId: "Aku ingin memastikan maksudmu.", captionEn: "Let me make sure I understand." },
  angry: { label: "Kesal", captionId: "Aku melihat ada hal yang membuatmu kesal.", captionEn: "I can tell something is frustrating." },
  sad: { label: "Sedih", captionId: "Maaf, ada hal yang belum berjalan baik.", captionEn: "I'm sorry, something didn't go as planned." },
  sleepy: { label: "Santai", captionId: "Kita pelan-pelan saja.", captionEn: "Let's take it one step at a time." },
  calm: { label: "Tenang", captionId: "Baik, kita lanjut dengan tenang.", captionEn: "All right, let's continue calmly." },
  love: { label: "Suka", captionId: "Senang bisa menemani hal pentingmu.", captionEn: "I'm glad to help with what matters." },
  celebrating: { label: "Merayakan", captionId: "Berhasil! Kerja bagus!", captionEn: "Success! Nicely done!" }
});
let assistantRobotMood = "friendly";
function assistantRobotAsset(mood = assistantRobotMood) {
  const safeMood = Object.prototype.hasOwnProperty.call(ASSISTANT_ROBOT_MOODS, mood) ? mood : "friendly";
  return `/assets/robot/${safeMood}.webp?v=1.11.0`;
}
function setAssistantRobotMood(mood, caption = "") {
  assistantRobotMood = Object.prototype.hasOwnProperty.call(ASSISTANT_ROBOT_MOODS, mood) ? mood : "friendly";
  const stage = $("#assistantRobotStage");
  const image = $("#assistantRobot");
  const captionNode = $("#assistantRobotCaption");
  const config = ASSISTANT_ROBOT_MOODS[assistantRobotMood];
  const language = state.language === "en" ? "en" : "id";
  if (stage) stage.dataset.mood = assistantRobotMood;
  if (image) {
    image.src = assistantRobotAsset(assistantRobotMood);
    image.alt = `Robot Asisten AI berekspresi ${config.label.toLocaleLowerCase("id-ID")}`;
  }
  if (captionNode) captionNode.textContent = caption || (language === "en" ? config.captionEn : config.captionId);
}
function inferAssistantRobotUserMood(text) {
  const value = String(text || "").toLocaleLowerCase("id-ID");
  if (/(terima kasih|makasih|thanks|thank you|bagus sekali|keren|mantap|love you)/i.test(value)) return /love you|sayang/i.test(value) ? "love" : "affectionate";
  if (/(marah|kesal|jengkel|frustrasi)/i.test(value)) return "angry";
  if (/(bingung|tidak paham|nggak paham|gak paham)/i.test(value)) return "confused";
  if (/(sedih|kecewa|kehilangan)/i.test(value)) return "sad";
  if (/(ngantuk|mengantuk|capek|lelah)/i.test(value)) return "sleepy";
  if (/(tenang|santai|pelan-pelan)/i.test(value)) return "calm";
  if (/(netral|biasa saja|tidak apa-apa)/i.test(value)) return "neutral";
  if (/(wow|wah|serius\?|luar biasa|menakjubkan)/i.test(value)) return "surprised";
  if (/(haha|wkwk|hehe|lucu|bercanda)/i.test(value)) return "wink";
  if (/(semangat|ayo|gas|mantap banget|antusias)/i.test(value)) return "excited";
  if (/[?？]/.test(value) || /^(apa|bagaimana|kenapa|mengapa|kapan|dimana|where|what|how|why)\b/i.test(value)) return "curious";
  return "friendly";
}
function inferAssistantRobotReplyMood(text) {
  const value = String(text || "").toLocaleLowerCase("id-ID");
  if (/(gagal|terjadi kesalahan|tidak dapat dihubungi|tidak berhasil|maaf, ada kendala|error)/i.test(value)) return "sad";
  if (/(perlu saya pastikan|bisa jelaskan|maksudmu|maksud anda|belum cukup informasi|perlu klarifikasi)/i.test(value)) return "confused";
  if (/(overbudget|melewati anggaran|risiko|peringatan|mendekati batas)/i.test(value)) return "thinking";
  if (/(tercapai|sukses besar|selamat atas|target tercapai|berhasil sempurna)/i.test(value)) return "celebrating";
  if (/(berhasil|selesai|tersimpan|ditemukan \d+|saya membuka|sudah dibuka|sudah diperbarui)/i.test(value)) return "joyful";
  if (/(menarik sekali|ide bagus|kabar baik|selamat)/i.test(value)) return "excited";
  if (/[?？]/.test(value)) return "curious";
  return "friendly";
}
function createAssistantRobotAvatar(mood = assistantRobotMood) {
  const image = document.createElement("img");
  image.className = "assistant-message-bot";
  image.src = assistantRobotAsset(mood);
  image.alt = `Robot AI ${ASSISTANT_ROBOT_MOODS[mood]?.label || "bersahabat"}`;
  image.width = 34;
  image.height = 34;
  image.loading = "lazy";
  image.decoding = "async";
  return image;
}

/* AI: context is grounded in the user's own RLS-filtered local state. */
function buildAssistantContext(prompt="") {
  const text=String(prompt).toLocaleLowerCase("id-ID");
  const context={application:"Aura Cloud / Cloud-in",contextNote:"Data dihimpun dari sesi pengguna yang sedang login melalui Supabase RLS. Jangan mengasumsikan data yang tidak ada.",availableModules:["Catatan","Pinned","Foto & video","Album","Penyimpanan","Arsip","Sampah","Keuangan","Pengaturan"],snapshot:{notes:(state.storageNotesInventory||state.notes||[]).filter(n=>!n.deleted_at&&!n.is_archived).length,pinnedNotes:(state.notes||[]).filter(n=>n.is_pinned&&!n.deleted_at).length,media:(state.allMedia||[]).filter(m=>!m.is_encrypted&&!m.deleted_at&&!m.is_archived).length,photos:(state.allMedia||[]).filter(m=>m.media_type!=="video"&&!m.is_encrypted&&!m.deleted_at&&!m.is_archived).length,videos:(state.allMedia||[]).filter(m=>m.media_type==="video"&&!m.is_encrypted&&!m.deleted_at&&!m.is_archived).length,albums:(state.albums||[]).filter(a=>!a.is_encrypted&&!a.deleted_at&&!a.is_archived).map(a=>a.name),archivedNotes:(state.notes||[]).filter(n=>n.is_archived&&!n.deleted_at).length,trashedNotes:(state.notes||[]).filter(n=>n.deleted_at).length,archivedMedia:(state.allMedia||[]).filter(m=>m.is_archived&&!m.deleted_at&&!m.is_encrypted).length,trashedMedia:(state.allMedia||[]).filter(m=>m.deleted_at&&!m.is_encrypted).length,theme:state.localTheme,device:state.deviceMode}};
  if(/keuangan|uang|budget|anggaran|pengeluaran|pemasukan|saldo|transaksi|dompet|tabungan|laporan/i.test(text)) {
    const totals=financeTotals();
    const allRows=state.financeTransactions||[];
    const now=new Date();
    const monthRows=allRows.filter(row=>{const d=new Date(row.transaction_at);return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();});
    const rollingStart=new Date(now.getFullYear(),now.getMonth()-11,1);
    const rollingRows=allRows.filter(row=>new Date(row.transaction_at)>=rollingStart);
    const monthlyTrend=Array.from({length:12},(_,index)=>{
      const monthStart=new Date(now.getFullYear(),now.getMonth()-11+index,1);
      const nextMonth=new Date(monthStart.getFullYear(),monthStart.getMonth()+1,1);
      const rows=rollingRows.filter(row=>{const date=new Date(row.transaction_at);return date>=monthStart&&date<nextMonth;});
      return {month:monthStart.toISOString().slice(0,7),income:rows.filter(x=>x.type==="income").reduce((sum,x)=>sum+Number(x.amount||0),0),expense:rows.filter(x=>x.type==="expense").reduce((sum,x)=>sum+Number(x.amount||0),0),count:rows.length};
    });
    const expenseRows=monthRows.filter(x=>x.type==="expense");
    const budgetRows=(state.financeBudgets||[]).map(b=>{const spent=financeBudgetUsageV172(b);return {category:b.category,limit:Number(b.amount),period:b.period,spent,ratio:Number(b.amount)>0?spent/Number(b.amount):0,status:Number(b.amount)>0&&spent>=Number(b.amount)?"overbudget":Number(b.amount)>0&&spent>=Number(b.amount)*.8?"mendekati batas":"aman"};});
    context.finance={currency:"IDR",dataWindow:{transactionCountLoaded:allRows.length,oldestTransaction:allRows.length?allRows[allRows.length-1].transaction_at:null,newestTransaction:allRows.length?allRows[0].transaction_at:null,monthlyTrendCoverage:"12 bulan terakhir berdasarkan seluruh transaksi yang berhasil dimuat"},wallets:(state.financeWallets||[]).map(w=>({name:w.name,type:w.wallet_type,balance:Number(w.current_balance)})),totals:{currentWalletBalance:totals.balance,monthIncome:totals.income,monthExpense:totals.expense,monthNet:totals.net,monthTransactionCount:monthRows.length,rolling12MonthIncome:monthlyTrend.reduce((sum,x)=>sum+x.income,0),rolling12MonthExpense:monthlyTrend.reduce((sum,x)=>sum+x.expense,0)},monthlyTrend,expenseByCategory:Object.entries(expenseRows.reduce((acc,x)=>{acc[x.category]=(acc[x.category]||0)+Number(x.amount);return acc;},{})).map(([category,amount])=>({category,amount})).sort((a,b)=>b.amount-a.amount),budgets:budgetRows,recent:allRows.slice(0,30).map(x=>({type:x.type,title:x.title,category:x.category,amount:Number(x.amount),date:x.transaction_at,wallet:(state.financeWallets||[]).find(w=>w.id===x.wallet_id)?.name||null}))};
  }
  if(/penyimpanan|storage|file besar|ruang|foto|video|sampah|arsip/i.test(text)) {
    const all=(state.allMedia||[]).filter(x=>!x.is_encrypted);
    context.storage={stats:state.storageStats?{used:state.storageStats.used,available:state.storageStats.available,photos:state.storageStats.photoBytes,videos:state.storageStats.videoBytes,notes:state.storageStats.notesBytes,trash:state.storageStats.trashBytes,archive:state.storageStats.archiveBytes}:null,mediaCount:all.length,largestFiles:all.filter(x=>!x.deleted_at&&!x.is_archived).sort((a,b)=>Number(b.size_bytes)-Number(a.size_bytes)).slice(0,50).map(x=>({id:x.id,name:x.file_name,sizeBytes:Number(x.size_bytes||0),type:x.media_type||x.mime_type,status:x.deleted_at?"trash":x.is_archived?"archive":"active",date:x.day_key})),attachments:(state.attachments||[]).sort((a,b)=>Number(b.size_bytes)-Number(a.size_bytes)).slice(0,30).map(x=>({id:x.id,name:x.file_name,sizeBytes:Number(x.size_bytes||0),noteId:x.note_id})),encryptedVaultExcluded:true};
  }
  if(/catatan|notes|draf/i.test(text)) {
    const match=String(prompt).match(/(?:mengenai|tentang|berkaitan dengan|yang berisi|cari(?:kan)?|kata kunci)\s+["“]?(.+?)["”]?$/i);
    const query=(match?.[1]||"").trim();
    const sensitive=/(password|kata sandi|sandi|pin|token|api.?key|secret|credential)/i.test(query);
    const safe=(state.storageNotesInventory||state.notes||[]).filter(n=>!n.deleted_at&&!n.is_archived&&!/(password|kata sandi|sandi|pin|token|api.?key|secret|credential)/i.test(`${n.title||""} ${stripHTML(n.body_html||"")}`));
    const results=query&&!sensitive?safe.filter(n=>`${n.title||""} ${stripHTML(n.body_html||"")}`.toLocaleLowerCase("id-ID").includes(query.toLocaleLowerCase("id-ID"))).slice(0,15):[];
    context.notes={query,sensitiveQuery:sensitive,searchPerformedLocally:true,results:results.map(n=>({id:n.id,title:n.title,excerpt:stripHTML(n.body_html||"").slice(0,180),updatedAt:n.updated_at}))};
  }
  if(/album|foto|video|pinned|sematkan/i.test(text)) context.library={albums:(state.albums||[]).filter(a=>!a.is_encrypted&&!a.deleted_at&&!a.is_archived).map(a=>({name:a.name,mediaType:a.media_type,pinned:Boolean(a.is_pinned)})),pinnedNotes:(state.notes||[]).filter(n=>n.is_pinned&&!n.deleted_at).map(n=>({title:n.title,updatedAt:n.updated_at})).slice(0,15),pinnedMedia:(state.allMedia||[]).filter(m=>m.is_pinned&&!m.is_encrypted&&!m.deleted_at&&!m.is_archived).length};
  return context;
}
const v20BuildAssistantContextBase=buildAssistantContext;
buildAssistantContext=function(prompt=''){
  const context=v20BuildAssistantContextBase(prompt);
  if(context.finance){
    context.finance.recurring=(state.v20RecurringRules||[]).map(row=>({title:row.title,type:row.type,amount:Number(row.amount),frequency:row.frequency,nextRun:row.next_run_on,isActive:row.is_active!==false}));
    context.finance.liabilities=(state.v20Liabilities||[]).map(row=>({kind:row.kind,title:row.title,person:row.person,total:Number(row.total_amount),paid:Number(row.paid_amount),remaining:Math.max(0,Number(row.total_amount)-Number(row.paid_amount)),dueDate:row.due_date,status:row.status}));
    const expenses=(state.financeTransactions||[]).filter(row=>row.type==='expense');
    const now=new Date();const months=Array.from({length:3},(_,i)=>new Date(now.getFullYear(),now.getMonth()-i,1));
    const monthly=months.map(start=>{const end=new Date(start.getFullYear(),start.getMonth()+1,1);const rows=expenses.filter(row=>{const d=new Date(row.transaction_at);return d>=start&&d<end;});return {month:start.toISOString().slice(0,7),expense:rows.reduce((sum,row)=>sum+Number(row.amount||0),0),transactions:rows.length};}).reverse();
    const average=monthly.length?monthly.reduce((sum,row)=>sum+row.expense,0)/monthly.length:0;
    context.finance.spendingProjection={basis:'rata-rata pengeluaran tiga bulan yang tersedia; bukan jaminan atau transaksi otomatis',monthlyExpense:monthly,averageMonthlyExpense:Math.round(average),projectedMonthEnd:Math.round(average)};
  }
  if(context.storage){context.storage.exactDuplicateGroups=(state.v20DuplicateGroups||[]).slice(0,30);context.storage.duplicateAnalysisNote='Duplikat hanya berdasarkan SHA-256 pada file yang dapat dibaca dan diunduh; file privat/Vault dikecualikan.';}
  return context;
};

async function v20AnalyzeExactDuplicates(){
  if(!state.supabase||!navigator.onLine)return [];
  const items=[...(state.allMedia||[]).filter(row=>!row.is_encrypted&&!row.deleted_at).map(row=>({id:row.id,name:row.file_name||'Media',size:Number(row.size_bytes||0),mime:row.mime_type||row.media_type||'',bucket:row.bucket_id||'cloud-media',path:row.object_path,kind:'media'})),...(state.attachments||[]).map(row=>({id:row.id,name:row.file_name||'Lampiran',size:Number(row.size_bytes||0),mime:row.mime_type||'',bucket:'note-attachments',path:row.object_path,kind:'attachment'}))].filter(row=>row.path&&row.size>0&&row.size<=30*1024*1024);
  const bySize=new Map();for(const item of items){const key=`${item.size}|${item.mime}`;if(!bySize.has(key))bySize.set(key,[]);bySize.get(key).push(item);}
  const candidates=[...bySize.values()].filter(group=>group.length>1).flat();
  if(!candidates.length){state.v20DuplicateGroups=[];return [];}
  const hashes=new Map();let index=0;
  async function worker(){while(index<candidates.length){const item=candidates[index++];try{const {data,error}=await state.supabase.storage.from(item.bucket).download(item.path);if(error)continue;const buffer=await data.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',buffer);const hash=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');if(!hashes.has(hash))hashes.set(hash,[]);hashes.get(hash).push({...item,hash});}catch(error){console.warn('Duplicate scan skipped:',item.name,error);}}}
  await Promise.all(Array.from({length:Math.min(2,candidates.length)},()=>worker()));
  state.v20DuplicateGroups=[...hashes.values()].filter(group=>group.length>1).map(group=>({hash:group[0].hash,sizeBytes:group[0].size,count:group.length,files:group.map(({hash,...file})=>file)}));
  return state.v20DuplicateGroups;
}
const v20StorageAnalyzeBase=analyzeStorageWithAIV172;
analyzeStorageWithAIV172=async function(){
  try{toast('Memeriksa kandidat duplikat dengan hash lokal...','info',2200);await v20AnalyzeExactDuplicates();}
  catch(error){console.warn('Duplicate intelligence unavailable:',error);state.v20DuplicateGroups=[];}
  return v20StorageAnalyzeBase();
};

async function requestCloudAssistantV172(prompt, context, history=[]) {
  const {data,error}=await state.supabase.auth.getSession();if(error||!data?.session?.access_token)throw new Error("Sesi login tidak tersedia. Silakan login ulang.");
  const response=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({prompt,context,history})});
  const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Asisten AI tidak dapat dihubungi.");return result.answer;
}
function appendAssistantMessage(role,text) {
  const root=$("#assistantMessages");if(!root)return null;
  root.querySelector(".assistant-welcome")?.remove();
  const el=document.createElement("div");el.className=`assistant-message ${role}`;el.textContent=text;
  if(role==="assistant") {
    const row=document.createElement("div");row.className="assistant-message-row assistant";
    row.append(createAssistantRobotAvatar(),el);root.append(row);
  } else root.append(el);
  requestAnimationFrame(()=>{root.scrollTo({top:root.scrollHeight,behavior:"smooth"});});
  return el;
}
async function routeAssistantIntentV172(prompt) {
  const text=prompt.toLocaleLowerCase("id-ID");
  const noteMatch=prompt.match(/(?:tampilkan|cari|buka|temukan)\s+(?:catatan\s+)?(?:saya\s*)?(?:mengenai|tentang|yang berisi|dengan kata kunci)?\s*["“]?(.+?)["”]?$/i);
  if(/catatan/.test(text)&&noteMatch) {
    const query=noteMatch[1].trim();
    const allRows=await fetchAllCloudRows(()=>state.supabase.from("notes").select("*") );
    const needle=query.toLocaleLowerCase("id-ID");
    state.assistantNoteSearchResults=allRows.filter(note=>!note.deleted_at&&!note.is_archived&&`${note.title||""} ${stripHTML(note.body_html||"")}`.toLocaleLowerCase("id-ID").includes(needle));
    state.noteSearch=query;switchView("notes");const input=$("#notesSearch");if(input)input.value=query;renderNotes();
    return `Saya membuka Catatan dan mencari “${query}” langsung di perangkat. Ditemukan ${state.assistantNoteSearchResults.length} catatan yang cocok. Isi catatan tidak dikirim ke layanan AI.`;
  }
  if(/buka|tampilkan|masuk ke|lihat/.test(text)) {
    if(/laporan keuangan|laporan transaksi/.test(text)){switchView("finance");openFinancePageV172("reports");return "Saya membuka Laporan Keuangan. Gunakan filter periode dan kategori pada halaman tersebut.";}
    if(/riwayat transaksi|semua transaksi/.test(text)){switchView("finance");openFinancePageV172("transactions");return "Saya membuka Riwayat Transaksi.";}
    if(/anggaran|budget/.test(text)){switchView("finance");openFinancePageV172("settings");return "Saya membuka Pengaturan Keuangan, bagian pengelolaan anggaran.";}
    if(/dompet|wallet/.test(text)){switchView("finance");openFinancePageV172("wallets");return "Saya membuka halaman Dompet.";}
    if(/keuangan/.test(text)){switchView("finance");return "Saya membuka dashboard Keuangan.";}
    if(/penyimpanan|storage/.test(text)){switchView("storage");return "Saya membuka halaman Penyimpanan.";}
    if(/arsip/.test(text)){switchView("archive");return "Saya membuka Arsip.";}
    if(/sampah/.test(text)){switchView("trash");return "Saya membuka Sampah.";}
    if(/pinned|sematkan/.test(text)){switchView("pinned");return "Saya membuka Pinned.";}
    if(/foto|video|galeri|album/.test(text)){switchView("gallery");return "Saya membuka Galeri Foto & Video. Pilih album untuk melanjutkan.";}
    if(/pengaturan keuangan|setting keuangan/.test(text)){switchView("finance");openFinancePageV172("settings");return "Saya membuka Pengaturan Keuangan.";}
    if(/pengaturan/.test(text)){switchView("settings");return "Saya membuka Pengaturan.";}
    if(/draf|draft/.test(text)){switchView("drafts");return "Saya membuka daftar Draf Catatan.";}
    if(/foto pribadi|ruang pribadi|private vault/.test(text)){return "Ruang Pribadi memerlukan autentikasi lokal. Buka menu Foto → tahan → Pribadi, lalu masukkan PIN. Saya tidak dapat membuka atau membaca isi Vault.";}
  }
  return "";
}
async function askAssistant(prompt) {
  const clean=String(prompt||"").trim();if(!clean)return;
  setAssistantRobotMood(inferAssistantRobotUserMood(clean));
  appendAssistantMessage("user",clean);
  const routed=await routeAssistantIntentV172(clean);
  if(routed){setAssistantRobotMood(inferAssistantRobotReplyMood(routed));appendAssistantMessage("assistant",routed);return;}
  setAssistantRobotMood("thinking");
  appendAssistantMessage("assistant",state.language==="en"?"Reading your Cloud-in context...":"Sedang membaca konteks Cloud-in...");
  const context=buildAssistantContext(clean);
  try {
    const history=(state.assistantHistory||[]).slice(-8).map(m=>({role:m.role,content:String(m.content||"").slice(0,1200)}));
    const answer=await requestCloudAssistantV172(clean,context,history);
    $("#assistantMessages")?.lastElementChild?.remove();
    setAssistantRobotMood(inferAssistantRobotReplyMood(answer));
    appendAssistantMessage("assistant",answer);
    state.assistantHistory.push({role:"user",content:clean},{role:"assistant",content:answer});
    if(state.assistantHistory.length>20)state.assistantHistory=state.assistantHistory.slice(-20);
  } catch(error) {
    $("#assistantMessages")?.lastElementChild?.remove();
    setAssistantRobotMood("sad");
    appendAssistantMessage("assistant",error.message||"Terjadi kesalahan saat menghubungi AI.");
  }
}
function resetAssistantChatV172() {
  state.assistantHistory=[];
  setAssistantRobotMood("friendly");
  const root=$("#assistantMessages");if(root)root.innerHTML=`<div class="assistant-welcome"><h2>${state.language==="en"?"How can I help you?":"Ada yang bisa saya bantu?"}</h2><p>${state.language==="en"?"The assistant uses only relevant Cloud-in context. Private Vault and credentials are never shared.":"Asisten menggunakan data Cloud-in sesuai pertanyaan. Ruang Pribadi dan kredensial tidak pernah dikirim."}</p></div>`;
  $("#assistantInput")?.focus();
}

/* AI-assisted Smart Cleanup: the model explains the metadata; selectable IDs always come from local RLS data. */
function buildStorageCandidatesV172() {
  const candidates=[];
  for(const item of state.allMedia||[]) {
    if(item.is_encrypted||item.deleted_at||item.is_archived)continue;
    candidates.push({kind:"media",id:item.id,name:item.file_name||"Media tanpa nama",size:Number(item.size_bytes||0),type:item.media_type||item.mime_type||"file",date:item.day_key||""});
  }
  const attachmentByNote=new Map();
  for(const file of state.attachments||[]) attachmentByNote.set(file.note_id,(attachmentByNote.get(file.note_id)||0)+Number(file.size_bytes||0));
  for(const note of state.storageNotesInventory||state.notes||[]) {
    if(note.deleted_at||note.is_archived)continue;
    const bodyBytes=new TextEncoder().encode(`${note.title||""}${note.body_html||""}`).length;
    const attachmentBytes=attachmentByNote.get(note.id)||0;
    const bytes=bodyBytes+attachmentBytes;
    if(bytes>=4096)candidates.push({kind:"note",id:note.id,name:note.title||"Catatan dengan lampiran",size:bytes,type:attachmentBytes?"catatan + lampiran":"catatan teks",date:note.updated_at||note.created_at||""});
  }
  return candidates.sort((a,b)=>b.size-a.size).slice(0,80);
}
let storageAiNotificationTimerV194 = null;
let storageAiNotificationCloseTimerV195 = null;
function clearStorageAiNotificationTimerV194() {
  if (storageAiNotificationTimerV194) window.clearTimeout(storageAiNotificationTimerV194);
  storageAiNotificationTimerV194 = null;
}
function dismissStorageAiNotificationV194({ rerender = false } = {}) {
  clearStorageAiNotificationTimerV194();
  if (storageAiNotificationCloseTimerV195) window.clearTimeout(storageAiNotificationCloseTimerV195);
  storageAiNotificationCloseTimerV195 = null;
  state.storageAiResults = null;
  state.storageAiExpanded = false;
  state.storageAiClosing = false;
  state.storageAiNoticeOpened = false;
  state.storageAiSelectMode = false;
  state.storageAiSelected = new Set();
  state.storageAiTrashConfirmOpen = false;
  state.storageAiTrashProcessing = false;
  state.storageAiTrashConfirmError = "";
  const floatRoot = $("#floatingResultRoot");
  if (floatRoot) floatRoot.replaceChildren();
  $("#storageContent .storage-ai-results")?.remove();
  updateTopbarControls();
  if (rerender && state.activeView === "storage") renderStorage();
}
function closeStorageAiNotificationWithSuctionV195({ rerender = true } = {}) {
  if (!state.storageAiResults || state.storageAiClosing) return;
  clearStorageAiNotificationTimerV194();
  state.storageAiClosing = true;
  const shell = $("#floatingResultRoot .storage-ai-float-shell");
  const pill = $("#floatingResultRoot .storage-ai-float-pill");
  if (pill) {
    pill.classList.add("is-expiring");
    storageAiNotificationCloseTimerV195 = window.setTimeout(() => dismissStorageAiNotificationV194({ rerender }), 180);
    return;
  }
  if (shell) {
    shell.classList.add("is-closing");
    shell.setAttribute("aria-hidden", "true");
    storageAiNotificationCloseTimerV195 = window.setTimeout(() => dismissStorageAiNotificationV194({ rerender }), 245);
    return;
  }
  dismissStorageAiNotificationV194({ rerender });
}
function scheduleStorageAiNotificationExpiryV194() {
  clearStorageAiNotificationTimerV194();
  state.storageAiNoticeOpened = false;
  state.storageAiClosing = false;
  storageAiNotificationTimerV194 = window.setTimeout(() => {
    if (state.storageAiExpanded || state.storageAiNoticeOpened) return;
    closeStorageAiNotificationWithSuctionV195({ rerender: state.activeView === "storage" });
  }, 10000);
}

async function analyzeStorageWithAIV172() {
  if(state.storageAiBusy)return;
  clearStorageAiNotificationTimerV194();
  state.storageAiBusy=true;state.storageAiResults=null;state.storageAiExpanded=false;state.storageAiClosing=false;state.storageAiNoticeOpened=false;state.storageAiSelectMode=false;state.storageAiSelected=new Set();state.storageAiTrashConfirmOpen=false;state.storageAiTrashProcessing=false;state.storageAiTrashConfirmError="";renderStorage();
  try {
    await refreshStorageStats();
    const candidates=buildStorageCandidatesV172();
    const trashMedia=(state.allMedia||[]).filter(x=>x.deleted_at&&!x.is_encrypted);
    const inventoryNotes=state.storageNotesInventory||state.notes||[];
    const trashNotes=inventoryNotes.filter(x=>x.deleted_at);
    const totalTrashBytes=trashMedia.reduce((s,x)=>s+Number(x.size_bytes||0),0)+(state.attachments||[]).filter(a=>trashNotes.some(n=>n.id===a.note_id)).reduce((s,a)=>s+Number(a.size_bytes||0),0);
    const context={task:"storage_cleanup_analysis",inventory:candidates.map(({kind,id,name,size,type,date})=>({kind,id,name,sizeBytes:size,type,date})),trash:{mediaCount:trashMedia.length,noteCount:trashNotes.length,estimatedBytes:totalTrashBytes},archive:{mediaCount:(state.allMedia||[]).filter(x=>x.is_archived&&!x.deleted_at&&!x.is_encrypted).length,noteCount:inventoryNotes.filter(x=>x.is_archived&&!x.deleted_at).length},privacy:{encryptedVaultExcluded:true,fileContentsNotRead:true}};
    const prompt="Analisis seluruh inventaris metadata yang disediakan dari hasil pembacaan Supabase bertahap. Gunakan hanya nama, ukuran, jenis, tanggal, dan status yang benar-benar ada. Beri prioritas pada media berukuran besar, catatan/lampiran besar, arsip yang tidak aktif, dan kapasitas sampah yang masih terpakai. Bedakan kandidat aktif yang dapat dipilih untuk dipindahkan ke sampah dari item yang sudah berada di sampah. Jangan mengarang nama, ukuran, atau penghematan. Nyatakan estimasi penghematan dari jumlah byte yang benar-benar tersedia, dan ingatkan pengguna agar meninjau pilihan sebelum pemindahan.";
    const answer=await requestCloudAssistantV172(prompt,context,[]);
    state.storageAiResults={answer,candidates,trashBytes:totalTrashBytes,createdAt:new Date().toISOString()};
    state.storageAiExpanded=false;
    state.storageAiClosing=false;state.storageAiNoticeOpened=false;
    state.storageAiSelectMode=false;state.storageAiSelected=new Set();
    scheduleStorageAiNotificationExpiryV194();
    toast("Analisis AI penyimpanan selesai.");
  } catch(error) { state.storageAiResults=null;toast(error.message||"Analisis AI gagal.","error"); }
  finally {state.storageAiBusy=false;renderStorage();updateTopbarControls();}
}
const renderStorageV170 = renderStorage;
renderStorage = function() {
  renderStorageV170();
  const root=$("#storageContent");if(!root)return;
  const advisor=root.querySelector(".storage-advisor");
  if(advisor) {
    const old=advisor.querySelector("[data-storage-ai-button]");old?.remove();
    const actions=document.createElement("div");actions.className="storage-ai-actions";
    actions.innerHTML=`<button class="primary-button liquid" data-action="storage-ai-analyze" data-storage-ai-button ${state.storageAiBusy?"disabled":""}>${iconMarkup(state.storageAiBusy?"refresh":"sparkles")}<span>${state.storageAiBusy?"Menganalisis...":"Analisa AI"}</span></button><small>AI menilai metadata file, ukuran, arsip, dan sampah. Isi file tidak dibaca.</small>`;
    advisor.append(actions);hydrateIcons(actions);
  }
  root.querySelector(".storage-ai-results")?.remove();
  if(state.storageAiResults) {
    const selected=state.storageAiSelected||new Set();
    const candidateMarkup=state.storageAiResults.candidates.map(item=>`<label class="storage-ai-file ${selected.has(`${item.kind}:${item.id}`)?"is-selected":""}"><input type="checkbox" data-storage-ai-item="${escapeHTML(item.kind)}:${escapeHTML(item.id)}" ${state.storageAiSelectMode?"":"disabled"} ${selected.has(`${item.kind}:${item.id}`)?"checked":""}><span class="storage-ai-file-icon">${iconMarkup(item.kind==="note"?"note":item.type.includes("video")?"video":"file")}</span><span class="storage-ai-file-meta"><b>${escapeHTML(item.name)}</b><small>${escapeHTML(item.type)} · ${item.date?escapeHTML(formatDate(item.date)):""}</small></span><strong>${humanSize(item.size)}</strong></label>`).join("");
    const panel=document.createElement("article");panel.className="storage-ai-results glass-panel";
    panel.innerHTML=`<div class="finance-panel-head"><div><span class="eyebrow">AI STORAGE REVIEW</span><h2>Hasil analisis</h2><small>${escapeHTML(formatDate(state.storageAiResults.createdAt))}</small></div><button class="icon-button liquid" data-action="storage-ai-clear" aria-label="Tutup hasil">${iconMarkup("close")}</button></div><p class="storage-ai-answer">${escapeHTML(state.storageAiResults.answer)}</p><div class="storage-ai-result-head"><b>File terbesar yang bisa ditinjau</b><span>${state.storageAiResults.candidates.length} kandidat</span></div>${candidateMarkup||'<p class="muted">Tidak ditemukan file aktif untuk ditinjau.</p>'}`;
    root.append(panel);hydrateIcons(panel);
  }
};
const updateTopbarControlsV170 = updateTopbarControls;
updateTopbarControls = function() {
  updateTopbarControlsV170();
  const button=$("#topbarSelectButton");
  const available=state.activeView==="storage"&&Boolean(state.storageAiResults?.candidates?.length);
  if(available&&button) {
    button.classList.remove("is-hidden");button.classList.toggle("is-active",state.storageAiSelectMode);
    button.innerHTML=`${iconMarkup(state.storageAiSelectMode?"check":"checkSquare")}<span class="topbar-tool-label">${state.storageAiSelectMode?"Selesai":"Pilih"}</span>`;
    button.setAttribute("aria-label",state.storageAiSelectMode?"Selesai memilih file analisis":"Pilih file hasil analisis AI");
    hydrateIcons(button);
  }
};
const toggleTopbarSelectionV170 = toggleTopbarSelection;
toggleTopbarSelection = function() {
  if(state.activeView==="storage"&&state.storageAiResults) {
    if (!state.storageAiExpanded) {
      clearStorageAiNotificationTimerV194();
      state.storageAiNoticeOpened = true;
      state.storageAiExpanded = true;
    }
    state.storageAiSelectMode=!state.storageAiSelectMode;
    state.storageAiSelected=new Set();
    if(state.storageAiExpanded && !$("#floatingResultRoot .storage-ai-float-card")) {
      renderStorage();
    } else {
      syncStorageAiSelectionUIV194();
    }
    updateTopbarControls();
    return;
  }
  return toggleTopbarSelectionV170();
};
function storageAiTrashConfirmMarkupV196() {
  const count = state.storageAiSelected?.size || 0;
  const busy = Boolean(state.storageAiTrashProcessing);
  return `<section class="storage-ai-trash-confirm" role="alertdialog" aria-modal="false" aria-busy="${busy}" aria-labelledby="storageAiTrashConfirmTitle" aria-describedby="storageAiTrashConfirmDescription">
    <div class="storage-ai-trash-confirm-head"><span class="storage-ai-trash-confirm-icon">${iconMarkup("trash")}</span><div><span class="eyebrow">KONFIRMASI</span><h3 id="storageAiTrashConfirmTitle">Pindahkan ke Sampah?</h3></div></div>
    <p id="storageAiTrashConfirmDescription">${count} item terpilih akan dipindahkan ke Sampah. File tidak dihapus permanen dan masih dapat dipulihkan.</p>
    ${state.storageAiTrashConfirmError ? `<p class="storage-ai-trash-confirm-error" role="alert">${escapeHTML(state.storageAiTrashConfirmError)}</p>` : ""}
    <div class="storage-ai-trash-confirm-actions"><button type="button" class="secondary-button liquid" data-action="storage-ai-trash-confirm-cancel" ${busy?"disabled":""}>Batal</button><button type="button" class="danger-button liquid" data-action="storage-ai-trash-confirm-yes" ${busy||!count?"disabled":""}>${iconMarkup(busy?"refresh":"trash")} ${busy?"Memindahkan...":"Ya, pindahkan ke Sampah"}</button></div>
  </section>`;
}
function openStorageAiTrashConfirmV196() {
  const selected = state.storageAiSelected || new Set();
  if (!selected.size) return toast("Pilih minimal satu file terlebih dahulu.", "error");
  const card = $("#floatingResultRoot .storage-ai-float-card");
  if (!card) return;
  state.storageAiTrashConfirmOpen = true;
  state.storageAiTrashProcessing = false;
  state.storageAiTrashConfirmError = "";
  card.querySelector(".storage-ai-trash-confirm")?.remove();
  card.insertAdjacentHTML("afterbegin", storageAiTrashConfirmMarkupV196());
  hydrateIcons(card.querySelector(".storage-ai-trash-confirm"));
}
function closeStorageAiTrashConfirmV196() {
  if (state.storageAiTrashProcessing) return;
  state.storageAiTrashConfirmOpen = false;
  state.storageAiTrashConfirmError = "";
  $("#floatingResultRoot .storage-ai-trash-confirm")?.remove();
}
async function moveStorageAISelectionToTrashV172() {
  openStorageAiTrashConfirmV196();
}
async function confirmStorageAISelectionTrashV196() {
  if (state.storageAiTrashProcessing) return;
  const selected=[...(state.storageAiSelected||new Set())].map(key=>{const [kind,...parts]=key.split(":");return {kind,id:parts.join(":")};});
  if(!selected.length)return closeStorageAiTrashConfirmV196();
  state.storageAiTrashProcessing = true;
  state.storageAiTrashConfirmError = "";
  const confirmPanel = $("#floatingResultRoot .storage-ai-trash-confirm");
  if (confirmPanel) confirmPanel.outerHTML = storageAiTrashConfirmMarkupV196();
  hydrateIcons($("#floatingResultRoot .storage-ai-trash-confirm"));
  const now=new Date().toISOString();
  const mediaIds=selected.filter(x=>x.kind==="media").map(x=>x.id),noteIds=selected.filter(x=>x.kind==="note").map(x=>x.id);
  let failure = null;
  try {
    if(mediaIds.length){const {error}=await state.supabase.from("photos").update({deleted_at:now,is_archived:false}).in("id",mediaIds).eq("is_encrypted",false);if(error)failure=error;}
    if(!failure && noteIds.length){const {error}=await state.supabase.from("notes").update({deleted_at:now,is_archived:false}).in("id",noteIds);if(error)failure=error;}
  } catch (error) {
    failure = error;
  }
  if(failure) {
    state.storageAiTrashProcessing = false;
    state.storageAiTrashConfirmError = `Pemindahan belum selesai: ${failure.message || "koneksi terputus"}. Periksa Sampah dan coba lagi bila masih diperlukan.`;
    const panel = $("#floatingResultRoot .storage-ai-trash-confirm");
    if (panel) panel.outerHTML = storageAiTrashConfirmMarkupV196();
    hydrateIcons($("#floatingResultRoot .storage-ai-trash-confirm"));
    return;
  }
  state.storageAiTrashProcessing = false;
  state.storageAiTrashConfirmOpen = false;
  state.storageAiTrashConfirmError = "";
  state.storageAiSelected = new Set();
  state.storageAiSelectMode = false;
  await Promise.all([loadNotes(),loadAllMedia()]);
  await refreshStorageStats();
  renderStorage();
  updateTopbarControls();
  toast(`${selected.length} item berhasil dipindahkan ke Sampah.`);
  closeStorageAiNotificationWithSuctionV195({rerender:true});
}

/* Hide free-text search on Pinned: pinned is a mixed library filtered by content type instead. */
const renderNotesV172 = renderNotes;
renderNotes = function() {
  renderNotesV172();
  $("#notesView")?.classList.toggle("is-pinned-view",state.activeView==="pinned");
};

/* Navigation and event wiring for the new finance pages and assistant controls. */
document.addEventListener("click",async event=>{
  const page=event.target.closest("[data-finance-page]");
  if(page){event.preventDefault();openFinancePageV172(page.dataset.financePage);return;}
  const action=event.target.closest("[data-action]")?.dataset.action;
  if(action==="finance-back"){backFinancePageV172();return;}
  if(action==="finance-refresh"){await loadFinanceData();renderFinance();return;}
  if(action==="finance-category-add"){financeCategoryModalV172();return;}
  if(action==="finance-category-edit"){financeCategoryModalV172(state.financeCategoryRows.find(row=>row.id===event.target.closest("[data-id]")?.dataset.id));return;}
  if(action==="finance-category-delete"){await deleteFinanceCategoryV172(event.target.closest("[data-id]")?.dataset.id);return;}
  if(action==="finance-budget-delete") {const id=event.target.closest("[data-id]")?.dataset.id;const ok=await confirmDialog("Hapus anggaran?","Batas anggaran ini akan dihapus. Riwayat transaksi tidak berubah.","Hapus anggaran");if(ok){const {error}=await state.supabase.from("finance_budgets").delete().eq("id",id);if(error)toast(error.message,"error");else{await loadFinanceData();renderFinance();toast("Anggaran dihapus.");}}return;}
  if(action==="finance-goal-add"){financeGoalModalV172();return;}
  if(action==="finance-goal-delete"){const id=event.target.closest("[data-id]")?.dataset.id;const ok=await confirmDialog("Hapus target tabungan?","Target ini akan dihapus.","Hapus target");if(ok){const {error}=await state.supabase.from("finance_goals").delete().eq("id",id);if(error)toast(error.message,"error");else{await loadFinanceData();renderFinance();toast("Target dihapus.");}}return;}
  if(action==="finance-delete-transaction"){await deleteFinanceTransactionV172(event.target.closest("[data-id]")?.dataset.id);return;}
  if(action==="finance-ai-analyze"){switchView("assistant");await askAssistant("Analisis keuangan saya berdasarkan seluruh ringkasan transaksi, saldo dompet, tren pengeluaran kategori, dan anggaran. Jelaskan risiko overbudget berdasarkan data yang tersedia.");return;}
  if(action==="assistant-reset"){resetAssistantChatV172();return;}
  if(action==="storage-ai-analyze"){await analyzeStorageWithAIV172();return;}
  if(action==="storage-ai-clear"){dismissStorageAiNotificationV194({rerender:true});return;}
  if(action==="storage-ai-cancel"){state.storageAiSelectMode=false;state.storageAiSelected=new Set();syncStorageAiSelectionUIV194();updateTopbarControls();return;}
  if(action==="storage-ai-trash-selected"){await moveStorageAISelectionToTrashV172();return;}
  if(action==="storage-ai-trash-confirm-cancel"){closeStorageAiTrashConfirmV196();return;}
  if(action==="storage-ai-trash-confirm-yes"){await confirmStorageAISelectionTrashV196();return;}
},true);
document.addEventListener("click",event=>{
  const iconChoice=event.target.closest("[data-finance-icon]");
  if(iconChoice){const value=iconChoice.dataset.financeIcon;$("#financeCategoryIcon").value=value;$$('[data-finance-icon]').forEach(node=>node.classList.toggle("is-active",node===iconChoice));}
  const period=event.target.closest("[data-finance-period]");
  if(period){state.financeReportMode=period.dataset.financePeriod;renderFinance();}
},true);
document.addEventListener("change",event=>{
  const t=event.target;
  if(t.id==="financeTxType"){state.financeTxType=t.value;renderFinance();}
  if(t.id==="financeTxCategory"){state.financeTxCategory=t.value;renderFinance();}
  if(t.id==="financeReportCategory"){state.financeReportCategory=t.value;renderFinance();}
  if(t.id==="financeReportFrom"){state.financeReportFrom=t.value;}
  if(t.id==="financeReportTo"){state.financeReportTo=t.value;}
  if(t.matches("[data-storage-ai-item]")){
    const key=t.dataset.storageAiItem;
    if(t.checked)state.storageAiSelected.add(key);else state.storageAiSelected.delete(key);
    t.closest(".storage-ai-file")?.classList.toggle("is-selected",t.checked);
    syncStorageAiSelectionUIV194();
    updateTopbarControls();
  }
},true);
document.addEventListener("submit",async event=>{
  if(event.target.id==="financeCategoryForm"){await saveFinanceCategoryV172(event);return;}
  if(event.target.id==="financeGoalForm"){await saveFinanceGoalV172(event);return;}
},true);

document.addEventListener("input",event=>{
  if(event.target.id==="financeReportFrom"){state.financeReportFrom=event.target.value;}
  if(event.target.id==="financeReportTo"){state.financeReportTo=event.target.value;}
},true);
document.addEventListener("change",event=>{
  if(event.target.id==="financeReportFrom"||event.target.id==="financeReportTo")renderFinance();
},true);


// Navigation into Finance always starts from its compact dashboard; internal subpages keep their own back stack.
Object.assign(CLOUDIN_ICONS, {
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>'
});
const switchViewV172 = switchView;
switchView = function(view, load=true) {
  if(view==="finance" && state.activeView!=="finance") {
    state.financePage="dashboard";
    state.financePageStack=[];
  }
  return switchViewV172(view,load);
};



function animateCloudinViewV190(view) {
  const panel = $(`#${view}View`);
  if (!panel || panel.classList.contains("is-hidden") || !panel.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const origin = state.navigationAnchor?.getBoundingClientRect?.();
  const box = panel.getBoundingClientRect();
  const x = origin ? Math.max(0, Math.min(1, (origin.left + origin.width / 2 - box.left) / Math.max(1, box.width))) : 0.5;
  const y = origin ? Math.max(0, Math.min(1, (origin.top + origin.height / 2 - box.top) / Math.max(1, box.height))) : 0.14;
  panel.animate([
    { opacity: 0, transform: `translate3d(0,10px,0) scale(.985)`, borderRadius: "34px", clipPath: `circle(0% at ${x*100}% ${y*100}%)` },
    { opacity: 1, transform: "translate3d(0,0,0) scale(1)", borderRadius: "0px", clipPath: "circle(150% at 50% 50%)" }
  ], { duration: 255, easing: "cubic-bezier(.2,.85,.25,1)", fill: "both" });
  state.navigationAnchor = null;
}

/* ============================== AURA CLOUD v1.9 DASHBOARD ============================== */
function renderDashboardV190() {
  const root = $("#dashboardContent");
  if (!root) return;
  const activeNotes = (state.notes || []).filter((item) => !item.deleted_at && !item.is_archived);
  const activeMedia = (state.allMedia || []).filter((item) => !item.is_encrypted && !item.deleted_at && !item.is_archived);
  const photos = activeMedia.filter((item) => (item.media_type || item.mime_type || "").startsWith("image/") || item.media_type === "image").length;
  const videos = activeMedia.length - photos;
  const used = Number(state.storageStats?.used || 0);
  const quota = Number(state.storageQuotaBytes || 0);
  const latestNotes = activeNotes.slice(0, 3).map((note) => `<button class="dashboard-recent-row liquid" data-action="open-note" data-id="${escapeHTML(note.id)}"><span class="dashboard-recent-icon">${iconMarkup("note")}</span><span><b>${escapeHTML(note.title || "Catatan tanpa judul")}</b><small>${escapeHTML(formatDate(note.updated_at || note.created_at))}</small></span><span class="dashboard-row-arrow">${iconMarkup("chevronRight")}</span></button>`).join("");
  const latestDays = (state.photoDays || []).slice(0, 3).map((day) => `<button class="dashboard-day-row liquid" data-view="gallery"><span class="dashboard-day-icon">${iconMarkup("gallery")}</span><span><b>${escapeHTML(dateLabel(day.day_key))}</b><small>${Number(day.photo_count || 0)} media · ${escapeHTML(dateShort(day.day_key))}</small></span><span class="dashboard-row-arrow">${iconMarkup("chevronRight")}</span></button>`).join("");
  const userName = escapeHTML((state.user?.email || "Admin").split("@")[0].replace(/[._-]+/g," "));
  const now = new Intl.DateTimeFormat(state.language === "en" ? "en-US" : "id-ID", { weekday:"long", day:"numeric", month:"long", year:"numeric" }).format(new Date());
  root.innerHTML = `
    <section class="dashboard-hero glass-panel"><div class="dashboard-hero-copy"><span class="eyebrow"><i class="live-dot"></i> PERSONAL CLOUD</span><h2>Halo, ${userName}.</h2><p>Ruang digitalmu siap digunakan. Lanjutkan aktivitas dari satu tempat.</p><small>${escapeHTML(now)}</small></div><div class="dashboard-hero-art" aria-hidden="true"><img src="/assets/icons/cloudin-512.png" alt=""></div></section>
    <section class="dashboard-stat-grid" aria-label="Ringkasan Cloud-in">
      <button class="dashboard-stat-card glass-panel liquid" data-view="notes"><span class="dashboard-stat-icon">${iconMarkup("note")}</span><small>Catatan aktif</small><strong>${activeNotes.length}</strong><span class="dashboard-stat-foot">Lihat catatan ${iconMarkup("chevronRight")}</span></button>
      <button class="dashboard-stat-card glass-panel liquid" data-view="gallery"><span class="dashboard-stat-icon">${iconMarkup("gallery")}</span><small>Foto &amp; video</small><strong>${activeMedia.length}</strong><span class="dashboard-stat-foot">${photos} foto · ${videos} video</span></button>
      <button class="dashboard-stat-card glass-panel liquid" data-view="storage"><span class="dashboard-stat-icon">${iconMarkup("cloud")}</span><small>Penyimpanan terpakai</small><strong>${humanSize(used)}</strong><span class="dashboard-stat-foot">dari ${humanSize(quota)} · ${quota?Math.min(100,used/quota*100).toFixed(0):0}%</span></button>
      <button class="dashboard-stat-card glass-panel liquid" data-view="finance"><span class="dashboard-stat-icon">${iconMarkup("wallet")}</span><small>Keuangan</small><strong>Buka</strong><span class="dashboard-stat-foot">Dompet, transaksi, laporan</span></button>
    </section>
    <section class="dashboard-shortcuts"><div class="dashboard-section-head"><div><span class="eyebrow">QUICK ACCESS</span><h2>Pintasan</h2></div></div><div class="dashboard-shortcut-grid">
      <button class="dashboard-shortcut glass-panel liquid" data-view="notes"><span>${iconMarkup("note")}</span><b>Catatan</b><small>Ide dan hal penting</small></button>
      <button class="dashboard-shortcut glass-panel liquid" data-view="gallery"><span>${iconMarkup("gallery")}</span><b>Foto &amp; video</b><small>Kenangan dan album</small></button>
      <button class="dashboard-shortcut glass-panel liquid" data-view="finance"><span>${iconMarkup("wallet")}</span><b>Keuangan</b><small>Atur pemasukan dan pengeluaran</small></button>
      <button class="dashboard-shortcut glass-panel liquid" data-view="assistant"><span>${iconMarkup("sparkles")}</span><b>Asisten AI</b><small>Tanya dan analisis cloud</small></button>
      <button class="dashboard-shortcut glass-panel liquid" data-view="pinned"><span>${iconMarkup("pin")}</span><b>Pinned</b><small>Akses item penting</small></button>
      <button class="dashboard-shortcut glass-panel liquid" data-view="storage"><span>${iconMarkup("cloud")}</span><b>Penyimpanan</b><small>Kelola ruang cloud</small></button>
    </div></section>
    <section class="dashboard-lower-grid"><article class="dashboard-panel glass-panel"><div class="dashboard-section-head"><div><span class="eyebrow">RECENT NOTES</span><h2>Catatan terbaru</h2></div><button class="text-action" data-view="notes">Lihat semua</button></div>${latestNotes || `<p class="dashboard-empty">Belum ada catatan. Mulai dengan membuat catatan pertamamu.</p>`}</article><article class="dashboard-panel glass-panel"><div class="dashboard-section-head"><div><span class="eyebrow">RECENT MEMORIES</span><h2>Aktivitas galeri</h2></div><button class="text-action" data-view="gallery">Buka galeri</button></div>${latestDays || `<p class="dashboard-empty">Belum ada foto atau video yang diunggah.</p>`}</article></section>
    <section class="dashboard-ai-banner glass-panel"><span class="dashboard-ai-icon">${iconMarkup("sparkles")}</span><div><b>Butuh bantuan mengelola Cloud-in?</b><p>Asisten AI dapat membantu mencari catatan, menganalisis penyimpanan, dan membaca ringkasan keuangan.</p></div><button class="secondary-button liquid" data-view="assistant">Buka Asisten AI</button></section>`;
  hydrateIcons(root);
  const date = $("#dashboardDate"); if (date) date.textContent = now;
}

/* Aura Cloud mobile navigation fix: one deterministic route owner for every view. */
const legacySwitchViewCore = switchViewBeforeVaultAndBulkCleanup;
let financeViewLoadSequence = 0;
switchView = function(view, load = true) {
  const isDashboard = view === "dashboard";
  const isFinance = view === "finance";
  const isAssistant = view === "assistant";
  const isNewModule = isFinance || isAssistant || isDashboard;
  const enteringFinance = isFinance && state.activeView !== "finance";

  // Keep Vault and bulk-selection cleanup identical regardless of device or entry point.
  const leavingPrivate = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted) && (view !== "gallery" || (view === "gallery" && load));
  if (leavingPrivate && typeof lockVaultAndScrubMemory === "function") {
    lockVaultAndScrubMemory();
    if (view !== "gallery") {
      void loadPhotoDays().catch((error) => console.warn("Public gallery refresh after Vault:", error));
    }
  }
  if (state.bulkMode) {
    state.bulkMode = false;
    state.bulkScope = null;
    state.bulkSelection?.clear();
    document.body.classList.remove("bulk-selection-mode");
  }

  if (!isNewModule) {
    $("#dashboardView")?.classList.add("is-hidden");
    $("#financeView")?.classList.add("is-hidden");
    $("#assistantView")?.classList.add("is-hidden");
    const result = legacySwitchViewCore(view, load);
    localStorage.setItem("cloudin-last-view", view);
    animateCloudinViewV190(view);
    updateTopbarControls();
    return result;
  }

  state.selectionMode = false;
  state.selectedDays?.clear();
  state.selectedPhotos?.clear();
  document.body.classList.remove("selection-mode");
  $("#selectionBar")?.classList.add("is-hidden");
  cancelMoreMenu();
  $("#sidebar")?.classList.remove("is-open");

  // Explicitly show exactly one panel. This avoids depending on the legacy router,
  // which predates Finance and Assistant and only knows the original page set.
  $$(".view-panel").forEach((panel) => {
    panel.classList.toggle("is-hidden", panel.id !== `${view}View`);
  });
  state.activeView = view;
  $$(".nav-link[data-view], .dock-btn[data-view]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === view);
  });
  $("#breadcrumbTitle").textContent = isFinance ? "Keuangan" : "Asisten AI";

  if (isDashboard) {
    const wasPrivate = Boolean(state.privateGallery || state.currentAlbum?.is_encrypted);
    if (wasPrivate && typeof lockVaultAndScrubMemory === "function") {
      lockVaultAndScrubMemory();
      void loadPhotoDays().catch((error) => console.warn("Public gallery refresh:", error));
    }
    state.activeView = "dashboard";
    $$(".view-panel").forEach((panel) => panel.classList.toggle("is-hidden", panel.id !== "dashboardView"));
    $$(".nav-link[data-view]").forEach((button) => button.classList.toggle("is-active", button.dataset.view === "dashboard"));
    $$(".dock-btn[data-view]").forEach((button) => button.classList.toggle("is-active", button.dataset.view === "dashboard"));
    $$(".dock-btn[data-menu='menu']").forEach((button) => button.classList.remove("is-active"));
    $("#breadcrumbTitle").textContent = "Dashboard";
    renderDashboardV190();
    // Analytics is intentionally deferred until this route is actually requested.
    void v300LoadChartModule();
  } else if (isFinance) {
    if (enteringFinance) {
      state.financePage = "dashboard";
      state.financePageStack = [];
    }
    const sequence = ++financeViewLoadSequence;
    const content = $("#financeContent");
    if (load && content) content.innerHTML = '<div class="loading-state"><span class="loader"></span><p>Memuat data keuangan...</p></div>' ;
    const task = load ? loadFinanceData() : Promise.resolve();
    Promise.resolve(task).then(() => {
      if (sequence !== financeViewLoadSequence || state.activeView !== "finance") return;
      renderFinance();
    }).catch((error) => {
      console.error("Finance view load failed:", error);
      if (sequence !== financeViewLoadSequence || state.activeView !== "finance") return;
      if (content) content.innerHTML = '<div class="empty-state"><h3>Keuangan belum dapat dimuat.</h3><p>Periksa koneksi database dan migrasi Keuangan, lalu coba lagi.</p><button class="secondary-button liquid" data-action="finance-refresh">Coba lagi</button></div>' ;
      toast("Data Keuangan gagal dimuat. Periksa koneksi dan migrasi.", "error");
    });
  } else {
    hydrateIcons($("#assistantView"));
    requestAnimationFrame(() => {
      const messages = $("#assistantMessages");
      if (messages) messages.scrollTop = messages.scrollHeight;
    });
  }

  if (view !== "dashboard" && view !== "pinned") {
    $(".dock-btn[data-menu='menu']")?.classList.add("is-active");
  } else {
    $(".dock-btn[data-menu='menu']")?.classList.remove("is-active");
  }
  localStorage.setItem("cloudin-last-view", view);
  animateCloudinViewV190(view);
  updateTopbarControls();
  return true;
};

/* Keep the tapped navigation control as the spatial origin for the liquid view morph. */
document.addEventListener("click", (event) => {
  const origin = event.target.closest("[data-view], [data-menu], [data-action='toggle-sidebar']");
  if (origin) state.navigationAnchor = origin;
}, true);

/* Mobile sidebar navigation: capture the tap before legacy delegated listeners. */
document.addEventListener("click", (event) => {
  const toggle = event.target.closest("[data-action='toggle-sidebar']");
  if (toggle) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const sidebar = $("#sidebar");
    const opened = sidebar?.classList.toggle("is-open") || false;
    toggle.setAttribute("aria-expanded", String(opened));
    return;
  }
  const nav = event.target.closest("#sidebar .nav-link[data-view]");
  if (!nav) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  closeContextMenu();
  switchView(nav.dataset.view);
  $("[data-action='toggle-sidebar']")?.setAttribute("aria-expanded", "false");
}, true);


/* ============================== AURA CLOUD v1.9 LANGUAGE ============================== */
const CLOUDIN_LANGUAGE_PAIRS_V190 = {
  "Dashboard":"Dashboard", "Catatan":"Notes", "Catatan pribadi.":"Personal notes.", "Semua yang ingin kamu simpan.":"Everything you want to keep.",
  "Pinned":"Pinned", "Disematkan":"Pinned", "Draf":"Drafts", "Foto & video":"Photos & videos", "Foto / video":"Photos / videos", "Foto":"Photos", "Video":"Videos",
  "Galeri foto":"Photo gallery", "Penyimpanan":"Storage", "Cloud storage":"Cloud storage", "Keuangan":"Finance", "Asisten AI":"AI Assistant", "Arsip":"Archive", "Sampah":"Trash", "Pengaturan":"Settings", "Lainnya":"More",
  "RUANG KERJA":"WORKSPACE", "PENGELOLAAN":"MANAGEMENT", "MY CLOUD":"MY CLOUD", "Online":"Online", "Offline":"Offline", "Pilih":"Select", "Selesai":"Done", "Tambah":"Add", "Batal":"Cancel", "Konfirmasi":"Confirm", "Kembali":"Back", "Tutup":"Close", "Keluar":"Log out", "Logout":"Log out",
  "Selamat datang di":"Welcome to", "Selamat datang":"Welcome", "Pintasan":"Shortcuts", "Lihat semua":"View all", "Lihat Semua":"View all", "Buka":"Open", "Cari":"Search", "Cari judul atau isi catatan...":"Search note title or content...", "Cari transaksi...":"Search transactions...", "Cari album...":"Search albums...",
  "Catatan aktif":"Active notes", "Penyimpanan terpakai":"Storage used", "Lihat catatan":"View notes", "Aktivitas galeri":"Gallery activity", "Catatan terbaru":"Recent notes", "Foto & video":"Photos & videos", "Keuangan":"Finance", "Dompet":"Wallets", "Riwayat transaksi":"Transaction history", "Pengaturan keuangan":"Finance settings", "Laporan":"Reports", "Pemasukan":"Income", "Pengeluaran":"Expenses", "Transfer":"Transfer", "Anggaran":"Budgets", "Target tabungan":"Savings goals",
  "Catatan baru":"New note", "Buat catatan baru":"Create a new note", "Draf":"Drafts", "Pinned catatan":"Pinned notes", "Pinned foto":"Pinned photos", "Pinned album":"Pinned albums", "Menu catatan":"Notes menu", "Menu pinned":"Pinned menu", "Menu keuangan":"Finance menu", "Menu Asisten AI":"AI Assistant menu", "Menu":"Menu", "Menu utama":"Main menu", "Tambah baru":"Create new",
  "Enkripsi / Ruang pribadi":"Encryption / Private Vault", "Bahasa / Language":"Language", "Pengaturan aplikasi":"App settings", "Bahasa aplikasi":"App language", "Bahasa Indonesia":"Indonesian", "English":"English", "Mode warna":"Color mode", "Terang":"Light", "Gelap":"Dark", "Pratinjau perangkat":"Device preview", "Otomatis":"Auto", "Mobile":"Mobile", "Tablet":"Tablet", "Desktop":"Desktop",
  "Tampilan":"Appearance", "Keamanan pribadi":"Private security", "Kapasitas penyimpanan":"Storage capacity", "Koneksi database":"Database connection", "Status koneksi":"Connection status", "Tes koneksi":"Test connection", "Akun":"Account", "Danger Zone":"Danger zone", "Hapus semua data":"Delete all data", "Ruang pribadi":"Private Vault", "Buka ruang pribadi":"Open Private Vault", "Akses pribadi":"Private access",
  "Penyimpanan cloud.":"Cloud storage.", "Ruang terpakai, file terbesar, dan ruang yang tersedia.":"Used space, largest files, and available space.", "YOUR THOUGHTS, YOUR SPACE":"YOUR THOUGHTS, YOUR SPACE", "YOUR LIFE IN MOMENTS":"YOUR LIFE IN MOMENTS", "STORAGE OVERVIEW":"STORAGE OVERVIEW", "PERSONAL FINANCE":"PERSONAL FINANCE", "CLOUD-IN INTELLIGENCE":"CLOUD-IN INTELLIGENCE",
  "Ruang digitalmu siap digunakan. Lanjutkan aktivitas dari satu tempat.":"Your digital space is ready. Continue from one place.", "Semua hal penting, tersusun rapi dalam satu ruang.":"Everything important, neatly organized in one space.", "Butuh bantuan mengelola Cloud-in?":"Need help managing Cloud-in?", "Asisten AI dapat membantu mencari catatan, menganalisis penyimpanan, dan membaca ringkasan keuangan.":"AI can find notes, analyze storage, and review your finance summary.", "Belum ada catatan. Mulai dengan membuat catatan pertamamu.":"No notes yet. Start by creating your first note.", "Belum ada foto atau video yang diunggah.":"No photos or videos uploaded yet.",
  "Memuat...":"Loading...", "Memuat data keuangan...":"Loading finance data...", "Memuat ringkasan keuangan...":"Loading finance summary...", "Memuat kenangan...":"Loading memories...", "Memuat catatan...":"Loading notes...", "Perbarui":"Refresh", "Unduh":"Download", "Unggah":"Upload", "Simpan":"Save", "Simpan perubahan":"Save changes", "Hapus":"Delete", "Pulihkan":"Restore", "Pulihkan semua":"Restore all", "Hapus permanen":"Delete permanently", "Hapus semua permanen":"Delete all permanently",
  "Pencarian":"Search", "Filter":"Filter", "Semua":"All", "Hari ini":"Today", "Kemarin":"Yesterday", "Terbaru":"Newest", "Terlama":"Oldest", "Belum ada data":"No data yet", "Tidak ada transaksi":"No transactions", "Tidak ada catatan":"No notes", "Tidak ada hasil":"No results", "Pilih item":"Select items", "Dipilih":"Selected", "Selesaikan":"Finish",
  "Ruang terpakai":"Used space", "Ruang tersedia":"Available space", "Saran penghematan ruang":"Space-saving suggestions", "Smart Cleanup":"Smart Cleanup", "Analisa AI":"AI analysis", "Analisis AI":"AI analysis", "Menganalisis...":"Analyzing...", "Hasil analisis":"Analysis results", "File terbesar yang bisa ditinjau":"Largest files to review", "Pindahkan ke sampah":"Move to Trash", "Sampah otomatis dibersihkan setelah 30 hari":"Trash is automatically cleared after 30 days",
  "Ada yang bisa saya bantu?":"How can I help?", "Tanyakan sesuatu tentang Cloud-in...":"Ask something about Cloud-in...", "Reset chat":"Reset chat", "Analisis penyimpanan":"Analyze storage", "Analisis keuangan":"Analyze finances", "Cari catatan":"Find notes", "Sedang membaca konteks Cloud-in...":"Reading Cloud-in context...", "Isi catatan tidak dikirim ke layanan AI.":"Note content is not sent to the AI service.", "Catatanmu hanya dapat diakses oleh akun pemilik cloud.":"Your notes are only accessible to the cloud owner account.",
  "Keuangan terkendali.":"Finances under control.", "Ringkasan keuangan pribadi dalam satu tempat.":"Your personal finance overview in one place.", "Catat transaksi":"Record transaction", "Semua transaksi":"All transactions", "Pengeluaran per kategori":"Expenses by category", "Arus kas bersih":"Net cash flow", "Pemasukan bulan ini":"Income this month", "Pengeluaran bulan ini":"Expenses this month", "Tidak ada transaksi yang cocok dengan filter.":"No transactions match the filters.",
  "Pilih minimal satu foto/video atau tanggal.":"Select at least one photo/video or date.", "Buat album baru":"Create a new album", "Album":"Albums", "Tanggal tidak diketahui":"Unknown date", "Pindahkan pilihan ke sampah?":"Move selected items to Trash?", "Ya, lanjutkan":"Yes, continue", "Ketik persetujuan tidak tersedia pada dialog ini.":"Typed confirmation is not available in this dialog."
};
const CLOUDIN_EN_TO_ID_V190 = Object.fromEntries(Object.entries(CLOUDIN_LANGUAGE_PAIRS_V190).filter(([id,en])=>id!==en).map(([id,en])=>[en,id]));
const CLOUDIN_ORIGINAL_TEXT_V190 = new WeakMap();
const CLOUDIN_ORIGINAL_ATTRS_V190 = new WeakMap();
let cloudinLanguageObserverV190 = null;
let cloudinLanguageFrameV190 = 0;
function translateCloudinStringV190(value, language) {
  const source = String(value || "");
  if (!source.trim()) return source;
  const dictionary = language === "en" ? CLOUDIN_LANGUAGE_PAIRS_V190 : CLOUDIN_EN_TO_ID_V190;
  const exact = dictionary[source.trim()];
  if (exact) return source.replace(source.trim(), exact);
  let output = source;
  const entries = Object.entries(dictionary).sort((a,b)=>b[0].length-a[0].length);
  for (const [from,to] of entries) {
    if (from.length < 3 || /^backup$/i.test(from)) continue;
    output = output.replaceAll(from,to);
  }
  // Backup is a product term and must never become the malformed "Kembaliup" in Indonesian.
  output = output.replace(/kembaliup/gi, match => match[0] === "K" ? "Backup" : "backup");
  return output;
}
function isUserContentNodeV190(node) {
  const parent = node.parentElement;
  return !parent || parent.closest("input,textarea,[contenteditable='true'],.assistant-message,.note-content,.note-excerpt,.note-card-body,.editor-content,.lightbox-caption,[data-user-content]");
}
function applyCloudinLanguageDomV190(root = document.body) {
  if (!root) return;
  const language = state.language || "id";
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (isUserContentNodeV190(node)) continue;
    const current = node.nodeValue;
    let record = CLOUDIN_ORIGINAL_TEXT_V190.get(node);
    if (!record || (current !== record.translated && current !== record.original)) {
      record = { original: current, translated: current };
      CLOUDIN_ORIGINAL_TEXT_V190.set(node, record);
    }
    const translated = translateCloudinStringV190(record.original, language);
    if (current !== translated) node.nodeValue = translated;
    record.translated = translated;
  }
  const attrs = ["placeholder","aria-label","title","alt"];
  root.querySelectorAll?.("[placeholder],[aria-label],[title],[alt]").forEach((element)=>{
    for (const attr of attrs) {
      if (!element.hasAttribute(attr)) continue;
      let records = CLOUDIN_ORIGINAL_ATTRS_V190.get(element);
      if (!records) { records = new Map(); CLOUDIN_ORIGINAL_ATTRS_V190.set(element,records); }
      const current = element.getAttribute(attr);
      let record = records.get(attr);
      if (!record || (current !== record.translated && current !== record.original)) { record={original:current,translated:current};records.set(attr,record); }
      const translated = translateCloudinStringV190(record.original,language);
      if (current !== translated) element.setAttribute(attr,translated);
      record.translated = translated;
    }
  });
  document.documentElement.lang = language === "en" ? "en" : "id";
}
function scheduleCloudinTranslationV190() {
  if (cloudinLanguageFrameV190) return;
  cloudinLanguageFrameV190 = requestAnimationFrame(()=>{cloudinLanguageFrameV190=0;applyCloudinLanguageDomV190();});
}
function setCloudinLanguageV190(language) {
  state.language = language === "en" ? "en" : "id";
  localStorage.setItem("cloudin-language",state.language);
  document.documentElement.lang = state.language;
  applyCloudinLanguageDomV190();
  setAssistantRobotMood(assistantRobotMood);
  const select=$("#languageSelect");if(select)select.value=state.language;
  toast(state.language === "en" ? "Language changed to English." : "Bahasa diubah ke Indonesia.");
}
state.language = localStorage.getItem("cloudin-language") === "en" ? "en" : "id";
if (typeof MutationObserver !== "undefined") {
  cloudinLanguageObserverV190 = new MutationObserver(scheduleCloudinTranslationV190);
  cloudinLanguageObserverV190.observe(document.body,{subtree:true,childList:true,characterData:true});
}
setTimeout(()=>applyCloudinLanguageDomV190(),0);



/* ============================== AURA CLOUD v1.9.4 FLOATING AI RESULT ============================== */
state.storageAiExpanded = Boolean(state.storageAiExpanded);
const renderStorageBeforeFloatingV194 = renderStorage;
function storageAiSelectionMarkupV194() {
  const count = state.storageAiSelected?.size || 0;
  return `<div class="storage-ai-float-selection" role="group" aria-label="Aksi pilihan file AI">
    <div class="storage-ai-selection-count"><b data-storage-ai-selected-count>${count} item dipilih</b><small>Pilih file yang ingin dipindahkan ke Sampah</small></div>
    <button type="button" class="secondary-button liquid" data-action="storage-ai-cancel">Batal</button>
    <button type="button" class="danger-button liquid" data-action="storage-ai-trash-selected" ${count ? "" : "disabled"}>${iconMarkup("trash")} Pindahkan</button>
  </div>`;
}
function syncStorageAiSelectionUIV194() {
  const selected = state.storageAiSelected || new Set();
  const panel = $("#floatingResultRoot .storage-ai-results") || $("#storageContent .storage-ai-results");
  panel?.querySelectorAll("[data-storage-ai-item]").forEach((checkbox) => {
    checkbox.disabled = !state.storageAiSelectMode;
    checkbox.checked = selected.has(checkbox.dataset.storageAiItem);
    checkbox.closest(".storage-ai-file")?.classList.toggle("is-selected", checkbox.checked);
  });
  const shell = $("#floatingResultRoot .storage-ai-float-shell");
  if (!shell) return;
  let bar = shell.querySelector(".storage-ai-float-selection");
  if (state.storageAiSelectMode && !bar) {
    shell.insertAdjacentHTML("beforeend", storageAiSelectionMarkupV194());
    bar = shell.querySelector(".storage-ai-float-selection");
    hydrateIcons(bar);
  } else if (!state.storageAiSelectMode && bar) {
    bar.remove();
  }
  if (bar) {
    const count = selected.size;
    const countNode = bar.querySelector("[data-storage-ai-selected-count]");
    if (countNode) countNode.textContent = `${count} item dipilih`;
    const moveButton = bar.querySelector('[data-action="storage-ai-trash-selected"]');
    if (moveButton) moveButton.disabled = count === 0;
  }
}
function renderStorageFloatingResultV194() {
  const floatRoot = $("#floatingResultRoot");
  const contentRoot = $("#storageContent");
  if (!floatRoot || !contentRoot) return;
  const panel = contentRoot.querySelector(".storage-ai-results");
  if (!state.storageAiResults || !panel) {
    floatRoot.replaceChildren();
    return;
  }
  panel.remove();
  if (!state.storageAiExpanded) {
    floatRoot.innerHTML = `<button type="button" class="storage-ai-float-pill liquid" data-action="storage-ai-result-expand" aria-label="Buka hasil analisis AI"><span class="storage-ai-float-icon">${iconMarkup("sparkles")}</span><span><b>Analisis AI selesai</b><small>${state.storageAiResults.candidates.length} kandidat siap ditinjau</small></span><span class="storage-ai-float-chevron">${iconMarkup("chevronDown")}</span><span class="storage-ai-expiry-track" aria-hidden="true"><i class="storage-ai-expiry-fill"></i></span></button>`;
    hydrateIcons(floatRoot);
    return;
  }
  floatRoot.innerHTML = `<div class="storage-ai-float-shell${state.storageAiClosing ? " is-closing" : ""}"><aside class="storage-ai-float-card glass-panel" role="dialog" aria-modal="false" aria-label="Hasil analisis penyimpanan">${state.storageAiTrashConfirmOpen ? storageAiTrashConfirmMarkupV196() : ""}<div class="storage-ai-float-card-head"><span class="storage-ai-float-icon">${iconMarkup("sparkles")}</span><div><b>Hasil analisis AI</b><small>${state.storageAiResults.candidates.length} kandidat file</small></div><button type="button" class="icon-button liquid" data-action="storage-ai-result-collapse" aria-label="Tutup hasil">${iconMarkup("close")}</button></div><div class="storage-ai-float-card-body"></div></aside>${state.storageAiSelectMode ? storageAiSelectionMarkupV194() : ""}</div>`;
  const body = floatRoot.querySelector(".storage-ai-float-card-body");
  if (body) body.append(panel);
  hydrateIcons(floatRoot);
  syncStorageAiSelectionUIV194();
}
renderStorage = function renderStorageV194() {
  renderStorageBeforeFloatingV194();
  renderStorageFloatingResultV194();
};

/* The result remains open while interacting with its selection toolbar; closing it dismisses the notification. */
document.addEventListener("click", (event) => {
  const trigger = event.target.closest('[data-action="storage-ai-result-expand"]');
  const close = event.target.closest('[data-action="storage-ai-result-collapse"]');
  if (trigger) {
    event.preventDefault();
    event.stopImmediatePropagation();
    clearStorageAiNotificationTimerV194();
    state.storageAiNoticeOpened = true;
    state.storageAiTrashConfirmOpen = false;
    state.storageAiTrashProcessing = false;
    state.storageAiTrashConfirmError = "";
    state.storageAiExpanded = true;
    state.storageAiClosing = false;
    renderStorage();
    requestAnimationFrame(() => $(".storage-ai-float-card")?.classList.add("is-visible"));
    return;
  }
  if (close) {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeStorageAiNotificationWithSuctionV195({rerender:true});
    return;
  }
  if (state.storageAiExpanded && !event.target.closest(".storage-ai-float-shell") && !event.target.closest('[data-action="topbar-toggle-selection"]')) {
    closeStorageAiNotificationWithSuctionV195({rerender:true});
  }
}, true);


/* ============================== AURA CLOUD v1.9.3 THEMED SELECTS ============================== */
const LIQUID_SELECTS_V192 = new WeakMap();
let liquidSelectPopoverV192 = null;
let liquidSelectOwnerV192 = null;
let liquidSelectObserverV192 = null;
let liquidSelectSequenceV192 = 0;
function liquidSelectLabelV192(select) {
  const label = select.labels?.[0]?.textContent?.trim();
  return select.getAttribute("aria-label") || label || "Pilih opsi";
}
function closeLiquidSelectV192() {
  if (liquidSelectPopoverV192) liquidSelectPopoverV192.remove();
  liquidSelectPopoverV192 = null;
  if (liquidSelectOwnerV192) {
    liquidSelectOwnerV192.trigger.setAttribute("aria-expanded", "false");
    liquidSelectOwnerV192.wrap.classList.remove("is-open");
  }
  liquidSelectOwnerV192 = null;
}
function syncLiquidSelectV192(select) {
  const record = LIQUID_SELECTS_V192.get(select);
  if (!record) return;
  const selected = select.selectedOptions?.[0];
  record.triggerText.textContent = selected?.textContent?.trim() || "Pilih opsi";
  record.trigger.disabled = select.disabled;
  record.trigger.setAttribute("aria-label", `${liquidSelectLabelV192(select)}: ${record.triggerText.textContent}`);
  if (liquidSelectOwnerV192?.select === select) renderLiquidSelectOptionsV192(select);
}
function positionLiquidSelectV192(record) {
  const rect = record.trigger.getBoundingClientRect();
  const maxHeight = Math.min(288, window.innerHeight - 28);
  const desiredHeight = Math.min(maxHeight, Math.max(52, record.select.options.length * 39 + 12));
  const below = window.innerHeight - rect.bottom - 12;
  const top = below >= Math.min(desiredHeight, 180) || below >= rect.top ? rect.bottom + 6 : Math.max(12, rect.top - desiredHeight - 6);
  const width = Math.min(Math.max(rect.width, 164), window.innerWidth - 24);
  const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.left));
  liquidSelectPopoverV192.style.left = `${left}px`;
  liquidSelectPopoverV192.style.top = `${top}px`;
  liquidSelectPopoverV192.style.width = `${width}px`;
  liquidSelectPopoverV192.style.maxHeight = `${Math.min(maxHeight, top < rect.top ? rect.top - top - 8 : window.innerHeight - top - 12)}px`;
}
function renderLiquidSelectOptionsV192(select) {
  if (!liquidSelectPopoverV192 || liquidSelectOwnerV192?.select !== select) return;
  const menu = liquidSelectPopoverV192;
  menu.replaceChildren();
  const addOption = (option) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "liquid-select-option";
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(option.selected));
    button.disabled = option.disabled || select.disabled;
    const text = document.createElement("span");
    text.textContent = option.textContent.trim();
    button.append(text);
    if (option.selected) {
      const check = document.createElement("span");
      check.className = "liquid-select-check";
      check.textContent = "✓";
      button.append(check);
    }
    button.addEventListener("click", () => {
      if (button.disabled) return;
      select.value = option.value;
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      const selectedTrigger = LIQUID_SELECTS_V192.get(select)?.trigger;
      syncLiquidSelectV192(select);
      closeLiquidSelectV192();
      selectedTrigger?.focus?.({ preventScroll: true });
    });
    menu.append(button);
  };
  [...select.children].forEach((node) => {
    if (node.tagName === "OPTGROUP") {
      const heading = document.createElement("div");
      heading.className = "liquid-select-group-label";
      heading.textContent = node.label;
      menu.append(heading);
      [...node.querySelectorAll("option")].forEach(addOption);
    } else if (node.tagName === "OPTION") addOption(node);
  });
  positionLiquidSelectV192(liquidSelectOwnerV192);
}
function openLiquidSelectV192(select, record) {
  if (liquidSelectOwnerV192?.select === select) { closeLiquidSelectV192(); return; }
  closeLiquidSelectV192();
  const menu = document.createElement("div");
  menu.className = "liquid-select-popover glass-panel";
  menu.id = `liquid-select-menu-${++liquidSelectSequenceV192}`;
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", liquidSelectLabelV192(select));
  document.body.append(menu);
  liquidSelectPopoverV192 = menu;
  liquidSelectOwnerV192 = record;
  record.trigger.setAttribute("aria-expanded", "true");
  record.trigger.setAttribute("aria-controls", menu.id);
  record.wrap.classList.add("is-open");
  renderLiquidSelectOptionsV192(select);
  requestAnimationFrame(() => menu.querySelector('[aria-selected="true"]:not(:disabled),button:not(:disabled)')?.focus({ preventScroll: true }));
}
function enhanceLiquidSelectV192(select) {
  if (!(select instanceof HTMLSelectElement) || select.dataset.liquidEnhanced === "1" || select.multiple || select.size > 1) return;
  if (!select.isConnected) return;
  const parent = select.parentElement;
  if (!parent) return;
  const computed = getComputedStyle(select);
  const widthPx = Number.parseFloat(computed.width) || 0;
  const parentWidth = parent.clientWidth || widthPx;
  const fillsParent = computed.width === "100%" || (parentWidth > 0 && widthPx >= parentWidth - 8);
  const wrap = document.createElement("span");
  wrap.className = "liquid-select-wrap";
  wrap.style.width = fillsParent ? "100%" : (widthPx ? `${Math.min(widthPx, parentWidth || widthPx)}px` : "auto");
  wrap.style.maxWidth = "100%";
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "liquid-select-trigger liquid";
  trigger.id = `${select.id || `liquid-select-${++liquidSelectSequenceV192}`}-trigger`;
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-label", liquidSelectLabelV192(select));
  const triggerText = document.createElement("span");
  triggerText.className = "liquid-select-value";
  const chevron = document.createElement("span");
  chevron.className = "liquid-select-chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  trigger.append(triggerText, chevron);
  const labels = [...(select.labels || [])];
  const originalHeight = computed.height;
  trigger.style.minHeight = originalHeight && originalHeight !== "auto" ? originalHeight : "40px";
  select.dataset.liquidEnhanced = "1";
  select.classList.add("liquid-select-native");
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  select.parentNode.insertBefore(wrap, select);
  wrap.append(select, trigger);
  labels.forEach((label) => { if (label.htmlFor === select.id) label.htmlFor = trigger.id; });
  const record = { select, wrap, trigger, triggerText };
  LIQUID_SELECTS_V192.set(select, record);
  trigger.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); openLiquidSelectV192(select, record); });
  trigger.addEventListener("keydown", (event) => {
    if (["Enter", " ", "ArrowDown"].includes(event.key)) { event.preventDefault(); openLiquidSelectV192(select, record); }
  });
  select.addEventListener("change", () => syncLiquidSelectV192(select));
  syncLiquidSelectV192(select);
}
function scanLiquidSelectsV192(root = document) {
  if (root instanceof HTMLSelectElement) enhanceLiquidSelectV192(root);
  root.querySelectorAll?.("select").forEach(enhanceLiquidSelectV192);
}
document.addEventListener("click", (event) => {
  if (event.target.closest(".liquid-select-trigger, .liquid-select-popover")) return;
  if (liquidSelectPopoverV192) closeLiquidSelectV192();
});
document.addEventListener("reset", (event) => {
  window.setTimeout(() => event.target.querySelectorAll?.("select.liquid-select-native").forEach(syncLiquidSelectV192), 0);
}, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && liquidSelectPopoverV192) closeLiquidSelectV192();
  if (!liquidSelectPopoverV192 || !liquidSelectOwnerV192) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const buttons = [...liquidSelectPopoverV192.querySelectorAll("button:not(:disabled)")];
    const index = buttons.indexOf(document.activeElement);
    const next = event.key === "ArrowDown" ? Math.min(buttons.length - 1, index + 1) : Math.max(0, index - 1);
    if (buttons[next]) { event.preventDefault(); buttons[next].focus(); }
  }
});
window.addEventListener("resize", () => { if (liquidSelectPopoverV192 && liquidSelectOwnerV192) positionLiquidSelectV192(liquidSelectOwnerV192); }, { passive: true });
window.addEventListener("scroll", () => { if (liquidSelectPopoverV192) closeLiquidSelectV192(); }, true);
scanLiquidSelectsV192();
if (typeof MutationObserver !== "undefined") {
  liquidSelectObserverV192 = new MutationObserver((records) => {
    for (const record of records) {
      const changedSelect = record.target instanceof Element
        ? record.target.closest("select.liquid-select-native")
        : record.target.parentElement?.closest("select.liquid-select-native");
      if (changedSelect) syncLiquidSelectV192(changedSelect);
      for (const node of record.addedNodes) if (node.nodeType === 1) scanLiquidSelectsV192(node);
    }
    if (liquidSelectOwnerV192 && !liquidSelectOwnerV192.select.isConnected) closeLiquidSelectV192();
  });
  liquidSelectObserverV192.observe(document.body, { childList: true, characterData: true, subtree: true });
}


/* ============================== CLOUD-IN v2.0.0 ==============================
   Data safety, backup/restore, version history, global search, offline sync,
   finance extensions, device/MFA controls, dashboard widgets, and AI companion cues.
   This layer extends v1.11.0; it never replaces the existing Supabase client or RLS model.
============================================================================= */
Object.assign(state, {
  v20BackupBusy:false, v20SearchBusy:false, v20OfflineBusy:false,
  v20RecurringRules:[], v20Liabilities:[], v20Devices:[], v20Activity:[],
  v20SyncConflicts:[], v20DashboardPrefs:JSON.parse(localStorage.getItem('cloudin-dashboard-widgets')||'null')||{finance:true,storage:true,recent:true,ai:true},
  v20SearchResults:[], v20SearchReturnView:null, v20DuplicateGroups:[]
});

const V20_TABLES = [
  'notes','note_attachments','albums','photos','private_vault_settings',
  'finance_wallets','finance_transactions','finance_budgets','finance_goals','finance_categories',
  'finance_recurring_rules','finance_liabilities','finance_recurring_runs','note_versions',
  'cloudin_activity_logs','cloudin_devices'
];
const V20_SENSITIVE_NOTE_RE = /(password|kata sandi|sandi|pin|token|api.?key|secret|credential|recovery key)/i;
const V20_RUDE_WORDS = ['anjing','asu','bangsat','kontol','memek','pepek','ngentot','bajingan','goblok','tolol','kampret','brengsek','jancuk','monyet'];
const V20_MOODS = {
  sedih:'sad',marah:'angry',kesal:'angry',bahagia:'joyful',senang:'joyful',ceria:'excited',ramah:'friendly',bersahabat:'friendly',penasaran:'curious',berpikir:'thinking',terkejut:'surprised',kaget:'surprised',bingung:'confused',mengantuk:'sleepy',ngantuk:'sleepy',tenang:'calm',suka:'love',cinta:'love',merayakan:'celebrating',berkedip:'wink',bercanda:'wink',netral:'neutral'
};

function v20NowIso(){return new Date().toISOString();}
function v20SafeLabel(value){return String(value||'').replace(/[<>]/g,'').slice(0,120);}
function v20DeviceLabel(){const ua=navigator.userAgent||'';if(/Android/i.test(ua))return /Chrome/i.test(ua)?'Android · Chrome':'Android';if(/iPhone|iPad/i.test(ua))return /CriOS/i.test(ua)?'iOS · Chrome':'iOS · Safari';if(/Windows/i.test(ua))return 'Windows';if(/Mac OS/i.test(ua))return 'macOS';return 'Browser';}
function v20Idb(){return new Promise((resolve,reject)=>{const req=indexedDB.open('cloudin-v20-offline',1);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('notes'))db.createObjectStore('notes',{keyPath:'id'});if(!db.objectStoreNames.contains('queue'))db.createObjectStore('queue',{keyPath:'id'});if(!db.objectStoreNames.contains('conflicts'))db.createObjectStore('conflicts',{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function v20IdbAction(store,mode,action){const db=await v20Idb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,mode);const os=tx.objectStore(store);let req;try{req=action(os);}catch(e){reject(e);return;}if(req){req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);}else{tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);}});}
async function v20IdbPut(store,value){return v20IdbAction(store,'readwrite',os=>os.put(value));}
async function v20IdbGetAll(store){return (await v20IdbAction(store,'readonly',os=>os.getAll()))||[];}
async function v20IdbDelete(store,id){return v20IdbAction(store,'readwrite',os=>os.delete(id));}
async function v20CacheNotes(rows){try{const db=await v20Idb();await new Promise((resolve,reject)=>{const tx=db.transaction('notes','readwrite');const os=tx.objectStore('notes');for(const row of rows||[])os.put(row);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}catch(e){console.warn('Offline notes cache:',e);}}
async function v20QueueNote(note,baseUpdatedAt=null){
  const row={...note,owner_id:state.user.id,updated_at:v20NowIso(),_offline_pending:true};
  await v20IdbPut('notes',row);
  await v20IdbPut('queue',{id:row.id,note:row,baseUpdatedAt:baseUpdatedAt||null,queuedAt:v20NowIso()});
  state.notes=state.notes.filter(n=>n.id!==row.id);state.notes.unshift(row);
  const status=$('#connectionLabel');if(status)status.textContent='Tersimpan lokal';
  return row;
}
async function v20SyncOfflineNotes(){
  if(!state.user||!state.supabase||!navigator.onLine||state.v20OfflineBusy)return;
  state.v20OfflineBusy=true;
  try{
    const queue=await v20IdbGetAll('queue');
    for(const entry of queue){
      const note=entry.note;
      const {data:remote,error:readError}=await state.supabase.from('notes').select('*').eq('id',note.id).maybeSingle();
      if(readError)throw readError;
      if(remote&&entry.baseUpdatedAt&&new Date(remote.updated_at)>new Date(entry.baseUpdatedAt)&&
         (remote.title!==note.title||remote.body_html!==note.body_html)){
        const conflict={id:note.id,note,remote,detectedAt:v20NowIso()};
        await v20IdbPut('conflicts',conflict);state.v20SyncConflicts.push(conflict);continue;
      }
      const payload={...note};delete payload._offline_pending;
      const {error}=await state.supabase.from('notes').upsert(payload,{onConflict:'id'});
      if(error)throw error;
      await v20IdbDelete('queue',entry.id);await v20IdbPut('notes',{...payload,_offline_pending:false});
    }
    const conflicts=await v20IdbGetAll('conflicts');state.v20SyncConflicts=conflicts;
    if(queue.length&&!conflicts.length){toast('Perubahan offline berhasil disinkronkan.');await v20LoadNotesBase();}
    if(conflicts.length)toast(`${conflicts.length} konflik sinkronisasi perlu ditinjau.`,'warning',6500);
    const label=$('#connectionLabel');if(label)label.textContent=conflicts.length?'Perlu ditinjau':'Online';
  }catch(error){console.warn('Offline sync:',error);toast('Sinkronisasi belum selesai. Perubahan lokal tetap disimpan.','warning');}
  finally{state.v20OfflineBusy=false;}
}
async function v20LoadNotesBase(){
  const rows=await fetchAllCloudRows(()=>state.supabase.from('notes').select('*').order('updated_at',{ascending:false}),500);
  state.notes=rows;await v20CacheNotes(rows);renderNotes();return rows;
}
const v20LoadNotesOriginal=loadNotes;
loadNotes=async function(){
  if(!state.supabase||!state.user)return;
  if(!navigator.onLine){const cached=await v20IdbGetAll('notes');state.notes=cached.filter(n=>n.owner_id===state.user.id);renderNotes();toast('Mode offline: menampilkan catatan tersimpan di perangkat.','warning');return;}
  try{return await v20LoadNotesBase();}
  catch(error){console.warn(error);const cached=await v20IdbGetAll('notes');if(cached.length){state.notes=cached.filter(n=>n.owner_id===state.user.id);renderNotes();toast('Cloud tidak terjangkau. Menampilkan cache lokal.','warning');}else await v20LoadNotesOriginal();}
};
const v20SaveEditorOriginal=saveEditorContent;
saveEditorContent=async function(publish=false,silent=false){
  if(!state.editor||state.editorSaving)return;
  const title=$('#editorTitle')?.value.trim()||'';
  const body=sanitizeHTML($('#editorContent')?.innerHTML||'');
  const base=state.editor.updated_at||state.editor.created_at||null;
  const payload={...state.editor,title,body_html:body,updated_at:v20NowIso(),...(publish?{is_draft:false}:{})};
  if(!navigator.onLine){state.editor=await v20QueueNote(payload,base);setEditorStatus('Disimpan di perangkat · menunggu sinkronisasi');if(!silent)toast('Catatan disimpan offline dan akan disinkronkan saat online.','warning');return true;}
  let result=false;
  try{result=await v20SaveEditorOriginal(publish,silent);}
  catch(error){if(!navigator.onLine||/failed to fetch|network|timeout|load failed/i.test(String(error?.message||error))){state.editor=await v20QueueNote(payload,base);setEditorStatus('Disimpan di perangkat · menunggu sinkronisasi');if(!silent)toast('Jaringan terputus. Catatan disimpan lokal dan menunggu sinkronisasi.','warning');return true;}throw error;}
  if(result){await v20CacheNotes(state.notes);}
  else if(!navigator.onLine){state.editor=await v20QueueNote(payload,base);setEditorStatus('Disimpan di perangkat · menunggu sinkronisasi');return true;}
  return result;
};
const v20CreateNoteOriginal=createNote;
createNote=async function(){
  if(!state.user)return;
  if(!navigator.onLine){const now=v20NowIso();const local={id:crypto.randomUUID(),owner_id:state.user.id,title:'',body_html:'',is_draft:true,is_pinned:false,is_archived:false,deleted_at:null,tags:[],created_at:now,updated_at:now,_offline_pending:true};await v20QueueNote(local,null);await openEditor(local.id);return;}
  const result=await v20CreateNoteOriginal();await v20CacheNotes(state.notes);return result;
};
window.addEventListener('online',()=>{if(state.user)void v20SyncOfflineNotes();});


const v20LoadPhotoDaysBase=loadPhotoDays;
loadPhotoDays=async function(){
  await v20LoadPhotoDaysBase();
  if(state.currentAlbum&&!state.privateGallery&&state.supabase){
    const rows=await fetchAllCloudRows(()=>state.supabase.from('photos').select('day_key').eq('album_id',state.currentAlbum.id).eq('is_encrypted',false).is('deleted_at',null).eq('is_archived',false),500);
    state.v20AlbumPhotoDays=rows; if(state.activeView==='gallery')renderGallery();
  } else state.v20AlbumPhotoDays=[];
};
const v20LoadDayPhotosBase=loadDayPhotos;
loadDayPhotos=async function(reset=false){
  if(!state.currentAlbum||state.privateGallery)return v20LoadDayPhotosBase(reset);
  if(reset){state.dayPhotos=[];state.dayPage=0;$('#galleryContainer').innerHTML='<div class="loading-state"><span class="loader"></span><p>Membuka album...</p></div>';}
  const from=state.dayPage*120;const {data,error}=await state.supabase.from('photos').select('*').eq('day_key',state.galleryDay).eq('album_id',state.currentAlbum.id).eq('is_encrypted',false).is('deleted_at',null).eq('is_archived',false).order('taken_at',{ascending:false}).range(from,from+119);
  if(error)return toast(`Album gagal dimuat: ${error.message}`,'error');const rows=data||[];
  if(rows.length){await attachSignedUrls(rows,false);state.dayPhotos.push(...rows);}
  state.dayHasMore=rows.length===120;renderDayDetail();
};

/* Note Version History is captured server-side by the v2 migration trigger. */
async function v20OpenNoteHistory(noteId){
  const {data,error}=await state.supabase.from('note_versions').select('*').eq('note_id',noteId).order('created_at',{ascending:false}).limit(50);
  if(error)return toast(`Riwayat versi belum tersedia: ${error.message}`,'error');
  const rows=data||[];
  setModal(`<div class="modal-head"><div><span class="eyebrow">VERSION HISTORY</span><h2>Riwayat catatan</h2><p>${rows.length} versi sebelumnya</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body v20-history-list">${rows.map(row=>`<article class="v20-history-row"><div><b>${escapeHTML(row.title||'Tanpa judul')}</b><small>${escapeHTML(formatDate(row.created_at,{hour:'2-digit',minute:'2-digit'}))} · ${row.is_draft?'Draf':'Catatan'}</small><p>${escapeHTML(stripHTML(row.body_html||'').slice(0,150))}</p></div><button class="secondary-button liquid" data-action="v20-restore-version" data-version-id="${escapeHTML(row.id)}" data-note-id="${escapeHTML(noteId)}">Pulihkan</button></article>`).join('')||'<p class="muted">Belum ada perubahan sebelumnya. Versi akan tercatat ketika catatan diedit setelah migrasi v2.0.</p>'}</div>`, 'v20-history-modal');
}
const v20RenderEditorOriginal=renderEditor;
renderEditor=function(){v20RenderEditorOriginal();const foot=$('#modalRoot .modal-foot .editor-actions');if(foot&&!foot.querySelector('[data-action="v20-note-history"]')){const btn=document.createElement('button');btn.className='editor-action';btn.dataset.action='v20-note-history';btn.innerHTML=`${iconMarkup('history')} <span>Riwayat</span>`;foot.prepend(btn);}};

/* Global search spans user-owned, non-Vault app data. */
function v20OpenGlobalSearch(){
  setModal(`<div class="modal-head"><div><span class="eyebrow">GLOBAL SEARCH</span><h2>Cari di Cloud-in</h2><p>Catatan, foto, video, album, dan transaksi.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body"><label class="v20-search-box"><span>${iconMarkup('search')}</span><input id="v20GlobalSearchInput" type="search" autocomplete="off" placeholder="Cari apa saja di Cloud-in..."></label><div id="v20SearchResults" class="v20-search-results"><div class="empty-state"><h3>Mulai mencari</h3><p>Ketik judul, nama file, album, atau transaksi.</p></div></div></div>`, 'v20-search-modal');
  const input=$('#v20GlobalSearchInput');input?.focus();
  let timer;
  input?.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>v20RunGlobalSearch(input.value),220);});
}
async function v20RunGlobalSearch(query){
  const root=$('#v20SearchResults');const q=String(query||'').trim();if(!root)return;if(q.length<2){root.innerHTML='<p class="muted">Masukkan minimal dua karakter.</p>';return;}
  if(state.v20SearchBusy)return;state.v20SearchBusy=true;root.innerHTML='<div class="loading-state"><span class="loader"></span><p>Mencari di seluruh ruang...</p></div>';
  try{
    const escaped=q.replace(/[,%()]/g,' ');
    const [notes,media,albums,txs]=await Promise.all([
      state.supabase.from('notes').select('id,title,body_html,updated_at,is_archived,deleted_at').or(`title.ilike.%${escaped}%,body_html.ilike.%${escaped}%`).limit(20),
      state.supabase.from('photos').select('id,file_name,media_type,day_key,size_bytes,is_archived,deleted_at,is_encrypted').ilike('file_name',`%${escaped}%`).eq('is_encrypted',false).limit(20),
      state.supabase.from('albums').select('id,name,media_type,is_archived,deleted_at,is_encrypted').ilike('name',`%${escaped}%`).eq('is_encrypted',false).limit(20),
      state.supabase.from('finance_transactions').select('id,title,category,amount,type,transaction_at').or(`title.ilike.%${escaped}%,category.ilike.%${escaped}%,note.ilike.%${escaped}%`).limit(20)
    ]);
    for(const [name,r] of [['Catatan',notes],['Media',media],['Album',albums],['Keuangan',txs]])if(r.error&&!/does not exist|schema cache/i.test(r.error.message))console.warn(`Global search ${name}:`,r.error.message);
    const groups=[['Catatan',notes.data||[],'notes'],['Foto & video',media.data||[],'media'],['Album',albums.data||[],'albums'],['Transaksi',txs.data||[],'finance']];
    const total=groups.reduce((n,g)=>n+g[1].length,0);
    root.innerHTML=total?groups.filter(g=>g[1].length).map(([label,rows,type])=>`<section class="v20-search-group"><h3>${label} <small>${rows.length}</small></h3>${rows.map(row=>{const title=type==='notes'?row.title||'Catatan tanpa judul':type==='media'?row.file_name:type==='albums'?row.name:row.title;const sub=type==='notes'?`${row.is_archived?'Arsip · ':row.is_pinned?'Disematkan · ':''}${stripHTML(row.body_html||'').slice(0,90)}`:type==='media'?`${row.media_type==='video'?'Video':'Foto'}${row.is_archived?' · Arsip':row.is_pinned?' · Disematkan':''} · ${humanSize(row.size_bytes)} · ${dateShort(row.day_key)}`:type==='albums'?row.media_type:'Transaksi · '+rupiah(row.amount);return `<button class="v20-search-result liquid" data-action="v20-search-open" data-kind="${type}" data-id="${escapeHTML(row.id)}"><span>${type==='notes'?iconMarkup('note'):type==='media'?iconMarkup(row.media_type==='video'?'video':'image'):type==='albums'?iconMarkup('folder'):iconMarkup('wallet')}</span><span><b>${escapeHTML(title)}</b><small>${escapeHTML(sub||'')}</small></span>${iconMarkup('chevronRight')}</button>`;}).join('')}</section>`).join(''):`<div class="empty-state"><h3>Tidak ditemukan</h3><p>Tidak ada hasil cocok untuk “${escapeHTML(q)}”.</p></div>`;
  }catch(error){root.innerHTML=`<p class="muted">Pencarian gagal: ${escapeHTML(error.message)}</p>`;}
  finally{state.v20SearchBusy=false;}
}

/* Backup Center: explicit user-triggered ZIP exports; restore is a non-destructive merge. */
async function v20ZipLibrary(){const mod=await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');return mod.default;}
async function v20CollectBackupData(){
  const tables={};
  for(const table of V20_TABLES){try{tables[table]=await fetchAllCloudRows(()=>state.supabase.from(table).select('*'),500,table==='private_vault_settings'?'owner_id':'id');}catch(error){if(/does not exist|schema cache/i.test(error.message)){tables[table]=[];continue;}throw new Error(`Gagal membaca ${table}: ${error.message}`);}}
  return {format:'cloudin-backup',version:2,createdAt:v20NowIso(),ownerId:state.user.id,appVersion:'2.0.0',tables};
}
async function v20BuildBackupZip(onProgress=()=>{}){
  const JSZip=await v20ZipLibrary();const zip=new JSZip();
  const data=await v20CollectBackupData();zip.file('backup.json',JSON.stringify(data));
  const objectMap=new Map();
  for(const row of data.tables.photos||[]){if(row.object_path)objectMap.set(`${row.bucket_id||'cloud-media'}|${row.object_path}`,{bucket:row.bucket_id||'cloud-media',path:row.object_path,kind:'media'});}
  for(const row of data.tables.note_attachments||[]){if(row.object_path)objectMap.set(`note-attachments|${row.object_path}`,{bucket:'note-attachments',path:row.object_path,kind:'attachment'});}
  for(const row of data.tables.finance_categories||[]){if(String(row.icon||'').startsWith('custom:')){const path=row.icon.slice(7);objectMap.set(`finance-category-icons|${path}`,{bucket:'finance-category-icons',path,kind:'finance_category_icon'});}}
  const objects=[...objectMap.values()];let completed=0;const manifest=[];
  for(const object of objects){
    try{const {data:blob,error}=await state.supabase.storage.from(object.bucket).download(object.path);if(error)throw error;const archivePath=`objects/${object.bucket}/${object.path}`;zip.file(archivePath,blob);manifest.push({bucket:object.bucket,path:object.path,archivePath,kind:object.kind,size:blob.size});}
    catch(error){manifest.push({bucket:object.bucket,path:object.path,kind:object.kind,missing:true,error:String(error.message||error)});}
    completed++;onProgress(objects.length?completed/objects.length:1,completed,objects.length);
  }
  const preferences={theme:localStorage.getItem('cloudin-theme'),language:localStorage.getItem('cloudin-language'),deviceMode:localStorage.getItem('cloudin-device'),dashboardWidgets:localStorage.getItem('cloudin-dashboard-widgets')};
  zip.file('preferences.json',JSON.stringify(preferences,null,2));
  zip.file('objects-manifest.json',JSON.stringify(manifest,null,2));
  data.manifestVersion=1;data.objectManifestPath='objects-manifest.json';
  zip.file('backup.json',JSON.stringify(data));
  zip.file('README.txt',`Cloud-in Backup v2\nDibuat: ${data.createdAt}\nPemilik: ${data.ownerId}\nBackup mencakup metadata dan objek Storage yang berhasil diunduh. Objek Private Vault tetap disalin sebagai ciphertext; file tidak didekripsi. Pemulihan menggunakan mode merge dan tidak menghapus data yang lebih baru. Objek yang gagal diunduh ditandai pada objects-manifest.json.`);
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:5}},meta=>onProgress(meta.percent/100,completed,objects.length));
  return {blob,data,manifest};
}
async function v20ExportBackup(){
  if(state.v20BackupBusy)return;state.v20BackupBusy=true;
  try{setProgressDialog('Menyiapkan backup','Mengumpulkan data dan file...','File Vault disalin sebagai ciphertext dan tidak didekripsi.');const result=await v20BuildBackupZip((pct,done,total)=>updateProgressDialog(Math.round(pct*100),'Membuat backup',`${done}/${total} objek diproses.`,false));triggerDownload(result.blob,`cloud-in-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.zip`);updateProgressDialog(100,'Backup berhasil dibuat',`${result.data.tables.notes?.length||0} catatan · ${result.data.tables.photos?.length||0} media.`,true);await v20LogActivity('backup.export','backup',null,'Backup ZIP diekspor',{bytes:result.blob.size});}
  catch(error){console.error(error);updateProgressDialog(100,'Backup gagal',error.message||'Terjadi kesalahan saat membuat backup.',false,true);}
  finally{state.v20BackupBusy=false;}
}
async function v20UploadCloudBackup(){
  if(state.v20BackupBusy)return;state.v20BackupBusy=true;
  try{setProgressDialog('Menyimpan backup cloud','Mengumpulkan data dan file...','Backup disimpan pada bucket private milik akun.');const result=await v20BuildBackupZip((pct,done,total)=>updateProgressDialog(Math.round(pct*80),'Menyiapkan backup',`${done}/${total} objek diproses.`,false));const path=`${state.user.id}/backups/${Date.now()}_cloud-in-v2.zip`;const {error}=await state.supabase.storage.from('cloud-backups').upload(path,result.blob,{upsert:false,contentType:'application/zip'});if(error)throw error;const {error:logError}=await state.supabase.from('cloudin_backups').insert({owner_id:state.user.id,object_path:path,size_bytes:result.blob.size,record_count:Object.values(result.data.tables).reduce((n,a)=>n+(a?.length||0),0),created_at:v20NowIso()});if(logError)throw logError;updateProgressDialog(100,'Backup cloud berhasil',`Disimpan secara privat · ${humanSize(result.blob.size)}`,true);await v20LogActivity('backup.cloud','backup',path,'Backup cloud dibuat',{bytes:result.blob.size});return true;}
  catch(error){updateProgressDialog(100,'Backup cloud gagal',error.message||'Pastikan migrasi v2.0 sudah dijalankan.',false,true);return false;}
  finally{state.v20BackupBusy=false;}
}
async function v20RestoreBackupFile(file){
  if(!file||file.size>1024*1024*1024)return toast('Pilih backup ZIP yang valid (maksimal 1 GB).','error');
  const ok=await confirmDialog('Pulihkan backup Cloud-in?','Pemulihan menggunakan mode MERGE: data backup akan digabung atau memperbarui item dengan ID sama. Data baru yang tidak ada di backup tidak dihapus.','Pulihkan backup');if(!ok)return;
  setProgressDialog('Memeriksa backup','Membaca arsip...','Belum ada data yang diubah.');
  try{
    const JSZip=await v20ZipLibrary();const zip=await JSZip.loadAsync(file);const dataFile=zip.file('backup.json');if(!dataFile)throw new Error('File backup.json tidak ditemukan.');const backup=JSON.parse(await dataFile.async('string'));
    if(backup.format!=='cloudin-backup'||!backup.tables||Number(backup.version)!==2)throw new Error('Format backup tidak didukung.');
    if(backup.ownerId!==state.user.id)throw new Error('Backup ini dibuat oleh akun Cloud-in yang berbeda. Masuk menggunakan akun asal untuk memulihkannya.');
    const tables=backup.tables;const manifest=zip.file('objects-manifest.json')?JSON.parse(await zip.file('objects-manifest.json').async('string')):[];
    const missingObjects=new Set(manifest.filter(x=>x.missing).map(x=>`${x.bucket}|${x.path}`));
    const missingCount=missingObjects.size;
    if(missingCount){
      tables.photos=(tables.photos||[]).filter(row=>!missingObjects.has(`${row.bucket_id||'cloud-media'}|${row.object_path}`));
      tables.note_attachments=(tables.note_attachments||[]).filter(row=>!missingObjects.has(`note-attachments|${row.object_path}`));
      for(const row of tables.finance_categories||[])if(String(row.icon||'').startsWith('custom:')&&missingObjects.has(`finance-category-icons|${row.icon.slice(7)}`))row.icon='wallet';
    }
    const manifestMap=new Map(manifest.filter(x=>x.archivePath&&!x.missing).map(x=>[`${x.bucket}|${x.path}`,x]));
    const pathMap=new Map();
    const objectRows=[];
    for(const row of tables.photos||[])if(row.object_path)objectRows.push({bucket:row.bucket_id||'cloud-media',path:row.object_path,row,field:'object_path'});
    for(const row of tables.note_attachments||[])if(row.object_path)objectRows.push({bucket:'note-attachments',path:row.object_path,row,field:'object_path'});
    for(const row of tables.finance_categories||[])if(String(row.icon||'').startsWith('custom:'))objectRows.push({bucket:'finance-category-icons',path:row.icon.slice(7),row,field:'icon'});
    let objectDone=0;
    for(const item of objectRows){
      const found=manifestMap.get(`${item.bucket}|${item.path}`);
      if(found){
        const entry=zip.file(found.archivePath);
        if(entry){
          const blob=await entry.async('blob');
          const oldPrefix=`${backup.ownerId}/`;
          const targetPath=item.path.startsWith(oldPrefix)?`${state.user.id}/${item.path.slice(oldPrefix.length)}`:item.path;
          const {error}=await state.supabase.storage.from(item.bucket).upload(targetPath,blob,{upsert:true,contentType:blob.type||item.row.mime_type||'application/octet-stream'});
          if(error)throw new Error(`Storage ${item.bucket}: ${error.message}`);
          pathMap.set(`${item.bucket}|${item.path}`,targetPath);
          item.row[item.field]=item.field==='icon'?`custom:${targetPath}`:targetPath;
        }
      }
      objectDone++;updateProgressDialog(Math.round(objectDone/Math.max(1,objectRows.length)*25),'Memulihkan file',`${objectDone}/${objectRows.length} objek`,false);
    }
    const ordered=['albums','notes','private_vault_settings','finance_wallets','finance_categories','finance_budgets','finance_goals','finance_transactions','finance_recurring_rules','finance_liabilities','photos','note_attachments','note_versions','finance_recurring_runs','cloudin_devices','cloudin_activity_logs'];
    let done=0;
    for(const table of ordered){
      const rows=tables[table]||[];
      if(rows.length){
        const payload=rows.map(row=>({...row,owner_id:state.user.id}));
        let conflict='id';let ignoreDuplicates=false;
        if(table==='private_vault_settings')conflict='owner_id';
        if(table==='cloudin_devices')conflict='owner_id,device_id';
        if(table==='finance_recurring_runs'){conflict='rule_id,occurrence_date';ignoreDuplicates=true;}
        const {error}=await state.supabase.from(table).upsert(payload,{onConflict:conflict,ignoreDuplicates});
        if(error&&!/does not exist|schema cache/i.test(error.message))throw new Error(`${table}: ${error.message}`);
      }
      done++;updateProgressDialog(25+Math.round(done/ordered.length*70),'Memulihkan data',`${table} selesai`,false);
    }
    const prefsFile=zip.file('preferences.json');
    if(prefsFile){const prefs=JSON.parse(await prefsFile.async('string'));if(prefs.theme){localStorage.setItem('cloudin-theme',prefs.theme);setTheme(prefs.theme);}if(prefs.language){setCloudinLanguageV190(prefs.language);renderSettings();}if(prefs.deviceMode){localStorage.setItem('cloudin-device',prefs.deviceMode);state.deviceMode=prefs.deviceMode;applyDeviceMode(prefs.deviceMode);}if(prefs.dashboardWidgets)localStorage.setItem('cloudin-dashboard-widgets',prefs.dashboardWidgets);}
    await Promise.all([loadNotes(),loadAlbums(),loadAllMedia(),loadFinanceData()]);await refreshStorageStats();updateProgressDialog(100,'Pemulihan selesai',`Data digabungkan. ${missingCount?`${missingCount} objek yang gagal masuk backup dilewati agar tidak membuat file rusak. `:''}Data lain yang tidak terdapat di backup tetap dipertahankan.`,true);await v20LogActivity('backup.restore','backup',null,'Backup dipulihkan',{sourceCreatedAt:backup.createdAt,objectsRestored:objectDone});
  }catch(error){updateProgressDialog(100,'Pemulihan gagal',error.message||'Backup tidak dapat dipulihkan.',false,true);}
}
async function v20OpenBackupCenter(){
  let history=[];try{const {data,error}=await state.supabase.from('cloudin_backups').select('*').order('created_at',{ascending:false}).limit(20);if(!error)history=data||[];}catch{}
  setModal(`<div class="modal-head"><div><span class="eyebrow">BACKUP & RESTORE CENTER</span><h2>Pusat pencadangan</h2><p>Export dan pulihkan data Cloud-in secara aman.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body v20-backup-center"><div class="v20-backup-info"><b>Backup lengkap v2</b><p>Catatan, lampiran, album, foto/video, Vault terenkripsi, dompet, transaksi, kategori, anggaran, target, dan konfigurasi terkait.</p><small>Restore memakai mode merge. Data yang tidak ada di backup tidak dihapus.</small></div><button class="primary-button liquid" data-action="v20-backup-export">${iconMarkup('download')} Unduh backup ZIP</button><button class="secondary-button liquid" data-action="v20-backup-cloud">${iconMarkup('cloud')} Simpan backup ke cloud</button><label class="secondary-button liquid v20-file-label">${iconMarkup('upload')} Pulihkan dari ZIP<input id="v20RestoreInput" type="file" accept=".zip,application/zip" hidden></label><label class="v20-auto-backup"><input id="v20AutoBackupToggle" type="checkbox" ${localStorage.getItem('cloudin-auto-backup')==='true'?'checked':''}><span><b>Backup otomatis harian</b><small>Berjalan saat aplikasi dibuka dan koneksi tersedia, bukan ketika browser sepenuhnya tertutup.</small></span></label><div class="v20-cloud-backups"><h3>Backup cloud terbaru</h3>${history.map(row=>`<div class="v20-backup-row"><span>${iconMarkup('fileArchive')}</span><div><b>${escapeHTML(formatDate(row.created_at,{hour:'2-digit',minute:'2-digit'}))}</b><small>${humanSize(row.size_bytes)} · ${Number(row.record_count||0)} record</small></div><button class="icon-button liquid" data-action="v20-backup-download" data-path="${escapeHTML(row.object_path)}" aria-label="Unduh backup">${iconMarkup('download')}</button></div>`).join('')||'<p class="muted">Belum ada backup cloud.</p>'}</div></div>`, 'v20-backup-modal');
  $('#v20RestoreInput')?.addEventListener('change',event=>{const file=event.target.files?.[0];if(file)void v20RestoreBackupFile(file);});
  $('#v20AutoBackupToggle')?.addEventListener('change',event=>{localStorage.setItem('cloudin-auto-backup',String(event.target.checked));toast(event.target.checked?'Backup otomatis aktif saat aplikasi dibuka.':'Backup otomatis dinonaktifkan.');});
}
async function v20DownloadCloudBackup(path){const {data,error}=await state.supabase.storage.from('cloud-backups').download(path);if(error)return toast(error.message,'error');triggerDownload(data,path.split('/').pop()||'cloud-in-backup.zip');}
async function v20MaybeAutoBackup(){
  if(localStorage.getItem('cloudin-auto-backup')!=='true'||!navigator.onLine||!state.user||state.v20BackupBusy)return;
  const last=Number(localStorage.getItem('cloudin-auto-backup-last')||0);if(Date.now()-last<24*60*60*1000)return;
  const uploaded=await v20UploadCloudBackup();if(uploaded)localStorage.setItem('cloudin-auto-backup-last',String(Date.now()));
}

/* Security: register this browser, show activity, support Supabase Auth TOTP MFA, and global sign-out. */
async function v20LogActivity(action,entityType=null,entityId=null,summary='',metadata={}){
  if(!state.user||!state.supabase)return;
  try{await state.supabase.from('cloudin_activity_logs').insert({owner_id:state.user.id,action,entity_type:entityType,entity_id:entityId,summary:String(summary).slice(0,240),metadata});}catch(error){console.warn('Activity log:',error);}
}
async function v20RegisterDevice(){
  const key='cloudin-device-id';let deviceId=localStorage.getItem(key);if(!deviceId){deviceId=crypto.randomUUID();localStorage.setItem(key,deviceId);}
  const payload={owner_id:state.user.id,device_id:deviceId,device_name:v20DeviceLabel(),user_agent:(navigator.userAgent||'').slice(0,300),last_seen_at:v20NowIso()};
  const {error}=await state.supabase.from('cloudin_devices').upsert(payload,{onConflict:'owner_id,device_id'});if(error&&!/does not exist|schema cache/i.test(error.message))console.warn('Device registry:',error.message);
}
async function v20OpenSecurityCenter(){
  const factors=await state.supabase.auth.mfa.listFactors().catch(()=>({data:{all:[]}}));
  const mfa=(factors.data?.totp||[]).filter(x=>x.status==='verified');
  const {data:devices}=await state.supabase.from('cloudin_devices').select('*').order('last_seen_at',{ascending:false}).limit(20);
  const {data:logs}=await state.supabase.from('cloudin_activity_logs').select('*').order('created_at',{ascending:false}).limit(25);
  setModal(`<div class="modal-head"><div><span class="eyebrow">ACCOUNT SECURITY</span><h2>Keamanan akun</h2><p>Perangkat terdaftar, MFA, dan aktivitas.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body v20-security-center"><section><h3>Autentikasi dua langkah</h3><p>${mfa.length?'MFA TOTP aktif.':'MFA belum diaktifkan.'}</p><button class="secondary-button liquid" data-action="v20-mfa-toggle">${mfa.length?'Kelola faktor MFA':'Aktifkan MFA TOTP'}</button></section><section><h3>Perangkat terdaftar</h3>${(devices||[]).map(d=>`<div class="v20-device-row"><span>${iconMarkup('monitorSmartphone')}</span><div><b>${escapeHTML(d.device_name||'Browser')}</b><small>${escapeHTML(d.last_seen_at?formatDate(d.last_seen_at,{hour:'2-digit',minute:'2-digit'}):'')}</small></div><small>${d.device_id===localStorage.getItem('cloudin-device-id')?'Perangkat ini':''}</small></div>`).join('')||'<p class="muted">Belum ada riwayat perangkat. Jalankan migrasi v2.0.</p>'}</section><section><h3>Aktivitas terbaru</h3>${(logs||[]).map(log=>`<div class="v20-activity-row"><b>${escapeHTML(log.summary||log.action)}</b><small>${escapeHTML(formatDate(log.created_at,{hour:'2-digit',minute:'2-digit'}))}</small></div>`).join('')||'<p class="muted">Belum ada aktivitas tercatat.</p>'}</section><button class="danger-button liquid" data-action="v20-global-logout">Keluar dari semua perangkat</button><small class="muted">Logout global mengakhiri sesi Supabase pada semua perangkat yang menggunakan akun ini. Data cloud tidak dihapus.</small></div>`, 'v20-security-modal');
}
async function v20StartMfa(){
  const {data,error}=await state.supabase.auth.mfa.enroll({factorType:'totp',friendlyName:`Cloud-in ${v20DeviceLabel()}`});
  if(error)return toast(`MFA gagal dimulai: ${error.message}`,'error');
  setModal(`<div class="modal-head"><div><span class="eyebrow">TWO-FACTOR AUTH</span><h2>Verifikasi authenticator</h2><p>Tambahkan faktor ini ke aplikasi authenticator.</p></div></div><div class="modal-body v20-mfa-enroll">${data.totp?.qr_code?`<img alt="QR code MFA" src="${data.totp.qr_code}">`:''}<p>Secret manual: <code>${escapeHTML(data.totp?.secret||'')}</code></p><label>Kode 6 digit<input id="v20MfaCode" inputmode="numeric" maxlength="6" pattern="[0-9]{6}"></label><button class="primary-button liquid" data-action="v20-mfa-verify" data-factor-id="${escapeHTML(data.id)}">Verifikasi dan aktifkan</button></div>`, 'v20-mfa-modal');
}
async function v20VerifyMfa(factorId){const code=$('#v20MfaCode')?.value.trim()||'';if(!/^\d{6}$/.test(code))return toast('Masukkan kode enam digit.','error');const challenge=await state.supabase.auth.mfa.challenge({factorId});if(challenge.error)return toast(challenge.error.message,'error');const verify=await state.supabase.auth.mfa.verify({factorId,challengeId:challenge.data.id,code});if(verify.error)return toast(verify.error.message,'error');toast('MFA berhasil diaktifkan.');await v20OpenSecurityCenter();}
async function v20GlobalLogout(){const ok=await confirmDialog('Keluar dari semua perangkat?','Semua sesi login Supabase untuk akun ini akan diakhiri. Data cloud tetap tersimpan.','Keluar dari semua perangkat');if(!ok)return;await v20LogActivity('auth.global_signout','account',state.user.id,'Logout seluruh perangkat');const {error}=await state.supabase.auth.signOut({scope:'global'});if(error)toast(error.message,'error');}

/* Finance v2: recurring entries, calendar, liabilities, and export tools. */
FINANCE_PAGE_META_V172.recurring={title:'Transaksi berulang',subtitle:'Jadwal transaksi rutin dan pengingat jatuh tempo.'};
FINANCE_PAGE_META_V172.liabilities={title:'Hutang & piutang',subtitle:'Pantau uang yang kamu pinjam atau pinjamkan.'};
FINANCE_PAGE_META_V172.calendar={title:'Kalender keuangan',subtitle:'Lihat transaksi dan jadwal rutin berdasarkan tanggal.'};
async function v20LoadFinanceExtras(){
  if(!state.user||!state.supabase)return;
  const [rec,liab]=await Promise.all([
    state.supabase.from('finance_recurring_rules').select('*').order('next_run_on'),
    state.supabase.from('finance_liabilities').select('*').order('due_date',{ascending:true,nullsFirst:false})
  ]);
  state.v20RecurringRules=rec.data||[];state.v20Liabilities=liab.data||[];
  for(const [name,r] of [['transaksi berulang',rec],['hutang/piutang',liab]])if(r.error&&!/does not exist|schema cache/i.test(r.error.message))console.warn(name,r.error.message);
}
const v20LoadFinanceBase=loadFinanceData;
loadFinanceData=async function(){await v20LoadFinanceBase();await v20LoadFinanceExtras();};
function v20RenderRecurring(root){
  root.innerHTML=`<div class="v20-finance-toolbar"><button class="primary-button liquid" data-action="v20-recurring-add">${iconMarkup('plus')} Tambah jadwal</button><p class="muted">Jadwal tidak otomatis membebankan dompet di latar belakang. Ketika jatuh tempo, kamu meninjau lalu menekan Catat transaksi agar tidak ada pemotongan tanpa persetujuan.</p></div><div class="v20-finance-list">${state.v20RecurringRules.map(row=>`<article class="finance-panel glass-panel v20-rule-row"><div><b>${escapeHTML(row.title)}</b><small>${escapeHTML(row.type==='income'?'Pemasukan':'Pengeluaran')} · ${escapeHTML(row.frequency)} · Berikutnya ${formatDate(row.next_run_on)}</small></div><strong>${rupiah(row.amount)}</strong><button class="secondary-button liquid" data-action="v20-recurring-run" data-id="${escapeHTML(row.id)}" ${row.is_active===false?'disabled':''}>Catat sekarang</button><button class="icon-button liquid" data-action="v20-recurring-delete" data-id="${escapeHTML(row.id)}" aria-label="Hapus jadwal">${iconMarkup('trash')}</button></article>`).join('')||'<p class="muted">Belum ada transaksi berulang.</p>'}</div>`;
}
function v20RecurringModal(){const wallets=(state.financeWallets||[]).map(w=>`<option value="${w.id}">${escapeHTML(w.name)}</option>`).join('');const cats=financeCategoriesForV172('expense');setModal(`<div class="modal-head"><div><span class="eyebrow">RECURRING RULE</span><h2>Jadwalkan transaksi</h2></div><button class="modal-close" data-action="close-modal">×</button></div><form id="v20RecurringForm" class="modal-body finance-form"><label>Nama transaksi</label><input id="v20RecurringTitle" required maxlength="100"><label>Jenis</label><select id="v20RecurringType"><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select><label>Nominal (Rp)</label><input id="v20RecurringAmount" type="number" min="1" required><label>Kategori</label><select id="v20RecurringCategory">${cats.map(c=>`<option>${escapeHTML(c.name)}</option>`).join('')}</select><label>Dompet</label><select id="v20RecurringWallet">${wallets}</select><label>Frekuensi</label><select id="v20RecurringFrequency"><option value="weekly">Mingguan</option><option value="monthly" selected>Bulanan</option><option value="yearly">Tahunan</option></select><label>Jatuh tempo pertama</label><input id="v20RecurringDate" type="date" value="${new Date().toISOString().slice(0,10)}" required><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan jadwal</button></div></form>`,'finance-modal');}
function v20RenderLiabilities(root){root.innerHTML=`<div class="v20-finance-toolbar"><button class="primary-button liquid" data-action="v20-liability-add">${iconMarkup('plus')} Tambah hutang/piutang</button></div><div class="v20-finance-list">${state.v20Liabilities.map(row=>{const remaining=Math.max(0,Number(row.total_amount)-Number(row.paid_amount));return `<article class="finance-panel glass-panel v20-rule-row"><div><b>${escapeHTML(row.title)}</b><small>${row.kind==='debt'?'Hutang':'Piutang'} · ${escapeHTML(row.person||'Tanpa nama')} · ${row.due_date?formatDate(row.due_date):'Tanpa jatuh tempo'}</small><small>${rupiah(row.paid_amount)} dibayar dari ${rupiah(row.total_amount)}</small></div><strong>${rupiah(remaining)}</strong>${remaining>0?`<button class="secondary-button liquid" data-action="v20-liability-pay" data-id="${escapeHTML(row.id)}">Catat pembayaran</button>`:'<span class="connection-state good">Lunas</span>'}<button class="icon-button liquid" data-action="v20-liability-delete" data-id="${escapeHTML(row.id)}" aria-label="Hapus">${iconMarkup('trash')}</button></article>`;}).join('')||'<p class="muted">Belum ada hutang atau piutang.</p>'}</div>`;}
function v20LiabilityPayModal(row){
  const remaining=Math.max(0,Number(row.total_amount)-Number(row.paid_amount));
  const wallets=(state.financeWallets||[]).map(wallet=>`<option value="${wallet.id}">${escapeHTML(wallet.name)} · ${rupiah(wallet.current_balance)}</option>`).join('');
  setModal(`<div class="modal-head"><div><span class="eyebrow">LIABILITY PAYMENT</span><h2>${row.kind==='debt'?'Bayar hutang':'Terima piutang'}</h2><p>${escapeHTML(row.title)} · Sisa ${rupiah(remaining)}</p></div><button class="modal-close" data-action="close-modal">×</button></div><form id="v20LiabilityPayForm" class="modal-body finance-form"><input type="hidden" id="v20LiabilityPayId" value="${escapeHTML(row.id)}"><label>Nominal pembayaran (Rp)</label><input id="v20LiabilityPayAmount" type="number" min="1" max="${remaining}" step="1" value="${remaining}" required><label>${row.kind==='debt'?'Dompet sumber pembayaran':'Dompet penerima'}</label><select id="v20LiabilityPayWallet" required>${wallets}</select><label>Tanggal transaksi</label><input id="v20LiabilityPayDate" type="datetime-local" value="${new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)}" required><div class="modal-foot"><button type="button" class="secondary-button liquid" data-action="close-modal">Batal</button><button class="primary-button liquid">Catat pembayaran</button></div></form>`,'finance-modal');
}
function v20LiabilityModal(){setModal(`<div class="modal-head"><div><span class="eyebrow">LIABILITIES</span><h2>Catat hutang / piutang</h2></div><button class="modal-close" data-action="close-modal">×</button></div><form id="v20LiabilityForm" class="modal-body finance-form"><label>Jenis</label><select id="v20LiabilityKind"><option value="debt">Hutang saya</option><option value="receivable">Piutang saya</option></select><label>Nama / keterangan</label><input id="v20LiabilityTitle" required maxlength="100"><label>Orang terkait (opsional)</label><input id="v20LiabilityPerson" maxlength="100"><label>Nominal total (Rp)</label><input id="v20LiabilityAmount" type="number" min="1" required><label>Sudah dibayar (Rp)</label><input id="v20LiabilityPaid" type="number" min="0" value="0"><label>Jatuh tempo</label><input id="v20LiabilityDue" type="date"><label>Catatan</label><textarea id="v20LiabilityNote" rows="2"></textarea><div class="modal-foot"><span></span><button class="primary-button liquid">Simpan</button></div></form>`,'finance-modal');}
function v20RenderFinanceCalendar(root){const events=[...(state.financeTransactions||[]).map(row=>({date:row.transaction_at,title:row.title,kind:row.type,amount:Number(row.amount),status:'Transaksi'})),...(state.v20RecurringRules||[]).filter(r=>r.is_active!==false).map(row=>({date:row.next_run_on,title:row.title,kind:row.type,amount:Number(row.amount),status:'Jadwal'}))].sort((a,b)=>new Date(a.date)-new Date(b.date));root.innerHTML=`<section class="finance-panel glass-panel"><div class="finance-panel-head"><div><span class="eyebrow">CASHFLOW CALENDAR</span><h2>Agenda keuangan</h2></div></div>${events.slice(0,120).map(e=>`<div class="finance-transaction-row"><span class="transaction-mark ${e.kind}">${iconMarkup('calendar')}</span><div><b>${escapeHTML(e.title)}</b><small>${escapeHTML(e.status)} · ${formatDate(e.date)}</small></div><strong>${e.kind==='income'?'+':'−'}${rupiah(e.amount)}</strong></div>`).join('')||'<p class="muted">Belum ada agenda keuangan.</p>'}</section>`;}
const v20RenderFinanceBase=renderFinance;
renderFinance=function(root){root=root||$('#financeContent');const page=state.financePage||'dashboard';if(page==='recurring'){financePageHeaderV172(page);v20RenderRecurring(root);hydrateIcons(root);return;}if(page==='liabilities'){financePageHeaderV172(page);v20RenderLiabilities(root);hydrateIcons(root);return;}if(page==='calendar'){financePageHeaderV172(page);v20RenderFinanceCalendar(root);hydrateIcons(root);return;}v20RenderFinanceBase(root);if(page==='dashboard'){const host=root.querySelector('.finance-feature-links');if(host&&!host.querySelector('[data-finance-page="recurring"]')){host.insertAdjacentHTML('beforeend',`<button data-finance-page="recurring"><span>${iconMarkup('repeat')}</span><b>Transaksi berulang</b><small>Jadwal rutin dan tagihan</small><span>${iconMarkup('chevronRight')}</span></button><button data-finance-page="liabilities"><span>${iconMarkup('handCoins')}</span><b>Hutang & piutang</b><small>Kelola kewajiban dan tagihan</small><span>${iconMarkup('chevronRight')}</span></button><button data-finance-page="calendar"><span>${iconMarkup('calendar')}</span><b>Kalender keuangan</b><small>Agenda arus kas</small><span>${iconMarkup('chevronRight')}</span></button>`);hydrateIcons(host);}}if(page==='reports'&&!root.querySelector('.v20-finance-export')){root.insertAdjacentHTML('afterbegin',`<div class="v20-finance-export"><button class="secondary-button liquid" data-action="v20-finance-export-csv">CSV</button><button class="secondary-button liquid" data-action="v20-finance-export-xlsx">Excel</button><button class="secondary-button liquid" data-action="v20-finance-export-pdf">PDF</button></div>`);hydrateIcons(root.querySelector('.v20-finance-export'));}};

async function v20FinanceExport(format){
  const rows=financeFilteredTransactionsV172({report:true});const headers=['Tanggal','Jenis','Nama','Kategori','Nominal','Dompet','Catatan'];const data=rows.map(r=>[r.transaction_at,r.type,r.title,r.category,r.amount,state.financeWallets.find(w=>w.id===r.wallet_id)?.name||'',r.note||'']);
  if(format==='csv'){const csv=[headers,...data].map(row=>row.map((v,index)=>{let value=String(v??'');if(index!==4&&/^[\s]*[=+@-]/.test(value))value=`'${value}`;return `"${value.replace(/"/g,'""')}"`;}).join(',')).join('\r\n');triggerDownload(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}),`laporan-keuangan-${Date.now()}.csv`);return;}
  if(format==='xlsx'){try{const XLSX=await import('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm');const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([headers,...data]),'Transaksi');XLSX.writeFile(wb,`laporan-keuangan-${Date.now()}.xlsx`);return;}catch(error){toast('Export Excel membutuhkan koneksi untuk memuat library. Mengunduh CSV sebagai alternatif.','warning');return v20FinanceExport('csv');}}
  const win=window.open('about:blank','_blank');if(!win)return toast('Popup diblokir. Izinkan popup untuk cetak PDF.','warning');win.document.write(`<!doctype html><html><head><title>Laporan Keuangan Cloud-in</title><style>body{font:12px Arial;padding:28px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse}td,th{padding:7px;border:1px solid #ccc;text-align:left}th{background:#eee}.num{text-align:right}</style></head><body><h1>Laporan Keuangan Cloud-in</h1><p>${new Date().toLocaleString('id-ID')}</p><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${data.map(row=>`<tr>${row.map((v,i)=>`<td>${escapeHTML(i===4?rupiah(v):v)}</td>`).join('')}</tr>`).join('')}</tbody></table><script>window.onload=()=>window.print()</script></body></html>`);win.document.close();
}

/* Dashboard widgets: compact summaries that link to their owning module. */
const v20RenderDashboardBase=renderDashboardV190;
renderDashboardV190=function(){v20RenderDashboardBase();const root=$('#dashboardContent');if(!root)return;const prefs=state.v20DashboardPrefs;const t=financeTotals();const cards=`<div class="v20-dashboard-grid">${prefs.finance?`<button class="v20-dashboard-widget glass-panel" data-view="finance"><span>${iconMarkup('wallet')}</span><b>Keuangan</b><strong>${rupiah(t.balance)}</strong><small>Saldo seluruh dompet</small></button>`:''}${prefs.storage?`<button class="v20-dashboard-widget glass-panel" data-view="storage"><span>${iconMarkup('cloud')}</span><b>Penyimpanan</b><strong>${humanSize(state.storageStats?.used||0)}</strong><small>Ruang terpakai</small></button>`:''}${prefs.recent?`<button class="v20-dashboard-widget glass-panel" data-view="notes"><span>${iconMarkup('note')}</span><b>Catatan</b><strong>${state.notes.filter(n=>!n.deleted_at&&!n.is_archived).length}</strong><small>Catatan aktif</small></button>`:''}${prefs.ai?`<button class="v20-dashboard-widget glass-panel" data-view="assistant"><span>${iconMarkup('sparkles')}</span><b>Asisten AI</b><strong>Cloud-in AI</strong><small>Tanya dan analisis data</small></button>`:''}</div><div class="v20-dashboard-tools"><button class="secondary-button liquid" data-action="v20-global-search">${iconMarkup('search')} Pencarian global</button><button class="secondary-button liquid" data-action="v20-backup-open">${iconMarkup('shieldCheck')} Backup & Restore</button><button class="secondary-button liquid" data-action="v20-dashboard-widgets">${iconMarkup('sliders')} Atur widget</button></div>`;root.insertAdjacentHTML('afterbegin',cards);hydrateIcons(root);};
function v20OpenDashboardWidgetSettings(){const names=[['finance','Keuangan'],['storage','Penyimpanan'],['recent','Catatan'],['ai','Asisten AI']];setModal(`<div class="modal-head"><div><span class="eyebrow">DASHBOARD PERSONALIZATION</span><h2>Atur widget dashboard</h2></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body">${names.map(([key,label])=>`<label class="v20-widget-toggle"><input type="checkbox" data-v20-widget="${key}" ${state.v20DashboardPrefs[key]?'checked':''}><span>${label}</span></label>`).join('')}</div><div class="modal-foot"><span></span><button class="primary-button liquid" data-action="v20-dashboard-widgets-save">Simpan</button></div>`,'v20-widget-modal');}

/* Settings extensions */
const v20RenderSettingsBase=renderSettings;
renderSettings=function(){v20RenderSettingsBase();const root=$('#settingsContent');if(!root||root.querySelector('#v20DataCareCard'))return;root.insertAdjacentHTML('beforeend',`<section class="settings-card glass-panel" id="v20DataCareCard"><div class="settings-card-title">${iconMarkup('shieldCheck')}<div><strong>Backup & Restore</strong><small>Cadangkan dan pulihkan seluruh data cloud</small></div></div><p class="settings-help">Backup ZIP mencakup metadata dan objek Storage yang dapat dibaca akun. Objek Private Vault tetap berupa ciphertext.</p><button class="secondary-button liquid" data-action="v20-backup-open">Buka Backup Center</button></section><section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup('history')}<div><strong>Version History</strong><small>Riwayat perubahan catatan</small></div></div><p class="settings-help">Setelah migrasi v2.0, setiap perubahan isi catatan menyimpan snapshot versi sebelumnya.</p><small class="muted">Buka catatan → Riwayat untuk memulihkan versi tertentu.</small></section><section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup('wifi')}<div><strong>Offline & Smart Sync</strong><small>Antrean perubahan dan deteksi konflik</small></div></div><div class="settings-row"><span>Status</span><span class="connection-state ${navigator.onLine?'good':'warning'}">${navigator.onLine?'Online':'Offline'}</span></div><p class="settings-help">Catatan teks dapat disunting offline dan disinkronkan saat koneksi kembali. Lampiran dan media memerlukan koneksi.</p><button class="secondary-button liquid" data-action="v20-sync-now">Sinkronkan sekarang</button><button class="secondary-button liquid" data-action="v20-sync-conflicts">Tinjau konflik (${state.v20SyncConflicts.length})</button></section><section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup('monitorSmartphone')}<div><strong>Perangkat & Aktivitas</strong><small>Perangkat dikenal, MFA, dan sesi</small></div></div><button class="secondary-button liquid" data-action="v20-security-open">Buka Security Center</button></section>`);hydrateIcons(root);};

/* Wrap workspace entry so local queue, devices, and optional daily backup initialize after auth. */
const v20EnterWorkspaceBase=enterWorkspace;
enterWorkspace=async function(user){await v20EnterWorkspaceBase(user);await v20CacheNotes(state.notes||[]);await v20RegisterDevice();await v20SyncOfflineNotes();void v20MaybeAutoBackup();};

/* Emotion commands and language monitoring for the AI robot are local-only. */
function v20DetectRobotInstruction(prompt){const text=String(prompt||'').toLocaleLowerCase('id-ID');if(!/(buat|ubah|tampilkan|jadi|ekspresi|mimik|robot)/i.test(text))return null;for(const [word,mood] of Object.entries(V20_MOODS)){if(new RegExp(`\\b${word}\\b`,'i').test(text))return mood;}return null;}
function v20ContainsRudeLanguage(prompt){const words=String(prompt||'').toLocaleLowerCase('id-ID').normalize('NFKC').match(/[a-z0-9]+/g)||[];return words.some(word=>V20_RUDE_WORDS.includes(word));}
const v20AskAssistantBase=askAssistant;
askAssistant=async function(prompt){const requestedMood=v20DetectRobotInstruction(prompt);const rude=v20ContainsRudeLanguage(prompt);await v20AskAssistantBase(prompt);if(requestedMood){setAssistantRobotMood(requestedMood,ASSISTANT_ROBOT_MOODS[requestedMood]?.captionId||'');}else if(rude){setAssistantRobotMood('angry','Kamu kok kasar sih?! Aku tetap akan bantu, ya.');const last=$('#assistantMessages')?.lastElementChild;if(last&&!last.querySelector('.v20-tone-note')){const note=document.createElement('small');note.className='v20-tone-note';note.textContent='Kamu kok kasar sih?! Aku tetap akan bantu dengan sopan.';last.append(note);}}};

/* Capture-phase actions ensure new controls are handled once before legacy delegates. */
document.addEventListener('click',async(event)=>{
  const el=event.target.closest('[data-action]');const action=el?.dataset.action;if(!action)return;
  const stop=()=>{event.preventDefault();event.stopImmediatePropagation();};
  if(action==='v20-global-search'){stop();v20OpenGlobalSearch();return;}
  if(action==='v20-backup-open'){stop();await v20OpenBackupCenter();return;}
  if(action==='v20-backup-export'){stop();clearModal();await v20ExportBackup();return;}
  if(action==='v20-backup-cloud'){stop();clearModal();await v20UploadCloudBackup();return;}
  if(action==='v20-backup-download'){stop();await v20DownloadCloudBackup(el.dataset.path);return;}
  if(action==='v221-backup-toggle-select'){stop();state.v221BackupSelectMode=!state.v221BackupSelectMode;if(!state.v221BackupSelectMode)state.v221BackupSelected.clear();const button=el;button.innerHTML=`${iconMarkup('checkSquare')} ${state.v221BackupSelectMode?'Selesai':'Pilih'}`;v221BackupSelectionRefresh();return;}
  if(action==='v221-backup-delete-one'){stop();await v221DeleteCloudBackup(el.dataset.path);return;}
  if(action==='v221-backup-delete-selected'){stop();await v221DeleteSelectedCloudBackups();return;}
  if(action==='v221-backup-cancel-select'){stop();state.v221BackupSelectMode=false;state.v221BackupSelected.clear();v221BackupSelectionRefresh();return;}
  if(action==='cloudin-history-back'){stop();if(state.v221NavDepth>0)history.back();return;}
  if(action==='v20-note-history'){stop();await v20OpenNoteHistory(state.editor?.id);return;}
  if(action==='v20-restore-version'){stop();const {data,error}=await state.supabase.from('note_versions').select('*').eq('id',el.dataset.versionId).single();if(error)return toast(error.message,'error');const ok=await confirmDialog('Pulihkan versi catatan?',`Versi ${formatDate(data.created_at)} akan menggantikan isi catatan saat ini. Versi sekarang tetap tercatat sebagai snapshot baru.`,'Pulihkan versi');if(!ok)return;const {error:updateError}=await state.supabase.from('notes').update({title:data.title,body_html:data.body_html,is_draft:data.is_draft,tags:data.tags||[]}).eq('id',data.note_id);if(updateError)return toast(updateError.message,'error');clearModal();await loadNotes();const restored=state.notes.find(n=>n.id===data.note_id);if(restored)await openEditor(restored.id);await v20LogActivity('note.version_restore','note',data.note_id,'Versi catatan dipulihkan');return;}
  if(action==='v20-search-open'){stop();const kind=el.dataset.kind,id=el.dataset.id;clearModal();if(kind==='notes'){switchView('notes');await openEditor(id);}else if(kind==='finance'){const row=(state.financeTransactions||[]).find(item=>item.id===id);switchView('finance');openFinancePageV172('transactions');state.financeTxSearch=row?.title||'';renderFinance();}else if(kind==='albums'){switchView('gallery');await loadAlbums();const album=state.albums.find(a=>a.id===id);if(album){state.galleryRootMode='albums';state.currentAlbum=album;state.privateGallery=false;state.galleryMode='albums';state.galleryDay=null;state.galleryDateFilter='';await loadPhotoDays();}}else if(kind==='media'){const {data}=await state.supabase.from('photos').select('*').eq('id',id).eq('is_encrypted',false).single();if(data){switchView('gallery');state.currentAlbum=(state.albums||[]).find(a=>a.id===data.album_id&&!a.is_encrypted)||null;state.privateGallery=false;state.galleryMode='albums';state.galleryDay=null;await openGalleryDay(data.day_key);state.lightboxId=id;renderLightbox();}}return;}
  if(action==='v20-dashboard-widgets'){stop();v20OpenDashboardWidgetSettings();return;}
  if(action==='v20-dashboard-widgets-save'){stop();$$('[data-v20-widget]').forEach(input=>state.v20DashboardPrefs[input.dataset.v20Widget]=input.checked);localStorage.setItem('cloudin-dashboard-widgets',JSON.stringify(state.v20DashboardPrefs));clearModal();renderDashboardV190();return;}
  if(action==='v20-sync-now'){stop();await v20SyncOfflineNotes();return;}
  if(action==='v20-sync-conflicts'){stop();await v20OpenSyncConflicts();return;}
  if(action==='v20-conflict-local'){stop();await v20ResolveConflict(el.dataset.id,'local');return;}
  if(action==='v20-conflict-cloud'){stop();await v20ResolveConflict(el.dataset.id,'cloud');return;}
  if(action==='v20-security-open'){stop();await v20OpenSecurityCenter();return;}
  if(action==='v20-mfa-toggle'){stop();await v20StartMfa();return;}
  if(action==='v20-mfa-verify'){stop();await v20VerifyMfa(el.dataset.factorId);return;}
  if(action==='v20-global-logout'){stop();await v20GlobalLogout();return;}
  if(action==='v20-recurring-add'){stop();v20RecurringModal();return;}
  if(action==='v20-recurring-run'){stop();const {error}=await state.supabase.rpc('finance_run_recurring',{p_rule_id:el.dataset.id});if(error)return toast(error.message,'error');await loadFinanceData();renderFinance();toast('Transaksi rutin berhasil dicatat.');await v20LogActivity('finance.recurring_run','finance',el.dataset.id,'Transaksi berulang dicatat');return;}
  if(action==='v20-recurring-delete'){stop();const ok=await confirmDialog('Hapus jadwal berulang?','Riwayat transaksi yang sudah dibuat tidak ikut dihapus.','Hapus jadwal');if(!ok)return;const {error}=await state.supabase.from('finance_recurring_rules').delete().eq('id',el.dataset.id);if(error)return toast(error.message,'error');await loadFinanceData();renderFinance();return;}
  if(action==='v20-liability-add'){stop();v20LiabilityModal();return;}
  if(action==='v20-liability-pay'){stop();const row=state.v20Liabilities.find(x=>x.id===el.dataset.id);if(row)v20LiabilityPayModal(row);return;}
  if(action==='v20-liability-delete'){stop();const ok=await confirmDialog('Hapus catatan hutang/piutang?','Catatan ini akan dihapus. Transaksi pada dompet tidak berubah.','Hapus');if(!ok)return;const {error}=await state.supabase.from('finance_liabilities').delete().eq('id',el.dataset.id);if(error)return toast(error.message,'error');await loadFinanceData();renderFinance();return;}
  if(action==='v20-finance-export-csv'){stop();await v20FinanceExport('csv');return;}
  if(action==='v20-finance-export-xlsx'){stop();await v20FinanceExport('xlsx');return;}
  if(action==='v20-finance-export-pdf'){stop();await v20FinanceExport('pdf');return;}
},true);

document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id==='v20RecurringForm'){event.preventDefault();event.stopImmediatePropagation();const payload={owner_id:state.user.id,title:$('#v20RecurringTitle').value.trim(),type:$('#v20RecurringType').value,amount:Number($('#v20RecurringAmount').value),category:$('#v20RecurringCategory').value,wallet_id:$('#v20RecurringWallet').value,frequency:$('#v20RecurringFrequency').value,next_run_on:$('#v20RecurringDate').value,anchor_day:Number($('#v20RecurringDate').value.slice(8,10)),is_active:true};if(!payload.title||payload.amount<=0)return toast('Lengkapi transaksi rutin dengan benar.','error');const {error}=await state.supabase.from('finance_recurring_rules').insert(payload);if(error)return toast(error.message,'error');clearModal();await loadFinanceData();state.financePage='recurring';renderFinance();await v20LogActivity('finance.recurring_create','finance',null,'Jadwal transaksi dibuat');return;}
  if(form.id==='v20LiabilityPayForm'){event.preventDefault();event.stopImmediatePropagation();const id=$('#v20LiabilityPayId').value;const amount=Number($('#v20LiabilityPayAmount').value);const walletId=$('#v20LiabilityPayWallet').value;const date=new Date($('#v20LiabilityPayDate').value).toISOString();if(!Number.isFinite(amount)||amount<=0||!walletId)return toast('Lengkapi nominal dan dompet.','error');const {error}=await state.supabase.rpc('finance_pay_liability',{p_liability_id:id,p_wallet_id:walletId,p_amount:amount,p_transaction_at:date});if(error)return toast(error.message,'error');clearModal();await loadFinanceData();renderFinance();await v20LogActivity('finance.liability_payment','finance',id,'Pembayaran hutang/piutang dicatat',{amount});toast('Pembayaran dan saldo dompet berhasil diperbarui.');return;}
  if(form.id==='v20LiabilityForm'){event.preventDefault();event.stopImmediatePropagation();const total=Number($('#v20LiabilityAmount').value),paid=Number($('#v20LiabilityPaid').value||0);if(total<=0||paid<0||paid>total)return toast('Nominal hutang/piutang tidak valid.','error');const {error}=await state.supabase.from('finance_liabilities').insert({owner_id:state.user.id,kind:$('#v20LiabilityKind').value,title:$('#v20LiabilityTitle').value.trim(),person:$('#v20LiabilityPerson').value.trim()||null,total_amount:total,paid_amount:paid,due_date:$('#v20LiabilityDue').value||null,note:$('#v20LiabilityNote').value.trim()||null,status:paid>=total?'paid':'open'});if(error)return toast(error.message,'error');clearModal();await loadFinanceData();state.financePage='liabilities';renderFinance();await v20LogActivity('finance.liability_create','finance',null,'Hutang/piutang dicatat');return;}
},true);

document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();v20OpenGlobalSearch();}if(event.key==='Escape'&&$('#v20GlobalSearchInput'))clearModal();},true);

async function v20OpenSyncConflicts(){const rows=await v20IdbGetAll('conflicts');state.v20SyncConflicts=rows;setModal(`<div class="modal-head"><div><span class="eyebrow">SYNC CONFLICTS</span><h2>Konflik sinkronisasi</h2><p>Pilih versi lokal atau versi cloud untuk setiap catatan.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body">${rows.map(row=>`<article class="v20-conflict-row"><b>${escapeHTML(row.note.title||'Tanpa judul')}</b><small>Cloud diperbarui ${formatDate(row.remote.updated_at)} · Lokal ${formatDate(row.note.updated_at)}</small><div><button class="secondary-button liquid" data-action="v20-conflict-cloud" data-id="${escapeHTML(row.id)}">Pakai versi cloud</button><button class="primary-button liquid" data-action="v20-conflict-local" data-id="${escapeHTML(row.id)}">Pakai versi lokal</button></div></article>`).join('')||'<p class="muted">Tidak ada konflik.</p>'}</div>`, 'v20-conflict-modal');}
async function v20ResolveConflict(id,choice){const rows=await v20IdbGetAll('conflicts');const row=rows.find(x=>x.id===id);if(!row)return;if(choice==='local'){const payload={...row.note};delete payload._offline_pending;const {error}=await state.supabase.from('notes').upsert(payload,{onConflict:'id'});if(error)return toast(error.message,'error');await v20IdbPut('notes',{...payload,_offline_pending:false});}else{await v20IdbPut('notes',row.remote);}await v20IdbDelete('conflicts',id);await v20IdbDelete('queue',id);state.v20SyncConflicts=await v20IdbGetAll('conflicts');await v20LoadNotesBase();await v20OpenSyncConflicts();}

/* Patch the editor footer and settings actions after the legacy renderers run. */
const v20BootReady = Promise.resolve();


Object.assign(CLOUDIN_ICONS, {
  history:'<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  fileArchive:'<path d="M4 4h16v5H4zM5 9v11h14V9M10 13h4m-3-9v2m2-2v2m-2 1v2m2-2v2"/>',
  shieldCheck:'<path d="M12 3 4.5 6v5.2c0 4.4 3 7.9 7.5 9.8 4.5-1.9 7.5-5.4 7.5-9.8V6Z"/><path d="m8.5 12 2.3 2.3 4.8-5"/>',
  wifi:'<path d="M5 9a11 11 0 0 1 14 0M8 12a6.5 6.5 0 0 1 8 0m-5 3a2.4 2.4 0 0 1 2 0M12 19h.01"/>',
  monitorSmartphone:'<rect x="2.5" y="4" width="13" height="10" rx="1.5"/><path d="M7 18h4M9 14v4"/><rect x="17.5" y="7" width="4" height="11" rx="1"/>',
  handCoins:'<path d="M3 12h4l2 2h4.5a2 2 0 0 0 0-4H10"/><path d="m7 12 3-3h5l2 2h2a2 2 0 0 1 0 4h-5"/><path d="M3 12v6h13l5-4a2 2 0 0 0-2-3h-2"/>',
  sliders:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="7" cy="18" r="2" fill="currentColor"/>'
});


/* ============================== CLOUD-IN v2.2.0 ==============================
   Consistent dashboard, explicit backup/restore, merge+duplicate semantics,
   cross-module offline outbox, floating global search, help center and AI guide.
============================================================================= */
Object.assign(state, {
  v22SearchOpen:false, v22SearchSelectMode:false, v22SearchConfirm:null,
  v22SearchItems:[], v22SearchSelected:new Set(), v22SearchSeq:0,
  v22OfflineSyncBusy:false, v22OfflineDiagnostics:null
});

/* The Backup Center is explicit. A login/startup never launches backup work. */
const v22EnterWorkspaceBase = v20EnterWorkspaceBase;
enterWorkspace = async function(user){
  await v22EnterWorkspaceBase(user);
  await v20CacheNotes(state.notes||[]);
  await v20RegisterDevice();
  if(navigator.onLine) await v20SyncOfflineNotes();
  // Deliberately no v20MaybeAutoBackup(): backup is only started by the Backup Center.
};

/* Dashboard: render one source of truth. Do not prepend v2 widgets to the legacy dashboard. */
renderDashboardV190 = function(){
  const root=$('#dashboardContent'); if(!root)return;
  const prefs=state.v20DashboardPrefs||{finance:true,storage:true,recent:true,ai:true};
  const totals=financeTotals();
  const notes=(state.notes||[]).filter(n=>!n.deleted_at&&!n.is_archived);
  const media=(state.allMedia||[]).filter(m=>!m.deleted_at&&!m.is_archived&&!m.is_encrypted);
  const recent=notes.slice(0,4);
  const widgets=`<div class="v22-dashboard-grid">
    ${prefs.finance?`<button class="v22-dashboard-widget glass-panel" data-view="finance"><span>${iconMarkup('wallet')}</span><b>Keuangan</b><strong>${rupiah(totals.balance)}</strong><small>Saldo seluruh dompet</small></button>`:''}
    ${prefs.storage?`<button class="v22-dashboard-widget glass-panel" data-view="storage"><span>${iconMarkup('cloud')}</span><b>Penyimpanan</b><strong>${humanSize(state.storageStats?.used||0)}</strong><small>Ruang terpakai</small></button>`:''}
    ${prefs.recent?`<button class="v22-dashboard-widget glass-panel" data-view="notes"><span>${iconMarkup('note')}</span><b>Catatan aktif</b><strong>${notes.length}</strong><small>${media.length} media aktif</small></button>`:''}
    ${prefs.ai?`<button class="v22-dashboard-widget glass-panel" data-view="assistant"><span>${iconMarkup('sparkles')}</span><b>Cloud-in AI</b><strong>Asisten pribadi</strong><small>Analisis dan bantuan lintas modul</small></button>`:''}
  </div>
  <div class="v22-dashboard-section"><div><span class="eyebrow">QUICK ACCESS</span><h2>Ruang kerja</h2></div><div class="v22-dashboard-shortcuts">
    <button class="secondary-button liquid" data-view="notes">${iconMarkup('note')} Catatan</button><button class="secondary-button liquid" data-view="gallery">${iconMarkup('gallery')} Foto & video</button><button class="secondary-button liquid" data-action="v22-help-open">${iconMarkup('bookOpen')} Petunjuk</button><button class="secondary-button liquid" data-action="v20-backup-open">${iconMarkup('shieldCheck')} Backup</button>
  </div></div>
  <div class="v22-dashboard-section"><div><span class="eyebrow">RECENT NOTES</span><h2>Catatan terbaru</h2></div>
    ${recent.length?`<div class="v22-recent-list">${recent.map(note=>`<button class="v22-recent-note glass-panel" data-action="v22-open-note" data-id="${escapeHTML(note.id)}"><span>${iconMarkup('note')}</span><b>${escapeHTML(note.title||'Tanpa judul')}</b><small>${escapeHTML(dateShort(note.updated_at||note.created_at))}</small></button>`).join('')}</div>`:'<p class="muted">Belum ada catatan. Buat catatan pertamamu untuk mulai.</p>'}
  </div>
  <div class="v22-dashboard-tools"><button class="secondary-button liquid" data-action="v20-global-search">${iconMarkup('search')} Pencarian global</button><button class="secondary-button liquid" data-action="v22-dashboard-widgets">${iconMarkup('sliders')} Atur widget</button><span class="v22-sync-indicator ${navigator.onLine?'is-online':'is-offline'}"><i></i>${navigator.onLine?'Online':'Offline · antrean lokal'}</span></div>`;
  root.innerHTML=widgets; hydrateIcons(root);
};

const v22BootHydrateMediaBase=enterWorkspace;
enterWorkspace=async function(user){await v22BootHydrateMediaBase(user);await v22HydratePendingMedia();};

/* More menu and the sidebar both expose Backup & Restore. */
const v22MenuEntriesBase=menuEntriesFor;
menuEntriesFor=function(key,target){
  if(key==='more')return [
    {label:'Backup & Restore',action:'v20-backup-open',icon:'shieldCheck'},
    {label:'Petunjuk Cloud-in',action:'v22-help-open',icon:'bookOpen'},
    {label:'Arsip',view:'archive',icon:'archive'},{label:'Sampah',view:'trash',icon:'trash'},
    {label:'Penyimpanan',view:'storage',icon:'cloud'},
    {label:'Enkripsi / Ruang pribadi',action:'private-vault',icon:'lock'},
    {label:'Pengaturan keuangan',action:'finance-open-settings',icon:'settings'},
    {label:'Bahasa / Language',action:'open-language-settings',icon:'globe'},
    {label:'Pengaturan aplikasi',view:'settings',icon:'settings'},
    {label:'Logout',action:'settings-logout',icon:'logout',danger:true}
  ];
  return v22MenuEntriesBase(key,target);
};

/* Backup v3: all RLS-owned records + every referenced Storage object + source app/schema version. */
async function v22DigestBlob(blob){
  const buffer=await blob.arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',buffer);
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function v224StoreRestoreObject({bucket,path,blob,sha256,contentType,media=false}){
  const candidates=media?[...new Set([bucket,'cloud-media','cloud-photos'])]:[bucket];
  const failures=[];
  for(const candidate of candidates){
    const storage=state.supabase.storage.from(candidate);
    let uploadedHere=false;
    try{
      const probe=await storage.download(path);
      if(!probe.error&&probe.data){
        const existingHash=await v22DigestBlob(probe.data);
        if(existingHash!==sha256){failures.push(`${candidate}: path sudah berisi file berbeda`);continue;}
      }else{
        const {error:uploadError}=await storage.upload(path,blob,{upsert:false,contentType:contentType||blob.type||'application/octet-stream'});
        if(uploadError){
          // A concurrent/retried restore may have created this object after the probe.
          const retry=await storage.download(path);
          if(retry.error||!retry.data||await v22DigestBlob(retry.data)!==sha256){failures.push(`${candidate}: ${uploadError.message||'unggah gagal'}`);continue;}
        }else uploadedHere=true;
      }
      const verify=await storage.download(path);
      if(verify.error||!verify.data){
        if(uploadedHere)await storage.remove([path]).catch(()=>{});
        failures.push(`${candidate}: objek tidak dapat dibaca ulang setelah unggah`);continue;
      }
      if(await v22DigestBlob(verify.data)!==sha256){
        if(uploadedHere)await storage.remove([path]).catch(()=>{});
        failures.push(`${candidate}: hash objek tidak cocok`);continue;
      }
      const signed=await storage.createSignedUrl(path,1800);
      if(signed.error||!signed.data?.signedUrl){
        if(uploadedHere)await storage.remove([path]).catch(()=>{});
        failures.push(`${candidate}: objek tersimpan tetapi tautan baca privat gagal dibuat`);continue;
      }
      return {bucket:candidate,uploaded:uploadedHere};
    }catch(error){
      if(uploadedHere)await storage.remove([path]).catch(()=>{});
      failures.push(`${candidate}: ${error.message||'kesalahan Storage'}`);
    }
  }
  throw new Error(`Objek ${path} gagal dipulihkan dan diverifikasi. ${failures.join(' · ')}`);
}
async function v22StableUuid(value){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)))).slice(0,16);
  bytes[6]=(bytes[6]&0x0f)|0x50;bytes[8]=(bytes[8]&0x3f)|0x80;
  const hex=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
async function v22CollectBackupData(){
  const tables={};
  const tableNames=[...new Set([...V20_TABLES,'cloudin_activity_logs'])];
  for(const table of tableNames){
    try{tables[table]=await fetchAllCloudRows(()=>state.supabase.from(table).select('*'),500,table==='private_vault_settings'?'owner_id':'id');}
    catch(error){if(/does not exist|schema cache/i.test(error.message)){tables[table]=[];continue;}throw new Error(`Tidak dapat membaca ${table}: ${error.message}`);}
  }
  const [offlineOps,offlineNotes,offlineNoteQueue,offlineConflicts]=await Promise.all([
    v20IdbGetAll('ops').catch(()=>[]),v20IdbGetAll('notes').catch(()=>[]),v20IdbGetAll('queue').catch(()=>[]),v20IdbGetAll('conflicts').catch(()=>[])
  ]);
  const localOffline={
    ops:offlineOps.filter(x=>x.owner_id===state.user.id).map(({blob,...meta})=>({...meta,blobPresent:!!blob,blobSize:Number(blob?.size||0),blobType:blob?.type||'application/octet-stream'})),
    notes:offlineNotes.filter(x=>x.owner_id===state.user.id),
    noteQueue:offlineNoteQueue.filter(x=>x.note?.owner_id===state.user.id),
    conflicts:offlineConflicts.filter(x=>x.note?.owner_id===state.user.id)
  };
  return {format:'cloudin-backup',version:3,formatVersion:3,schemaVersion:22,backupId:crypto.randomUUID(),createdAt:v20NowIso(),ownerId:state.user.id,appVersion:'3.0.2',tables,localOffline};
}
async function v22BuildBackupZip(onProgress=()=>{}){
  if(!navigator.onLine)throw new Error('Backup lengkap memerlukan koneksi internet. Hubungkan perangkat terlebih dahulu.');
  const JSZip=await v20ZipLibrary();const zip=new JSZip();
  const data=await v22CollectBackupData();
  const objects=new Map();
  for(const row of data.tables.photos||[])if(row.object_path){const bucket=v223PhotoBucket(row);row.bucket_id=bucket;objects.set(`${bucket}|${row.object_path}`,{bucket,path:row.object_path,kind:row.is_encrypted?'private_vault_ciphertext':'media',row});}
  for(const row of data.tables.note_attachments||[])if(row.object_path)objects.set(`note-attachments|${row.object_path}`,{bucket:'note-attachments',path:row.object_path,kind:'note_attachment',row});
  for(const row of data.tables.finance_categories||[])if(String(row.icon||'').startsWith('custom:')){const path=row.icon.slice(7);objects.set(`finance-category-icons|${path}`,{bucket:'finance-category-icons',path,kind:'finance_category_icon',row});}
  const manifest=[];let done=0;const items=[...objects.values()];
  for(const op of data.localOffline?.ops||[]){
    const full=(await v20IdbGetAll('ops').catch(()=>[])).find(x=>x.id===op.id&&x.owner_id===state.user.id);
    if(full?.blob instanceof Blob){op.archivePath=`offline/outbox/${safeFileName(op.id)}.blob`;zip.file(op.archivePath,full.blob,{compression:'STORE'});manifest.push({bucket:'local-offline',path:op.id,archivePath:op.archivePath,kind:'offline_outbox',size:full.blob.size,mimeType:full.blob.type||op.blobType,sha256:await v22DigestBlob(full.blob),missing:false});}
  }
  for(const item of items){
    let lastError=null,blob=null,actualBucket=item.bucket;
    const candidates=item.kind==='media'||item.kind==='private_vault_ciphertext'?v223PhotoBucketCandidates({...item.row,object_path:item.path,bucket_id:item.bucket}):[item.bucket];
    for(const candidateBucket of candidates){
      const result=await state.supabase.storage.from(candidateBucket).download(item.path);
      if(!result.error&&result.data){blob=result.data;actualBucket=candidateBucket;break;}
      lastError=result.error||new Error('Objek Storage tidak ditemukan.');
    }
    if(blob){
      try{
        const hash=await v22DigestBlob(blob);const archivePath=`objects/${actualBucket}/${item.path}`;
        zip.file(archivePath,blob,{compression:'STORE'});
        manifest.push({bucket:actualBucket,path:item.path,archivePath,kind:item.kind,size:blob.size,mimeType:blob.type||item.row.mime_type||'application/octet-stream',sha256:hash,missing:false});
        if(item.kind==='media'||item.kind==='private_vault_ciphertext'){item.row.bucket_id=actualBucket;item.row.duplicate_sha256=hash;}
      }catch(error){manifest.push({bucket:actualBucket,path:item.path,kind:item.kind,missing:true,error:String(error.message||error)});}
    }else manifest.push({bucket:item.bucket,path:item.path,kind:item.kind,missing:true,error:String(lastError?.message||'Objek tidak ditemukan pada bucket media yang didukung.')});
    done++;onProgress(items.length?done/items.length:1,done,items.length);
  }
  const preferences={theme:localStorage.getItem('cloudin-theme'),language:localStorage.getItem('cloudin-language'),deviceMode:localStorage.getItem('cloudin-device'),dashboardWidgets:localStorage.getItem('cloudin-dashboard-widgets'),lastBackupVersion:'3.0.2'};
  data.manifestVersion=1;data.objectManifestPath='objects-manifest.json';data.preferencesPath='preferences.json';
  zip.file('preferences.json',JSON.stringify(preferences,null,2));
  zip.file('objects-manifest.json',JSON.stringify(manifest,null,2));
  zip.file('README.txt',`CLOUD-IN BACKUP\nApp version: ${data.appVersion}\nSchema version: ${data.schemaVersion}\nCreated: ${data.createdAt}\nOwner: ${data.ownerId}\nRestore: non-destructive merge. Private Vault data remains AES-GCM ciphertext; PIN/password is not exported in plaintext. Object hashes are included for duplicate detection. Missing Storage objects are explicitly listed in objects-manifest.json.`);
  // Root manifest is mandatory for the restore flow and is written after all hashes and blob paths are final.
  zip.file('backup.json',JSON.stringify(data));
  const blob=await zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:4}},meta=>onProgress(meta.percent/100,done,items.length));
  if(blob.size>1024*1024*1024)throw new Error('Backup ZIP melebihi batas 1 GB. Kurangi jumlah file atau buat backup terpisah.');
  return {blob,data,manifest};
}
async function v22ExportBackup(){
  if(state.v20BackupBusy)return;state.v20BackupBusy=true;
  try{setProgressDialog('Menyiapkan backup v3.0.2','Mengumpulkan data dan file cloud...','Media dan Private Vault disalin apa adanya; isi Vault tidak didekripsi.');const result=await v22BuildBackupZip((p,d,t)=>updateProgressDialog(Math.round(p*100),'Membuat backup lengkap',`${d}/${t} objek diproses.`,false));triggerDownload(result.blob,v223BackupFileName(result.data.appVersion,result.data.createdAt,'object'));localStorage.setItem('cloudin-last-backup-version',result.data.appVersion);updateProgressDialog(100,'Backup berhasil dibuat',`${Object.values(result.data.tables).reduce((n,a)=>n+(a?.length||0),0)} record · ${result.manifest.filter(x=>!x.missing).length} objek tersalin · ${result.manifest.filter(x=>x.missing).length} objek tidak tersedia.`,true);await v20LogActivity('backup.export','backup',result.data.backupId,'Backup ZIP v3.0.2 diekspor',{bytes:result.blob.size,appVersion:result.data.appVersion});}
  catch(error){updateProgressDialog(100,'Backup gagal',error.message||'Terjadi kesalahan.',false,true);}
  finally{state.v20BackupBusy=false;}
}
function v22Base64(value){return btoa(unescape(encodeURIComponent(String(value))));}
async function v22TusUpload(bucket,path,blob,onProgress=()=>{}){
  const {data:{session},error:sessionError}=await state.supabase.auth.getSession();if(sessionError||!session?.access_token)throw new Error('Sesi login tidak tersedia untuk unggah resumable.');
  const base=String(state.supabase.supabaseUrl||'').replace(/\/$/,'');if(!base)throw new Error('URL Supabase tidak ditemukan.');
  const endpoint=`${base}/storage/v1/upload/resumable`;
  const headers={Authorization:`Bearer ${session.access_token}`,apikey:state.supabase.supabaseKey,'Tus-Resumable':'1.0.0','Upload-Length':String(blob.size),'Upload-Metadata':`bucketName ${v22Base64(bucket)},objectName ${v22Base64(path)},contentType ${v22Base64(blob.type||'application/zip')},cacheControl ${v22Base64('3600')}`,'x-upsert':'false'};
  const create=await fetch(endpoint,{method:'POST',headers});if(!create.ok)throw new Error(`Memulai unggah resumable gagal (${create.status}): ${(await create.text()).slice(0,250)}`);
  const location=create.headers.get('Location');if(!location)throw new Error('Server Storage tidak mengembalikan lokasi unggah resumable.');
  const uploadUrl=new URL(location,base).toString();const chunkSize=6*1024*1024;let offset=0;
  while(offset<blob.size){
    let completedChunk=false,lastError=null;
    for(let attempt=0;attempt<4&&!completedChunk;attempt++){
      try{
        const head=await fetch(uploadUrl,{method:'HEAD',headers:{Authorization:`Bearer ${session.access_token}`,apikey:state.supabase.supabaseKey,'Tus-Resumable':'1.0.0'}});
        if(head.ok){const serverOffset=Number(head.headers.get('Upload-Offset'));if(Number.isFinite(serverOffset)&&serverOffset>=offset&&serverOffset<=blob.size)offset=serverOffset;}
        const chunk=blob.slice(offset,Math.min(offset+chunkSize,blob.size));
        if(!chunk.size){completedChunk=true;break;}
        const response=await fetch(uploadUrl,{method:'PATCH',headers:{Authorization:`Bearer ${session.access_token}`,apikey:state.supabase.supabaseKey,'Tus-Resumable':'1.0.0','Upload-Offset':String(offset),'Content-Type':'application/offset+octet-stream'},body:chunk});
        if(!response.ok)throw new Error(`Potongan unggah gagal (${response.status}): ${(await response.text()).slice(0,250)}`);
        const next=Number(response.headers.get('Upload-Offset'));offset=Number.isFinite(next)&&next>offset?next:offset+chunk.size;onProgress(offset/blob.size);completedChunk=true;
      }catch(error){lastError=error;if(attempt<3)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));}
    }
    if(!completedChunk)throw new Error(`Unggah resumable terhenti pada ${Math.round(offset/blob.size*100)}%: ${lastError?.message||'koneksi terputus'}`);
  }
  return true;
}
async function v22UploadCloudBackup(){
  if(state.v20BackupBusy)return false;if(!navigator.onLine)return toast('Backup cloud memerlukan koneksi internet.','warning'),false;
  state.v20BackupBusy=true;let uploadedPath=null;
  try{
    setProgressDialog('Menyimpan backup cloud','Mengumpulkan seluruh data...','Unggah memakai potongan resumable agar ZIP besar lebih andal.');
    const result=await v22BuildBackupZip((p,d,t)=>updateProgressDialog(Math.round(p*55),'Membuat backup',`${d}/${t} objek Storage diproses.`,false));
    const path=`${state.user.id}/backups/${Date.now()}_${result.data.backupId}_cloud-in-v${result.data.appVersion}.zip`;
    await v22TusUpload('cloud-backups',path,result.blob,p=>updateProgressDialog(55+Math.round(p*38),'Mengunggah backup cloud',`${Math.round(p*100)}% · ${humanSize(result.blob.size)}`,false));uploadedPath=path;
    const metadata={id:result.data.backupId,owner_id:state.user.id,object_path:path,size_bytes:result.blob.size,record_count:Object.values(result.data.tables).reduce((n,a)=>n+(a?.length||0),0),created_at:result.data.createdAt,app_version:result.data.appVersion,format_version:3,schema_version:22,object_count:result.manifest.filter(x=>!x.missing).length,missing_object_count:result.manifest.filter(x=>x.missing).length,status:result.manifest.some(x=>x.missing)?'partial':'ready',metadata:{createdAt:result.data.createdAt,format:'cloudin-backup'}};
    const {error:logError}=await state.supabase.from('cloudin_backups').insert(metadata);if(logError)throw new Error(`File sudah terunggah tetapi catatan backup gagal disimpan: ${logError.message}`);
    localStorage.setItem('cloudin-last-backup-version',result.data.appVersion);updateProgressDialog(100,'Backup cloud berhasil',`${result.data.appVersion} · ${humanSize(result.blob.size)} · ${metadata.object_count} objek.`,true);await v20LogActivity('backup.cloud','backup',path,'Backup cloud v3.0.2 dibuat',{bytes:result.blob.size,appVersion:result.data.appVersion});return true;
  }catch(error){if(uploadedPath){try{await state.supabase.storage.from('cloud-backups').remove([uploadedPath]);}catch{}}updateProgressDialog(100,'Backup cloud gagal',error.message||'Periksa koneksi dan migrasi v2.2.',false,true);return false;}
  finally{state.v20BackupBusy=false;}
}
async function v22RestoreBackupFile(file, options = {}){
  if(!file||file.size>1024*1024*1024)return toast('Pilih ZIP valid dengan ukuran maksimal 1 GB.','error');
  if(!navigator.onLine)return toast('Pemulihan backup memerlukan koneksi internet.','warning');
  if(!options.confirmed){const ok=await confirmDialog('Pulihkan backup Cloud-in?','Data akan digabung secara aman. Data aktif tidak dihapus. File yang sama akan dipulihkan sebagai entri terpisah agar dapat ditinjau di Penyimpanan.','Pulihkan backup');if(!ok)return;}
  setProgressDialog('Memulihkan backup','Membaca manifest dan versi...','Belum ada data cloud yang diubah.');
  try{
    const JSZip=await v20ZipLibrary();const zip=await JSZip.loadAsync(file);const entry=zip.file('backup.json');if(!entry)throw new Error('backup.json tidak ditemukan.');const backup=JSON.parse(await entry.async('string'));
    if(backup.format!=='cloudin-backup'||!backup.tables||![2,3].includes(Number(backup.version)))throw new Error('Format backup tidak didukung.');
    if(backup.ownerId!==state.user.id)throw new Error('Backup hanya dapat dipulihkan oleh akun pemilik yang sama.');
    setProgressStage(1,'Format ZIP, versi, dan pemilik backup valid. Memeriksa manifest objek... ',7);
    const restoreBackupId=backup.backupId||await v22StableUuid(`${backup.ownerId}|${backup.createdAt||''}|${backup.schemaVersion||backup.version}`);const tables=backup.tables;const manifest=zip.file('objects-manifest.json')?JSON.parse(await zip.file('objects-manifest.json').async('string')):[];
    if(!Array.isArray(manifest))throw new Error('Manifest objek backup tidak valid.');
    const manifestMap=new Map(manifest.filter(x=>x.archivePath&&!x.missing).map(x=>[`${x.bucket}|${x.path}`,x]));
    const manifestPathMap=new Map();for(const item of manifest.filter(x=>x.archivePath&&!x.missing)){const list=manifestPathMap.get(item.path)||[];list.push(item);manifestPathMap.set(item.path,list);}
    let missing=manifest.filter(x=>x.missing).length;
    // Album upserts must respect UNIQUE(owner_id,name,media_type), not only the primary key.
    // This handles system Foto/Video albums recreated after a user performs Delete All Data.
    const existingAlbums=await fetchAllCloudRows(()=>state.supabase.from('albums').select('id,name,media_type,is_encrypted,is_system').eq('owner_id',state.user.id),500).catch(()=>[]);
    const albumIdMap=new Map();const albumUnique=new Map(existingAlbums.map(a=>[`${String(a.name||'').trim().toLocaleLowerCase('id-ID')}|${a.media_type||'image'}`,a]));
    for(const sourceAlbum of tables.albums||[]){const byId=existingAlbums.find(a=>a.id===sourceAlbum.id);const byName=albumUnique.get(`${String(sourceAlbum.name||'').trim().toLocaleLowerCase('id-ID')}|${sourceAlbum.media_type||'image'}`);const match=byId||byName;if(match)albumIdMap.set(sourceAlbum.id,match.id);}
    const existingPhotos=await fetchAllCloudRows(()=>state.supabase.from('photos').select('id,duplicate_sha256,object_path,bucket_id,size_bytes,file_name,mime_type,is_encrypted,restore_backup_id,restore_source_id'),500);
    const existingAttachments=await fetchAllCloudRows(()=>state.supabase.from('note_attachments').select('id,restore_backup_id,restore_source_id'),500).catch(()=>[]);
    const restoredPhotoSources=new Set(existingPhotos.filter(x=>x.restore_backup_id===restoreBackupId&&x.restore_source_id).map(x=>x.restore_source_id));
    const restoredAttachmentSources=new Set(existingAttachments.filter(x=>x.restore_backup_id===restoreBackupId&&x.restore_source_id).map(x=>x.restore_source_id));
    const photoById=new Map(existingPhotos.map(x=>[x.id,x]));const hashMap=new Map();const candidateHashCache=new Map();for(const row of existingPhotos)if(row.duplicate_sha256){if(!hashMap.has(row.duplicate_sha256))hashMap.set(row.duplicate_sha256,row);}
    let objectsRestored=0,duplicates=0,skipped=0,objectDone=0;const mediaPrepared=[];const attachmentsPrepared=[];
    const objectRows=[];
    for(const row of tables.photos||[])if(row.object_path)objectRows.push({bucket:v223PhotoBucket(row),path:row.object_path,row,kind:'photo'});
    for(const row of tables.note_attachments||[])if(row.object_path)objectRows.push({bucket:'note-attachments',path:row.object_path,row,kind:'attachment'});
    for(const row of tables.finance_categories||[])if(String(row.icon||'').startsWith('custom:'))objectRows.push({bucket:'finance-category-icons',path:row.icon.slice(7),row,kind:'icon'});
    setProgressStage(2,`${objectRows.length} objek media/lampiran ditemukan. Memulihkan file fisik ke bucket tujuan...`,8);
    for(const item of objectRows){
      const normalizedPath=String(item.path||'').replace(/^\/+/, '');
      const found=manifestMap.get(`${item.bucket}|${normalizedPath}`)||(manifestPathMap.get(normalizedPath)?.length===1?manifestPathMap.get(normalizedPath)[0]:null);if(!found){skipped++;if(item.kind==='photo')missing++;continue;}
      const archived=zip.file(found.archivePath);if(!archived){skipped++;if(item.kind==='photo')missing++;continue;}
      const blob=await archived.async('blob');if(!blob||!blob.size){skipped++;if(item.kind==='photo')missing++;continue;}const hash=found.sha256||await v22DigestBlob(blob);const archiveHash=await v22DigestBlob(blob);if(found.sha256&&archiveHash!==found.sha256)throw new Error(`Integritas file backup tidak cocok: ${found.archivePath}. File tidak akan diunggah.`);const oldId=item.row.id;
      if(item.kind==='photo'&&restoredPhotoSources.has(oldId)){skipped++;objectDone++;continue;}
      if(item.kind==='attachment'&&restoredAttachmentSources.has(oldId)){skipped++;objectDone++;continue;}
      const sourcePath=normalizedPath;const ownerPrefix=`${backup.ownerId}/`;let targetPath=sourcePath.startsWith(ownerPrefix)?`${state.user.id}/${sourcePath.slice(ownerPrefix.length)}`:`${state.user.id}/restored/${restoreBackupId}/${sourcePath.replace(/^\/+/, '')}`;
      const manifestBucket=String(found.bucket||item.bucket);
      let targetBucket=item.kind==='photo'?(
        ['cloud-media','cloud-photos'].includes(manifestBucket)?manifestBucket:v223PhotoBucket({...item.row,object_path:targetPath,bucket_id:item.bucket})
      ):item.bucket;
      const byId=item.kind==='photo'?photoById.get(oldId):null;
      let duplicateOf=item.kind==='photo'?(hashMap.get(hash)||byId||null):null;
      if(item.kind==='photo'&&!duplicateOf){
        const candidates=existingPhotos.filter(row=>Number(row.size_bytes)===Number(blob.size)&&(!row.mime_type||!found.mimeType||row.mime_type===found.mimeType)&&(!row.bucket_id||row.bucket_id===item.bucket)).slice(0,20);
        for(const candidate of candidates){
          let existingHash=candidate.duplicate_sha256||candidateHashCache.get(candidate.id);
          if(!existingHash){
            for(const candidateBucket of v223PhotoBucketCandidates(candidate)){
              const candidateObject=await state.supabase.storage.from(candidateBucket).download(candidate.object_path);
              if(candidateObject.error||!candidateObject.data)continue;
              existingHash=await v22DigestBlob(candidateObject.data);candidateHashCache.set(candidate.id,existingHash);candidate.bucket_id=candidateBucket;break;
            }
          }
          if(existingHash===hash){duplicateOf=candidate;hashMap.set(hash,candidate);break;}
        }
      }
      let duplicateStatus='normal';
      if(item.kind==='photo'&&duplicateOf){duplicateStatus='restored_duplicate';targetPath=`${state.user.id}/restored-duplicates/${restoreBackupId}/${safeFileName(oldId)}_${safeFileName(item.row.file_name||'media')}`;duplicates++;}
      if(item.kind==='attachment'){
        const existingAttachment=existingAttachments.find(x=>x.id===oldId);
        if(existingAttachment){targetPath=`${state.user.id}/restored-attachments/${restoreBackupId}/${safeFileName(oldId)}_${safeFileName(item.row.file_name||'attachment')}`;}
      }
      // Store and verify the physical object, then confirm it can produce a signed read URL.
      // If an older manifest has the wrong bucket label, retry the sibling media bucket.
      const stored=await v224StoreRestoreObject({bucket:targetBucket,path:targetPath,blob,sha256:hash,contentType:found.mimeType||blob.type||item.row.mime_type||'application/octet-stream',media:item.kind==='photo'});
      targetBucket=stored.bucket;if(stored.uploaded)objectsRestored++;
      if(item.kind==='photo'){
        const restoredId=duplicateStatus==='restored_duplicate'?await v22StableUuid(`${restoreBackupId}:photo:${oldId}`):oldId;
        const restored={...item.row,id:restoredId,owner_id:state.user.id,object_path:targetPath,bucket_id:targetBucket,album_id:item.row.album_id?(albumIdMap.get(item.row.album_id)||item.row.album_id):null,duplicate_sha256:hash,duplicate_status:duplicateStatus,duplicate_of:duplicateOf?.id||null,restore_backup_id:restoreBackupId,restore_source_id:oldId};
        mediaPrepared.push(restored);restoredPhotoSources.add(oldId);if(!hashMap.has(hash))hashMap.set(hash,{id:restored.id,duplicate_sha256:hash});
      }else if(item.kind==='attachment'){
        const originalExists=existingAttachments.some(x=>x.id===oldId);const restoredId=originalExists?await v22StableUuid(`${restoreBackupId}:attachment:${oldId}`):oldId;
        attachmentsPrepared.push({...item.row,id:restoredId,owner_id:state.user.id,object_path:targetPath,restore_backup_id:restoreBackupId,restore_source_id:oldId});restoredAttachmentSources.add(oldId);
      }else item.row.icon=`custom:${targetPath}`;
      objectDone++;updateProgressDialog(5+Math.round(objectDone/Math.max(1,objectRows.length)*35),'Memulihkan objek',`${objectDone}/${objectRows.length} · ${duplicates} duplikat terdeteksi.`,false);
    }
    setProgressStage(3,'Objek fisik selesai diverifikasi. Menyimpan album, catatan, transaksi, dan relasi... ',40);
    const ordered=['albums','notes','private_vault_settings','finance_wallets','finance_categories','finance_budgets','finance_goals','finance_transactions','finance_recurring_rules','finance_liabilities','note_versions','finance_recurring_runs','cloudin_devices','cloudin_activity_logs'];
    let done=0;for(const table of ordered){let rows=tables[table]||[];if(table==='albums'&&rows.length){rows=rows.filter(row=>!albumIdMap.has(row.id));for(const row of rows)albumIdMap.set(row.id,row.id);}if(table==='finance_transactions'&&rows.length){const requestIds=rows.map(x=>x.client_request_id).filter(Boolean);if(requestIds.length){const existing=await fetchAllCloudRows(()=>state.supabase.from('finance_transactions').select('id,client_request_id').in('client_request_id',requestIds),500);const seen=new Set(existing.map(x=>x.client_request_id));rows=rows.filter(x=>!x.client_request_id||!seen.has(x.client_request_id));}}if(rows.length){const payload=rows.map(row=>({...row,owner_id:state.user.id}));let conflict='id';if(table==='private_vault_settings')conflict='owner_id';if(table==='cloudin_devices')conflict='owner_id,device_id';if(table==='finance_recurring_runs')conflict='rule_id,occurrence_date';const {error}=await state.supabase.from(table).upsert(payload,{onConflict:conflict,ignoreDuplicates:true});if(error&&!/does not exist|schema cache/i.test(error.message))throw new Error(`${table}: ${error.message}`);}done++;updateProgressDialog(40+Math.round(done/ordered.length*42),'Memulihkan metadata',`${table} selesai`,false);}
    for(let i=0;i<mediaPrepared.length;i+=100){const batch=mediaPrepared.slice(i,i+100);const {error}=await state.supabase.from('photos').upsert(batch,{onConflict:'id'});if(error)throw new Error(`Metadata foto/video gagal: ${error.message}`);const ids=batch.map(row=>row.id);const {data:storedRows,error:readError}=await state.supabase.from('photos').select('id,object_path,bucket_id').in('id',ids);if(readError)throw new Error(`Verifikasi metadata foto gagal: ${readError.message}`);const byId=new Map((storedRows||[]).map(row=>[row.id,row]));for(const expected of batch){const actual=byId.get(expected.id);if(!actual||actual.object_path!==expected.object_path||actual.bucket_id!==expected.bucket_id)throw new Error(`Metadata foto ${expected.file_name||expected.id} belum tersimpan sesuai objek Storage yang diverifikasi.`);}}
    for(let i=0;i<attachmentsPrepared.length;i+=100){const {error}=await state.supabase.from('note_attachments').upsert(attachmentsPrepared.slice(i,i+100),{onConflict:'id',ignoreDuplicates:true});if(error)throw new Error(`Metadata lampiran gagal: ${error.message}`);}
    setProgressStage(4,'Metadata cloud tersimpan. Memulihkan antrean offline dan preferensi perangkat...',83);
    const localOffline=backup.localOffline||{};
    if(localOffline.notes?.length){const current=await v20IdbGetAll('notes');const byNote=new Map(current.filter(x=>x.owner_id===state.user.id).map(x=>[x.id,x]));for(const note of localOffline.notes){const existing=byNote.get(note.id);if(!existing||new Date(note.updated_at||0)>new Date(existing.updated_at||0))await v20IdbPut('notes',{...note,owner_id:state.user.id});}}
    if(localOffline.noteQueue?.length){const currentQueue=await v20IdbGetAll('queue');const ids=new Set(currentQueue.map(x=>x.id));for(const entry of localOffline.noteQueue)if(!ids.has(entry.id))await v20IdbPut('queue',entry);}
    if(localOffline.conflicts?.length){const currentConflicts=await v20IdbGetAll('conflicts');const ids=new Set(currentConflicts.map(x=>x.id));for(const entry of localOffline.conflicts)if(!ids.has(entry.id))await v20IdbPut('conflicts',entry);}
    if(localOffline.ops?.length){const currentOps=await v20IdbGetAll('ops');const ids=new Set(currentOps.map(x=>x.id));for(const meta of localOffline.ops){if(ids.has(meta.id)||!meta.archivePath)continue;const entry=zip.file(meta.archivePath);if(!entry)continue;const blob=await entry.async('blob');const {archivePath,blobPresent,blobSize,blobType,...op}=meta;await v20IdbPut('ops',{...op,owner_id:state.user.id,blob,status:'pending',restoredFromBackupId:restoreBackupId,attempts:0});ids.add(meta.id);}}
    const prefsFile=zip.file('preferences.json');if(prefsFile){const prefs=JSON.parse(await prefsFile.async('string'));if(prefs.theme){localStorage.setItem('cloudin-theme',prefs.theme);setTheme(prefs.theme);}if(prefs.language){setCloudinLanguageV190(prefs.language);renderSettings();}if(prefs.deviceMode){localStorage.setItem('cloudin-device',prefs.deviceMode);state.deviceMode=prefs.deviceMode;applyDeviceMode(prefs.deviceMode);}if(prefs.dashboardWidgets)localStorage.setItem('cloudin-dashboard-widgets',prefs.dashboardWidgets);}
    localStorage.setItem('cloudin-last-restored-app-version',String(backup.appVersion||'2.0.0'));localStorage.setItem('cloudin-last-restored-at',v20NowIso());
    setProgressStage(5,'Preferensi selesai. Memuat ulang galeri, catatan, keuangan, dan statistik...',96);
    await Promise.all([loadNotes(),loadAlbums(),loadAllMedia(),loadPhotoDays(),loadFinanceData()]);await refreshStorageStats();updateProgressDialog(100,'Pemulihan selesai',`${objectsRestored} objek disalin · ${duplicates} duplikat ditandai · ${missing} objek tidak tersedia · ${skipped} item sudah ada/dilewati. Sumber backup ${backup.appVersion||'2.0.0'}.`,true);await v20LogActivity('backup.restore','backup',restoreBackupId,'Backup dipulihkan dengan merge',{sourceAppVersion:backup.appVersion||'2.0.0',objectsRestored,duplicates,missing});
  }catch(error){updateProgressDialog(100,'Pemulihan gagal',error.message||'Backup tidak dapat dipulihkan.',false,true);}
}
v20BuildBackupZip=v22BuildBackupZip;
v20ExportBackup=v22ExportBackup;
v20UploadCloudBackup=v22UploadCloudBackup;
v20RestoreBackupFile=v22RestoreBackupFile;
v20MaybeAutoBackup=async function(){return false;};

/* Cloud backup records display source version and support restore as well as download. */
Object.assign(state,{v221BackupSelectMode:false,v221BackupSelected:new Set(),v221CloudBackupRows:[]});
/* v2.2.5: downloads use a stable, human-readable name rather than the Storage object key. */
v20DownloadCloudBackup = async function(path) {
  const {data,error}=await state.supabase.storage.from('cloud-backups').download(path);
  if(error)return toast(error.message,'error');
  const meta=(state.v221CloudBackupRows||[]).find(row=>row.object_path===path);
  const version=meta?.app_version||path.match(/cloud-in-v([0-9.]+)/i)?.[1]||'2.2.6';
  const createdAt=meta?.created_at||new Date().toISOString();
  triggerDownload(data,v223BackupFileName(version,createdAt,'object'));
};

function v221RenderCloudBackupRows(){
  const rows=state.v221CloudBackupRows||[];
  return rows.map(row=>`<div class="v20-backup-row v221-backup-row"><span class="v221-backup-file-icon">${iconMarkup('fileArchive')}</span>${state.v221BackupSelectMode?`<input type="checkbox" class="v221-backup-check" data-v221-backup-select="${escapeHTML(row.object_path)}" ${state.v221BackupSelected.has(row.object_path)?'checked':''} aria-label="Pilih backup">`:''}<div class="v221-backup-meta"><b>${escapeHTML(formatDate(row.created_at,{hour:'2-digit',minute:'2-digit'}))}</b><small>Versi ${escapeHTML(row.app_version||'2.0.0')} · ${humanSize(row.size_bytes)} · ${Number(row.record_count||0)} record · ${Number(row.object_count||0)} objek</small></div><div class="v222-backup-actions"><button class="icon-button liquid danger-icon" data-action="v221-backup-delete-one" data-path="${escapeHTML(row.object_path)}" aria-label="Hapus backup" title="Hapus backup">${iconMarkup('trash')}</button><button class="icon-button liquid" data-action="v20-backup-download" data-path="${escapeHTML(row.object_path)}" aria-label="Unduh backup" title="Unduh backup">${iconMarkup('download')}</button><button class="icon-button liquid v223-backup-restore-icon" data-action="v22-backup-restore-cloud" data-path="${escapeHTML(row.object_path)}" aria-label="Pulihkan backup" title="Pulihkan backup">${iconMarkup('refresh')}</button></div></div>`).join('')||'<p class="muted">Belum ada backup cloud.</p>';
}
function v221RenderBackupSelection(){const host=$('#v221BackupSelection');if(!host)return;const count=state.v221BackupSelected.size;host.classList.toggle('is-hidden',!state.v221BackupSelectMode);host.innerHTML=state.v221BackupSelectMode?`<span><b>${count} backup dipilih</b><small>Pilih backup cloud yang ingin dihapus.</small></span><button class="secondary-button liquid" data-action="v221-backup-cancel-select">Batal</button><button class="danger-button liquid" data-action="v221-backup-delete-selected" ${count?'':'disabled'}>${iconMarkup('trash')} Hapus pilihan</button>`:'';hydrateIcons(host);}
async function v221ReloadBackupCenter(){let history=[];if(navigator.onLine){const {data,error}=await state.supabase.from('cloudin_backups').select('*').eq('owner_id',state.user.id).order('created_at',{ascending:false}).limit(100);if(error)throw error;history=data||[];}state.v221CloudBackupRows=history;state.v221BackupSelected=new Set([...state.v221BackupSelected].filter(path=>history.some(row=>row.object_path===path)));}
v20OpenBackupCenter=async function(){
  state.v221BackupSelectMode=false;state.v221BackupSelected=new Set();
  try{await v221ReloadBackupCenter();}catch(error){toast(`Riwayat Backup gagal dimuat: ${error.message}`,'error');state.v221CloudBackupRows=[];}
  setModal(`<div class="modal-head"><div><span class="eyebrow">BACKUP & RESTORE CENTER</span><h2>Pusat Backup</h2><p>Backup hanya berjalan saat kamu memulai tindakan dari menu ini.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body v20-backup-center"><div class="v20-backup-info"><b>Backup lengkap · Cloud-in 3.0.2</b><p>Catatan, lampiran, album, foto/video, ciphertext Private Vault, pengaturan Vault terenkripsi, keuangan, aktivitas, antrean offline, dan preferensi.</p><small>Restore menggunakan merge non-destruktif. Backup cloud tidak ikut terhapus saat Hapus Semua Data.</small></div><button class="primary-button liquid" data-action="v20-backup-export">${iconMarkup('download')} Unduh Backup ZIP</button><button class="secondary-button liquid" data-action="v20-backup-cloud">${iconMarkup('cloud')} Simpan Backup ke Cloud</button><label class="secondary-button liquid v20-file-label">${iconMarkup('upload')} Pulihkan dari ZIP<input id="v20RestoreInput" type="file" accept=".zip,application/zip" hidden></label><div class="v20-cloud-backups"><div class="v221-backup-head"><h3>Backup cloud terbaru</h3><button class="secondary-button liquid" data-action="v221-backup-toggle-select">${iconMarkup('checkSquare')} ${state.v221BackupSelectMode?'Selesai':'Pilih'}</button></div><div class="v221-backup-list">${v221RenderCloudBackupRows()}</div><div id="v221BackupSelection" class="v221-backup-selection ${state.v221BackupSelectMode?'':'is-hidden'}"></div></div><p class="settings-help">Backup cloud disimpan privat. Hapus backup hanya menghapus arsip yang dipilih, bukan data aplikasi aktif.</p></div>`,'v20-backup-modal');
  $('#v20RestoreInput')?.addEventListener('change',event=>{const file=event.target.files?.[0];if(file)void v22RestoreBackupFile(file);});
};
function v221BackupSelectionRefresh(){const list=$('.v221-backup-list');if(list)list.innerHTML=v221RenderCloudBackupRows();const host=$('#v221BackupSelection');if(host){const count=state.v221BackupSelected.size;host.classList.toggle('is-hidden',!state.v221BackupSelectMode);host.innerHTML=state.v221BackupSelectMode?`<span><b>${count} backup dipilih</b><small>Pilih arsip yang ingin dihapus.</small></span><button class="secondary-button liquid" data-action="v221-backup-cancel-select">Batal</button><button class="danger-button liquid" data-action="v221-backup-delete-selected" ${count?'':'disabled'}>${iconMarkup('trash')} Hapus pilihan</button>`:'';hydrateIcons(host);}}
async function v221DeleteCloudBackup(path){
  const row=(state.v221CloudBackupRows||[]).find(x=>x.object_path===path);if(!row)return toast('Backup tidak ditemukan pada daftar akun ini.','error');
  const ok=await confirmDialog('Hapus backup cloud?','File backup ini dan catatan riwayatnya akan dihapus. Data aplikasi aktif tidak berubah.','Hapus backup');if(!ok)return;
  setProgressDialog('Menghapus backup cloud','Memeriksa arsip...','Backup lain dan data aplikasi tetap aman.');setProgressStage(0,'Memastikan arsip yang dipilih milik akun ini...',5);
  try{setProgressStage(1,'Menghapus file ZIP backup dari Storage privat...',35);const {error:storageError}=await state.supabase.storage.from('cloud-backups').remove([path]);if(storageError)throw storageError;setProgressStage(2,'File ZIP terhapus. Menghapus catatan riwayat backup...',68);const {error:rowError}=await state.supabase.from('cloudin_backups').delete().eq('owner_id',state.user.id).eq('object_path',path);if(rowError)throw rowError;setProgressStage(3,'Memuat ulang daftar Pusat Backup...',88);state.v221BackupSelected.delete(path);await v221ReloadBackupCenter();updateProgressDialog(100,'Backup berhasil dihapus','Arsip cloud terpilih telah dihapus.',true);await v20LogActivity('backup.delete','backup',path,'Backup cloud dihapus');v221BackupSelectionRefresh();}catch(error){updateProgressDialog(100,'Penghapusan backup gagal',error.message||'Tidak dapat menghapus backup.',false,true);}
}
async function v221DeleteSelectedCloudBackups(){const paths=[...state.v221BackupSelected];if(!paths.length)return;const ok=await confirmDialog('Hapus backup terpilih?',`${paths.length} arsip backup cloud akan dihapus permanen. Data aktif Cloud-in tidak terpengaruh.`,'Hapus backup');if(!ok)return;setProgressDialog('Menghapus backup terpilih','Memproses arsip cloud...','Penghapusan tidak dapat ditutup sampai selesai.');try{let done=0;for(const path of paths){const {error:storageError}=await state.supabase.storage.from('cloud-backups').remove([path]);if(storageError)throw storageError;const {error:rowError}=await state.supabase.from('cloudin_backups').delete().eq('owner_id',state.user.id).eq('object_path',path);if(rowError)throw rowError;done++;updateProgressDialog(done/paths.length*100,'Menghapus backup',`${done}/${paths.length} backup dihapus.`,false);}state.v221BackupSelected.clear();state.v221BackupSelectMode=false;await v221ReloadBackupCenter();updateProgressDialog(100,'Backup berhasil dihapus',`${done} arsip backup cloud dihapus. Data aplikasi aktif tetap aman.`,true);await v20LogActivity('backup.bulk_delete','backup',null,'Backup cloud massal dihapus',{count:done});v221BackupSelectionRefresh();}catch(error){updateProgressDialog(100,'Penghapusan backup gagal',error.message||'Sebagian backup mungkin sudah terhapus. Buka ulang daftar untuk memeriksa.',false,true);}}

async function v22RestoreCloudBackup(path){if(!navigator.onLine)return toast('Pulihkan backup cloud memerlukan internet.','warning');const row=(state.v221CloudBackupRows||[]).find(item=>item.object_path===path);if(!row)return toast('Backup tidak ditemukan atau bukan milik akun ini.','error');const ok=await confirmDialog('Pulihkan backup cloud?',`Backup ${formatDate(row.created_at,{hour:'2-digit',minute:'2-digit'})} versi ${row.app_version||'lama'} akan digabung ke data aktif. Data aktif tidak dihapus.`, 'Pulihkan backup');if(!ok)return;setProgressDialog('Memulihkan backup cloud','Mengambil ZIP privat...','Mengunduh arsip sebelum membaca dan memeriksa manifest.');try{const {data,error}=await state.supabase.storage.from('cloud-backups').download(path);if(error)throw error;if(!data)throw new Error('File backup kosong atau tidak tersedia.');updateProgressDialog(4,'Memulihkan backup cloud',`ZIP berhasil diterima · ${humanSize(data.size)}. Menyiapkan pemeriksaan isi...`,false);await v22RestoreBackupFile(new File([data],path.split('/').pop()||'cloud-in-backup.zip',{type:'application/zip'}),{confirmed:true});}catch(error){updateProgressDialog(100,'Unduh backup gagal',error.message||'Backup cloud tidak dapat diunduh.',false,true);}}

/* IndexedDB v2: durable operation outbox for text notes, media, attachments and finance. */
function v22OpenOfflineDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('cloudin-v20-offline',2);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains('notes'))db.createObjectStore('notes',{keyPath:'id'});if(!db.objectStoreNames.contains('queue'))db.createObjectStore('queue',{keyPath:'id'});if(!db.objectStoreNames.contains('conflicts'))db.createObjectStore('conflicts',{keyPath:'id'});if(!db.objectStoreNames.contains('ops'))db.createObjectStore('ops',{keyPath:'id'});if(!db.objectStoreNames.contains('finance_cache'))db.createObjectStore('finance_cache',{keyPath:'id'});if(!db.objectStoreNames.contains('media_cache'))db.createObjectStore('media_cache',{keyPath:'id'});};req.onblocked=()=>toast('Tutup tab Cloud-in lain agar database lokal dapat diperbarui.','warning',5000);req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};req.onerror=()=>reject(req.error);});}
v20Idb=v22OpenOfflineDB;
async function v22IdbAction(store,mode,action){const db=await v22OpenOfflineDB();return new Promise((resolve,reject)=>{let tx;try{tx=db.transaction(store,mode);const os=tx.objectStore(store);const req=action(os);if(req){req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);}else{tx.oncomplete=()=>resolve(true);}}catch(error){db.close();reject(error);return;}tx.oncomplete=()=>{db.close();};tx.onerror=()=>{const error=tx.error||new Error('IndexedDB transaction failed');db.close();reject(error);};tx.onabort=()=>{const error=tx.error||new Error('IndexedDB transaction aborted');db.close();reject(error);};});}
v20IdbAction=v22IdbAction;
async function v22OutboxPut(op){op.id=op.id||crypto.randomUUID();op.owner_id=state.user.id;op.createdAt=op.createdAt||v20NowIso();op.status='pending';await v20IdbPut('ops',op);return op;}
async function v22OutboxSummary(){const rows=await v20IdbGetAll('ops');const mine=rows.filter(x=>x.owner_id===state.user?.id);return {count:mine.length,bytes:mine.reduce((n,x)=>n+Number(x.blob?.size||0),0),types:mine.reduce((a,x)=>(a[x.type]=(a[x.type]||0)+1,a),{})};}
async function v22CacheFinance(){try{await v20IdbPut('finance_cache',{id:state.user.id,owner_id:state.user.id,wallets:state.financeWallets||[],transactions:state.financeTransactions||[],budgets:state.financeBudgets||[],goals:state.financeGoals||[],categories:state.financeCategories||[],savedAt:v20NowIso()});}catch(e){console.warn('Finance cache:',e);}}
const v22LoadFinanceBase=loadFinanceData;
loadFinanceData=async function(){if(!navigator.onLine){const cached=(await v20IdbGetAll('finance_cache')).find(x=>x.owner_id===state.user?.id);if(cached){state.financeWallets=cached.wallets;state.financeTransactions=cached.transactions;state.financeBudgets=cached.budgets;state.financeGoals=cached.goals;state.financeCategories=cached.categories;renderFinance();}else toast('Data keuangan belum tersedia offline. Buka menu Keuangan saat online untuk menyimpan cache.','warning');return;}await v22LoadFinanceBase();await v22CacheFinance();};
const v22UploadPhotosBase=uploadPhotos;
uploadPhotos=async function(files){
  if(navigator.onLine)return v22UploadPhotosBase(files);
  const selected=[...(files||[])].filter(f=>f.type.startsWith('image/')||f.type.startsWith('video/'));if(!selected.length)return toast('Pilih foto atau video yang didukung.','error');
  const privateMode=Boolean(state.privateGallery||state.currentAlbum?.is_encrypted);if(privateMode&&!vaultIsOpen())return requireVault();
  if(selected.some(f=>f.size>100*1024*1024))return toast('Ukuran maksimum media offline adalah 100 MB per file.','error');
  for(const file of selected){const mediaType=file.type.startsWith('video/')?'video':'image';const taken=new Date(file.lastModified||Date.now());const takenAt=Number.isNaN(taken.getTime())?new Date():taken;const storedAt=privateMode?new Date():takenAt;const id=crypto.randomUUID();const blob=privateMode?await encryptBlob(file):file;const privateMetadata=privateMode?await encryptPrivateMetadata({file_name:file.name,mime_type:file.type,taken_at:takenAt.toISOString()}):null;const objectUrl=URL.createObjectURL(file);v22LocalObjectUrls.set(id,objectUrl);
    await v22OutboxPut({type:'media.upload',id,blob,private:privateMode,metadata:{file_name:privateMode?'File pribadi':file.name,mime_type:privateMode?'application/octet-stream':file.type,original_mime_type:file.type,size_bytes:file.size,media_type:mediaType,taken_at:storedAt.toISOString(),day_key:dateKeyFromDate(storedAt),private_metadata:privateMetadata,album_id:state.currentAlbum?.id||null}});
    state.allMedia.unshift({id,file_name:privateMode?'File pribadi':file.name,mime_type:privateMode?'application/octet-stream':file.type,size_bytes:file.size,media_type:mediaType,taken_at:storedAt.toISOString(),day_key:dateKeyFromDate(storedAt),is_encrypted:privateMode,_offline_pending:true,localUrl:objectUrl});
  }
  renderGallery();toast(`${selected.length} media disimpan di antrean perangkat. Akan diunggah setelah online.`,'warning',6000);return true;
};
const v22UploadNoteFilesBase=uploadNoteFiles;
uploadNoteFiles=async function(files){if(navigator.onLine)return v22UploadNoteFilesBase(files);if(!state.editor)return;for(const file of files||[]){if(file.size>25*1024*1024){toast(`${file.name} melebihi batas 25 MB.`,'error');continue;}const localId=crypto.randomUUID();const url=URL.createObjectURL(file);await v22OutboxPut({type:'note.attachment',id:localId,note_id:state.editor.id,blob:file,metadata:{file_name:file.name,mime_type:file.type||'application/octet-stream',size_bytes:file.size}});state.editorAttachments.push({id:localId,note_id:state.editor.id,file_name:file.name,mime_type:file.type||'application/octet-stream',size_bytes:file.size,_offline_pending:true,signedUrl:file.type.startsWith('image/')?url:null});}const wrap=$('#editorAttachments');if(wrap)wrap.innerHTML=renderEditorAttachments();toast('Lampiran disimpan lokal dan menunggu koneksi.','warning');};
/* Offline gallery metadata operations are queued before media uploads, preserving creation order. */
const v22SaveAlbumBase=saveAlbum;
saveAlbum=async function(){
  if(navigator.onLine)return v22SaveAlbumBase();
  const name=$('#albumName')?.value.trim();const mediaType=$('#albumType')?.value||'image';const isPrivate=Boolean($('#albumPrivate')?.checked);
  if(!name){const node=$('#albumMessage');if(node)node.textContent='Nama album wajib diisi.';return;}
  if(isPrivate&&!vaultIsOpen()){clearModal();await requireVault();return toast('Buka kunci Ruang Pribadi sebelum membuat album terenkripsi.','warning');}
  const row={id:crypto.randomUUID(),owner_id:state.user.id,name,media_type:mediaType,is_pinned:false,is_archived:false,deleted_at:null,is_encrypted:isPrivate,created_at:v20NowIso(),updated_at:v20NowIso(),_offline_pending:true};
  const { _offline_pending, ...cloudAlbum }=row;await v22OutboxPut({type:'album.create',id:crypto.randomUUID(),payload:cloudAlbum});
  state.albums.push(row);clearModal();state.currentAlbum=row;state.galleryMode='albums';state.privateGallery=isPrivate;renderGallery();toast('Album dibuat di perangkat. Akan disinkronkan ketika online.','warning',6000);
};
const v22RenameAlbumBase=renameAlbum;
renameAlbum=async function(id){if(navigator.onLine)return v22RenameAlbumBase(id);const album=state.albums.find(x=>x.id===id);if(!album)return;const name=prompt('Nama album baru:',album.name);if(name===null||!name.trim())return;const changes={name:name.trim(),updated_at:v20NowIso()};Object.assign(album,changes);album._offline_pending=true;await v22OutboxPut({type:'album.update',payload:{id,changes}});renderGallery();toast('Nama album disimpan lokal dan menunggu sinkronisasi.','warning');};
const v22UpdateAlbumStateBase=updateAlbumState;
updateAlbumState=async function(id,changes,message){if(navigator.onLine)return v22UpdateAlbumStateBase(id,changes,message);const album=state.albums.find(x=>x.id===id);if(!album)return toast('Album tidak ditemukan di cache lokal.','error');Object.assign(album,changes,{_offline_pending:true});await v22OutboxPut({type:'album.state',payload:{id,changes}});for(const item of state.allMedia||[])if(item.album_id===id)Object.assign(item,changes);renderGallery();toast(`${message} Akan disinkronkan ketika online.`,'warning',6000);};
const v22ArchiveMediaBase=archiveMedia;archiveMedia=async function(id){if(navigator.onLine)return v22ArchiveMediaBase(id);const row=state.allMedia.find(x=>x.id===id);if(!row)return;const changes={is_archived:true};Object.assign(row,changes,{_offline_pending:true});await v22OutboxPut({type:'media.update',payload:{id,changes}});renderGallery();toast('Media diarsipkan lokal dan menunggu sinkronisasi.','warning');};
const v22TrashMediaBase=trashMedia;trashMedia=async function(id){if(navigator.onLine)return v22TrashMediaBase(id);const row=state.allMedia.find(x=>x.id===id);if(!row)return;const changes={deleted_at:v20NowIso(),is_archived:false};Object.assign(row,changes,{_offline_pending:true});await v22OutboxPut({type:'media.update',payload:{id,changes}});renderGallery();toast('Media dipindahkan ke antrean Sampah.','warning');};
const v22RestoreMediaBase=restoreMedia;restoreMedia=async function(id){if(navigator.onLine)return v22RestoreMediaBase(id);const row=state.allMedia.find(x=>x.id===id);if(!row)return;const changes={deleted_at:null,is_archived:false};Object.assign(row,changes,{_offline_pending:true});await v22OutboxPut({type:'media.update',payload:{id,changes}});renderGallery();toast('Media dipulihkan secara lokal dan menunggu sinkronisasi.','warning');};
const v22SetNoteByIdBase=setNoteById;setNoteById=async function(id,changes,message){if(navigator.onLine)return v22SetNoteByIdBase(id,changes,message);const note=state.notes.find(x=>x.id===id);if(!note)return toast('Catatan tidak tersedia di cache lokal.','error');const updated=await v20QueueNote({...note,...changes},note.updated_at||note.created_at);renderNotes();if(state.editor?.id===id){state.editor=updated;renderEditor();}toast(`${message} Perubahan menunggu sinkronisasi.`,'warning');};
const v22UpdateNoteFlagBase=updateNoteFlag;updateNoteFlag=async function(field,value){if(navigator.onLine)return v22UpdateNoteFlagBase(field,value);if(!state.editor)return;const saved=await saveEditorContent(false,true);if(saved===false)return;state.editor=await v20QueueNote({...state.editor,[field]:value},state.editor.updated_at||state.editor.created_at);const idx=state.notes.findIndex(x=>x.id===state.editor.id);if(idx>=0)state.notes[idx]=state.editor;renderEditor();toast('Perubahan catatan disimpan lokal.','warning');};
const v22ArchiveNoteBase=archiveCurrentNote;archiveCurrentNote=async function(){if(navigator.onLine)return v22ArchiveNoteBase();if(!state.editor)return;const saved=await saveEditorContent(false,true);if(saved===false)return;const updated=await v20QueueNote({...state.editor,is_archived:true},state.editor.updated_at||state.editor.created_at);state.editor=updated;clearModal();state.editor=null;renderNotes();toast('Catatan diarsipkan lokal dan menunggu sinkronisasi.','warning');};
const v22UnarchiveNoteBase=unarchiveCurrentNote;unarchiveCurrentNote=async function(){if(navigator.onLine)return v22UnarchiveNoteBase();if(!state.editor)return;const saved=await saveEditorContent(false,true);if(saved===false)return;await v20QueueNote({...state.editor,is_archived:false},state.editor.updated_at||state.editor.created_at);clearModal();state.editor=null;renderNotes();toast('Catatan dikembalikan lokal dan menunggu sinkronisasi.','warning');};
const v22TrashNoteBase=trashCurrentNote;trashCurrentNote=async function(){if(navigator.onLine)return v22TrashNoteBase();if(!state.editor)return;if(state.editor.deleted_at)return toast('Penghapusan permanen memerlukan koneksi.','warning');const saved=await saveEditorContent(false,true);if(saved===false)return;await v20QueueNote({...state.editor,deleted_at:v20NowIso(),is_archived:false},state.editor.updated_at||state.editor.created_at);clearModal();state.editor=null;renderNotes();toast('Catatan dipindahkan ke antrean Sampah.','warning');};
const v22RestoreNoteBase=restoreCurrentNote;restoreCurrentNote=async function(){if(navigator.onLine)return v22RestoreNoteBase();if(!state.editor)return;const saved=await saveEditorContent(false,true);if(saved===false)return;await v20QueueNote({...state.editor,deleted_at:null,is_archived:false},state.editor.updated_at||state.editor.created_at);clearModal();state.editor=null;renderNotes();toast('Catatan dipulihkan lokal dan menunggu sinkronisasi.','warning');};
const v22OpenEditorBase=openEditor;
openEditor=async function(id){
  if(navigator.onLine)return v22OpenEditorBase(id);
  const note=state.notes.find(x=>x.id===id);if(!note)return toast('Catatan belum tersedia di cache perangkat.','warning');
  state.editor={...note};
  const queued=(await v20IdbGetAll('ops')).filter(x=>x.owner_id===state.user.id&&x.type==='note.attachment'&&x.note_id===id);
  state.editorAttachments=queued.map(op=>{if(!v22LocalObjectUrls.has(op.id))v22LocalObjectUrls.set(op.id,URL.createObjectURL(op.blob));return {id:op.id,note_id:id,file_name:op.metadata.file_name,mime_type:op.metadata.mime_type,size_bytes:op.metadata.size_bytes,_offline_pending:true,signedUrl:v22LocalObjectUrls.get(op.id),object_path:null};});
  renderEditor();
};
/* Cache media/albums per account so the gallery can still show locally queued uploads after a reload. */
const v22LocalObjectUrls=new Map();
async function v22HydratePendingMedia(){
  if(!state.user)return;
  const ops=(await v20IdbGetAll('ops').catch(()=>[])).filter(x=>x.owner_id===state.user.id&&x.type==='media.upload'&&x.blob instanceof Blob);
  const pendingIds=new Set(ops.map(x=>x.id));
  for(const [id,url] of v22LocalObjectUrls){if(!pendingIds.has(id)){URL.revokeObjectURL(url);v22LocalObjectUrls.delete(id);}}
  state.allMedia=(state.allMedia||[]).filter(x=>!x._offline_pending||pendingIds.has(x.id));
  for(const op of ops){
    if(state.allMedia.some(x=>x.id===op.id))continue;
    let previewBlob=op.blob;
    if(op.private){if(!state.privateGallery||!vaultIsOpen())continue;try{previewBlob=await decryptBlob(op.blob,op.metadata.original_mime_type);}catch{continue;}}
    let url=v22LocalObjectUrls.get(op.id);if(!url){url=URL.createObjectURL(previewBlob);v22LocalObjectUrls.set(op.id,url);}
    state.allMedia.unshift({id:op.id,owner_id:state.user.id,album_id:op.metadata.album_id,file_name:op.metadata.file_name,mime_type:op.private?'application/octet-stream':op.metadata.mime_type,size_bytes:op.metadata.size_bytes,media_type:op.metadata.media_type,taken_at:op.metadata.taken_at,day_key:op.metadata.day_key,is_encrypted:!!op.private,is_archived:false,deleted_at:null,_offline_pending:true,localUrl:url});
  }
}
const v22LoadAllMediaBase=loadAllMedia;
loadAllMedia=async function(){
  if(navigator.onLine){await v22LoadAllMediaBase();try{await v20IdbPut('media_cache',{id:state.user.id,owner_id:state.user.id,items:state.allMedia||[],albums:state.albums||[],savedAt:v20NowIso()});}catch{}}
  else {const cached=(await v20IdbGetAll('media_cache').catch(()=>[])).find(x=>x.owner_id===state.user.id);if(cached){state.allMedia=cached.items||[];if(cached.albums)state.albums=cached.albums;}else state.allMedia=[];}
  await v22HydratePendingMedia();
  if(state.activeView==='gallery')renderGallery();
};
const v22LoadAlbumsBase=loadAlbums;
loadAlbums=async function(){if(navigator.onLine){await v22LoadAlbumsBase();try{const cached=(await v20IdbGetAll('media_cache').catch(()=>[])).find(x=>x.owner_id===state.user.id)||{id:state.user.id,owner_id:state.user.id};cached.albums=state.albums||[];cached.items=state.allMedia||[];cached.savedAt=v20NowIso();await v20IdbPut('media_cache',cached);}catch{}}else{const cached=(await v20IdbGetAll('media_cache').catch(()=>[])).find(x=>x.owner_id===state.user.id);state.albums=(cached?.albums||[]).slice();const pending=(await v20IdbGetAll('ops').catch(()=>[])).filter(x=>x.owner_id===state.user.id&&x.type==='album.create').map(x=>({...x.payload,_offline_pending:true}));const ids=new Set(state.albums.map(x=>x.id));for(const row of pending)if(!ids.has(row.id)){state.albums.push(row);ids.add(row.id);}}};
const v22UnlockVaultBase=unlockVault;
unlockVault=async function(...args){const result=await v22UnlockVaultBase(...args);if(result!==false)await v22HydratePendingMedia();return result;};

/* Offline day-level actions queue a finite set of media IDs, avoiding broad server mutations on reconnect. */
const v22ArchiveDayBase=archiveDay;archiveDay=async function(dayKey){if(navigator.onLine)return v22ArchiveDayBase(dayKey);let rows=(state.allMedia||[]).filter(x=>x.day_key===dayKey&&!x.deleted_at&&(!state.currentAlbum?.id||x.album_id===state.currentAlbum.id)&&(!state.dayPinnedOnly||x.is_pinned));if(!rows.length)return toast('Tidak ada media tersimpan di cache untuk tanggal ini.','warning');const ids=rows.map(x=>x.id),changes={is_archived:true};await v22OutboxPut({type:'media.bulk-state',payload:{ids,changes}});rows.forEach(x=>Object.assign(x,changes,{_offline_pending:true}));state.galleryDay=null;renderGallery();toast(`${rows.length} media diarsipkan lokal dan menunggu sinkronisasi.`,'warning');};
const v22TrashDayBase=trashDay;trashDay=async function(dayKey){if(navigator.onLine)return v22TrashDayBase(dayKey);const ok=await confirmDialog('Pindahkan tumpukan ke Sampah?',`Media tanggal ${dateShort(dayKey)} akan dipindahkan ke Sampah setelah sinkronisasi.`,'Pindahkan');if(!ok)return;let rows=(state.allMedia||[]).filter(x=>x.day_key===dayKey&&!x.deleted_at&&(!state.currentAlbum?.id||x.album_id===state.currentAlbum.id)&&(!state.dayPinnedOnly||x.is_pinned));if(!rows.length)return toast('Tidak ada media tersimpan di cache untuk tanggal ini.','warning');const ids=rows.map(x=>x.id),changes={deleted_at:v20NowIso(),is_archived:false};await v22OutboxPut({type:'media.bulk-state',payload:{ids,changes}});rows.forEach(x=>Object.assign(x,changes,{_offline_pending:true}));state.galleryDay=null;renderGallery();toast(`${rows.length} media masuk antrean Sampah.`,'warning');};
const v22SaveFinanceTransactionBase=saveFinanceTransaction;
saveFinanceTransaction=async function(event){if(navigator.onLine)return v22SaveFinanceTransactionBase(event);event.preventDefault();const amount=Number($('#financeAmount')?.value),walletId=$('#financeWallet')?.value;if(!Number.isFinite(amount)||amount<=0||!walletId)return toast('Periksa nominal dan dompet transaksi.','error');const payload={request_id:crypto.randomUUID(),wallet_id:walletId,type:$('#financeType').value,amount,category:$('#financeCategory').value,title:$('#financeTitle').value.trim(),note:$('#financeNote').value.trim(),transaction_at:new Date($('#financeDate').value||Date.now()).toISOString()};await v22OutboxPut({type:'finance.transaction',payload});clearModal();toast('Transaksi disimpan di antrean lokal. Saldo belum berubah sampai sinkronisasi berhasil.','warning',6500);};
async function v22SyncOutbox(){if(!state.user||!state.supabase||!navigator.onLine||state.v22OfflineSyncBusy)return;state.v22OfflineSyncBusy=true;let completed=0;try{const queue=(await v20IdbGetAll('ops')).filter(x=>x.owner_id===state.user.id).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));for(const op of queue){if(op.status==='processing'&&Date.now()-new Date(op.processingAt||0).getTime()<5*60*1000)continue;await v20IdbPut('ops',{...op,status:'processing',processingAt:v20NowIso()});try{
      if(op.type==='media.upload'){
        if(!op.private){await ensureDefaultAlbums();}
        await loadAlbums();
        if(op.metadata.album_id&&!((state.albums||[]).some(a=>a.id===op.metadata.album_id)))op.metadata.album_id=null;
        const type=op.metadata.media_type;let album=op.private?(state.albums||[]).find(a=>a.id===op.metadata.album_id&&a.is_encrypted):((state.albums||[]).find(a=>a.id===op.metadata.album_id&&!a.is_encrypted)||state.albums.find(a=>a.media_type===type&&!a.is_encrypted&&!a.is_archived&&!a.deleted_at));
        if(op.private&&!album)throw new Error('Album pribadi asal tidak tersedia. Buka Vault dan buat album tujuan lalu coba sinkronkan kembali.');
        const path=op.private?`${state.user.id}/private/${album.id}/${op.id}.enc`:`${state.user.id}/media/${album?.id||'unassigned'}/${op.metadata.day_key.slice(0,7)}/${op.id}_${safeFileName(op.metadata.file_name)}`;
        const bucket='cloud-media';
        const existingRow=await state.supabase.from('photos').select('id,object_path,bucket_id').eq('id',op.id).maybeSingle();if(existingRow.error)throw existingRow.error;
        if(existingRow.data){await v20IdbDelete('ops',op.id);completed++;continue;}
        const existingObject=await state.supabase.storage.from(bucket).download(path);
        if(!existingObject.error){if(await v22DigestBlob(existingObject.data)!==await v22DigestBlob(op.blob))throw new Error('Objek media dengan jalur sinkronisasi yang sama memiliki isi berbeda. Antrean dipertahankan.');}
        else {const {error:upError}=await state.supabase.storage.from(bucket).upload(path,op.blob,{upsert:false,contentType:op.private?'application/octet-stream':op.metadata.mime_type});if(upError)throw upError;}
        const row={id:op.id,owner_id:state.user.id,album_id:album?.id||null,object_path:path,bucket_id:bucket,file_name:op.metadata.file_name,mime_type:op.metadata.mime_type,size_bytes:op.metadata.size_bytes,media_type:type,taken_at:op.metadata.taken_at,day_key:op.metadata.day_key,is_encrypted:op.private,private_metadata:op.metadata.private_metadata};const {error:rowError}=await state.supabase.from('photos').upsert(row,{onConflict:'id',ignoreDuplicates:true});if(rowError)throw rowError;
      }else if(op.type==='note.attachment'){
        const existingAttachment=await state.supabase.from('note_attachments').select('id,object_path').eq('id',op.id).maybeSingle();if(existingAttachment.error)throw existingAttachment.error;if(existingAttachment.data){await v20IdbDelete('ops',op.id);completed++;continue;}
        const path=`${state.user.id}/notes/${op.note_id}/${op.id}_${safeFileName(op.metadata.file_name)}`;
        const existingObject=await state.supabase.storage.from('note-attachments').download(path);
        if(!existingObject.error){if(await v22DigestBlob(existingObject.data)!==await v22DigestBlob(op.blob))throw new Error('Lampiran dengan jalur sinkronisasi yang sama memiliki isi berbeda. Antrean dipertahankan.');}
        else {const {error:uploadError}=await state.supabase.storage.from('note-attachments').upload(path,op.blob,{upsert:false,contentType:op.metadata.mime_type});if(uploadError)throw uploadError;}
        const {error}=await state.supabase.from('note_attachments').upsert({id:op.id,owner_id:state.user.id,note_id:op.note_id,object_path:path,file_name:op.metadata.file_name,mime_type:op.metadata.mime_type,size_bytes:op.metadata.size_bytes},{onConflict:'id',ignoreDuplicates:true});if(error)throw error;
      }else if(op.type==='album.create'){
        const {error}=await state.supabase.from('albums').upsert({...op.payload,owner_id:state.user.id},{onConflict:'id',ignoreDuplicates:true});if(error)throw error;
      }else if(op.type==='album.update'){
        const {error}=await state.supabase.from('albums').update(op.payload.changes).eq('id',op.payload.id).eq('owner_id',state.user.id);if(error)throw error;
      }else if(op.type==='album.state'){
        const {id,changes}=op.payload;const {error}=await state.supabase.from('albums').update(changes).eq('id',id).eq('owner_id',state.user.id);if(error)throw error;
        if(changes.deleted_at){const result=await state.supabase.from('photos').update({deleted_at:changes.deleted_at,is_archived:false}).eq('album_id',id).eq('owner_id',state.user.id).is('deleted_at',null);if(result.error)throw result.error;}
        if(changes.deleted_at===null){const result=await state.supabase.from('photos').update({deleted_at:null}).eq('album_id',id).eq('owner_id',state.user.id);if(result.error)throw result.error;}
        if(typeof changes.is_archived==='boolean'){const result=await state.supabase.from('photos').update({is_archived:changes.is_archived}).eq('album_id',id).eq('owner_id',state.user.id).is('deleted_at',null);if(result.error)throw result.error;}
      }else if(op.type==='media.update'){
        const {error}=await state.supabase.from('photos').update(op.payload.changes).eq('id',op.payload.id).eq('owner_id',state.user.id);if(error)throw error;
      }else if(op.type==='media.bulk-state'){
        const ids=(op.payload.ids||[]).filter(Boolean);if(ids.length){const {error}=await state.supabase.from('photos').update(op.payload.changes).in('id',ids).eq('owner_id',state.user.id);if(error)throw error;}
      }else if(op.type==='finance.transaction'){
        const p=op.payload;const {error}=await state.supabase.rpc('finance_apply_transaction_idempotent',{p_client_request_id:p.request_id,p_wallet_id:p.wallet_id,p_type:p.type,p_amount:p.amount,p_category:p.category,p_title:p.title,p_note:p.note,p_transaction_at:p.transaction_at,p_transfer_wallet_id:null,p_adjusted_balance:null});if(error)throw new Error(`Transaksi menunggu migrasi v2.2 atau gagal: ${error.message}`);
      }
      await v20IdbDelete('ops',op.id);completed++;
    }catch(error){await v20IdbPut('ops',{...op,status:'pending',lastError:error.message||String(error),attempts:(op.attempts||0)+1});console.warn('Outbox item retained:',op.type,error);}}
    const summary=await v22OutboxSummary();state.v22OfflineDiagnostics=summary;if(completed)toast(`${completed} perubahan berhasil disinkronkan${summary.count?`; ${summary.count} masih menunggu`:''}.`);await Promise.all([loadNotes(),loadAlbums(),loadAllMedia(),loadFinanceData(),refreshStorageStats()]);
  }catch(error){console.warn('Offline outbox sync:',error);toast('Sinkronisasi belum selesai. Data lokal tetap berada di antrean.','warning');}finally{state.v22OfflineSyncBusy=false;}}
const v22SyncNotesBase=v20SyncOfflineNotes;
v20SyncOfflineNotes=async function(){await v22SyncNotesBase();await v22SyncOutbox();};
window.addEventListener('online',()=>{if(state.user)void v20SyncOfflineNotes();});

/* Global search: debounced, filtered, fixed overlay, stable selection and suction close. */
function v22SearchHtml(){return `<div class="v22-search-shell" id="v22SearchShell"><section class="v22-search-confirm glass-panel ${state.v22SearchConfirm?'is-visible':''}" id="v22SearchConfirm"></section><div class="v22-search-selection glass-panel ${state.v22SearchSelectMode?'is-visible':''}" id="v22SearchSelection"></div><section class="v22-search-card glass-panel" id="v22SearchCard"><header class="v22-search-head"><div><span class="eyebrow">CLOUD-IN GLOBAL SEARCH</span><b>Cari seluruh ruang</b><small>Catatan, media, album, dan transaksi</small></div><button class="icon-button liquid" data-action="v22-search-close" aria-label="Tutup pencarian">${iconMarkup('close')}</button></header><div class="v22-search-input-row"><span>${iconMarkup('search')}</span><input id="v22SearchInput" type="search" placeholder="Ketik untuk mencari..." autocomplete="off"><kbd>⌘ K</kbd></div><div class="v22-search-filters"><select id="v22SearchType"><option value="all">Semua jenis</option><option value="notes">Catatan</option><option value="media">Foto & video</option><option value="albums">Album</option><option value="finance">Transaksi</option></select><select id="v22SearchStatus"><option value="active">Aktif</option><option value="pinned">Pinned</option><option value="archive">Arsip</option><option value="trash">Sampah</option><option value="all">Semua status</option></select><input id="v22SearchFrom" type="date" aria-label="Dari tanggal"><input id="v22SearchTo" type="date" aria-label="Sampai tanggal"></div><div class="v22-search-meta" id="v22SearchMeta">Masukkan minimal dua karakter. Pencarian berjalan setelah kamu berhenti mengetik.</div><div class="v22-search-results" id="v22SearchResults"><div class="empty-state"><h3>Seluruh Cloud-in dalam satu pencarian</h3><p>Hasil akan dikelompokkan berdasarkan modul.</p></div></div></section></div>`;}
function v22OpenGlobalSearch(){if(state.v22SearchOpen)return;state.v22SearchOpen=true;state.v22SearchSelectMode=false;state.v22SearchConfirm=null;state.v22SearchSelected=new Set();if(state.storageAiResults)dismissStorageAiNotificationV194();const root=$('#floatingResultRoot');root.innerHTML=v22SearchHtml();hydrateIcons(root);updateTopbarControls();const input=$('#v22SearchInput');input?.focus();let timer=null;const run=()=>{state.v22SearchSeq++;clearTimeout(timer);timer=setTimeout(()=>v22RunGlobalSearch(input?.value||''),320);};input?.addEventListener('input',run);['v22SearchType','v22SearchStatus','v22SearchFrom','v22SearchTo'].forEach(id=>$(`#${id}`)?.addEventListener('change',run));requestAnimationFrame(()=>$('#v22SearchShell')?.classList.add('is-visible'));}
v20OpenGlobalSearch=v22OpenGlobalSearch;
async function v22RunGlobalSearch(query){
  const root=$('#v22SearchResults');if(!root||!state.user||!navigator.onLine){if(root)root.innerHTML='<p class="muted">Pencarian menyeluruh memerlukan koneksi cloud. Data lokal masih bisa dicari pada menu Catatan.</p>';return;}
  const q=String(query||'').trim();const seq=++state.v22SearchSeq;if(q.length<2){root.innerHTML='<p class="muted">Masukkan minimal dua karakter.</p>';return;}
  const type=$('#v22SearchType')?.value||'all',status=$('#v22SearchStatus')?.value||'active',from=$('#v22SearchFrom')?.value||'',to=$('#v22SearchTo')?.value||'';const pattern=q.replace(/[%,()\\]/g,' ').replace(/[\r\n]/g,' ').slice(0,80).trim();const esc=escapeHTML(q);
  root.innerHTML='<div class="loading-state"><span class="loader"></span><p>Mencari setelah jeda ketikan...</p></div>';$('#v22SearchMeta').textContent='Mencari di data milik akun ini...';
  try{
    const make=async(kind)=>{let queryBuilder;
      if(kind==='notes'){queryBuilder=state.supabase.from('notes').select('id,title,body_html,updated_at,created_at,is_archived,deleted_at,is_pinned,is_draft').or(`title.ilike.%${pattern}%,body_html.ilike.%${pattern}%`).limit(35);if(status==='trash')queryBuilder=queryBuilder.not('deleted_at','is',null);else if(status==='archive')queryBuilder=queryBuilder.eq('is_archived',true).is('deleted_at',null);else if(status==='pinned')queryBuilder=queryBuilder.eq('is_pinned',true).is('deleted_at',null);else if(status==='active')queryBuilder=queryBuilder.eq('is_archived',false).is('deleted_at',null);if(from)queryBuilder=queryBuilder.gte('updated_at',`${from}T00:00:00`);if(to)queryBuilder=queryBuilder.lte('updated_at',`${to}T23:59:59`);}
      if(kind==='media'){queryBuilder=state.supabase.from('photos').select('id,file_name,media_type,day_key,taken_at,size_bytes,is_archived,deleted_at,is_pinned,is_encrypted,duplicate_status').ilike('file_name',`%${pattern}%`).eq('is_encrypted',false).limit(35);if(status==='trash')queryBuilder=queryBuilder.not('deleted_at','is',null);else if(status==='archive')queryBuilder=queryBuilder.eq('is_archived',true).is('deleted_at',null);else if(status==='pinned')queryBuilder=queryBuilder.eq('is_pinned',true).is('deleted_at',null);else if(status==='active')queryBuilder=queryBuilder.eq('is_archived',false).is('deleted_at',null);if(from)queryBuilder=queryBuilder.gte('taken_at',`${from}T00:00:00`);if(to)queryBuilder=queryBuilder.lte('taken_at',`${to}T23:59:59`);}
      if(kind==='albums'){queryBuilder=state.supabase.from('albums').select('id,name,media_type,is_archived,deleted_at,is_pinned,is_encrypted,created_at').ilike('name',`%${pattern}%`).eq('is_encrypted',false).limit(25);if(status==='trash')queryBuilder=queryBuilder.not('deleted_at','is',null);else if(status==='archive')queryBuilder=queryBuilder.eq('is_archived',true).is('deleted_at',null);else if(status==='pinned')queryBuilder=queryBuilder.eq('is_pinned',true).is('deleted_at',null);else if(status==='active')queryBuilder=queryBuilder.eq('is_archived',false).is('deleted_at',null);if(from)queryBuilder=queryBuilder.gte('created_at',`${from}T00:00:00`);if(to)queryBuilder=queryBuilder.lte('created_at',`${to}T23:59:59`);}
      if(kind==='finance'){queryBuilder=state.supabase.from('finance_transactions').select('id,title,category,amount,type,transaction_at,note').or(`title.ilike.%${pattern}%,category.ilike.%${pattern}%,note.ilike.%${pattern}%`).limit(35);if(status==='archive'||status==='trash'||status==='pinned')return [];if(from)queryBuilder=queryBuilder.gte('transaction_at',`${from}T00:00:00`);if(to)queryBuilder=queryBuilder.lte('transaction_at',`${to}T23:59:59`);}
      if(!queryBuilder)return [];const {data,error}=await queryBuilder;if(error)throw error;return data||[];};
    const kinds=type==='all'?['notes','media','albums','finance']:[type];const pairs=await Promise.all(kinds.map(async k=>[k,await make(k)]));if(seq!==state.v22SearchSeq||!$('#v22SearchResults'))return;
    const groups=pairs.filter(([,rows])=>rows.length);state.v22SearchItems=groups.flatMap(([kind,rows])=>rows.map(row=>({...row,kind})));const total=state.v22SearchItems.length;$('#v22SearchMeta').textContent=`${total} hasil · Filter ${type==='all'?'semua modul':type} · Status ${status}`;
    root.innerHTML=total?groups.map(([kind,rows])=>`<section class="v22-search-group"><h3>${({notes:'Catatan',media:'Foto & video',albums:'Album',finance:'Transaksi'})[kind]} <small>${rows.length}</small></h3>${rows.map(row=>{const title=kind==='notes'?row.title||'Tanpa judul':kind==='media'?row.file_name:kind==='albums'?row.name:row.title;const sub=kind==='notes'?`${row.is_draft?'Draf · ':''}${stripHTML(row.body_html||'').slice(0,75)}`:kind==='media'?`${row.media_type==='video'?'Video':'Foto'} · ${humanSize(row.size_bytes)} · ${row.duplicate_status==='restored_duplicate'?'Duplikat restore · ':''}${dateShort(row.day_key)}`:kind==='albums'?row.media_type:'Transaksi · '+rupiah(row.amount);const selectable=kind!=='finance';return `<article class="v22-search-item"><button class="v22-search-open" data-action="v22-search-open" data-kind="${kind}" data-id="${escapeHTML(row.id)}"><span>${iconMarkup(kind==='notes'?'note':kind==='media'?(row.media_type==='video'?'video':'image'):kind==='albums'?'folder':'wallet')}</span><span><b>${escapeHTML(title)}</b><small>${escapeHTML(sub||'')}</small></span></button>${state.v22SearchSelectMode&&selectable?`<input type="checkbox" data-v22-search-select="${escapeHTML(kind+':'+row.id)}" ${state.v22SearchSelected.has(kind+':'+row.id)?'checked':''} aria-label="Pilih hasil ${escapeHTML(title)}">`:''}</article>`;}).join('')}</section>`).join(''):`<div class="empty-state"><h3>Tidak ditemukan</h3><p>Tidak ada hasil untuk “${esc}”.</p></div>`;
    v22RenderSearchActions();
  }catch(error){if(seq===state.v22SearchSeq)root.innerHTML=`<p class="muted">Pencarian gagal: ${escapeHTML(error.message||'Kesalahan tidak diketahui')}</p>`;}
}
function v22RenderSearchActions(){
  const select=$('#v22SearchSelection');if(!select)return;const count=state.v22SearchSelected.size;
  select.classList.toggle('is-visible',state.v22SearchSelectMode);
  select.innerHTML=state.v22SearchSelectMode?`<span><b>${count} dipilih</b><small>Catatan, media, dan album</small></span><button class="secondary-button liquid" data-action="v22-search-archive">Arsip</button><button class="danger-button liquid" data-action="v22-search-trash">Sampah</button><button class="icon-button liquid" data-action="v22-search-select-done" aria-label="Selesai memilih">${iconMarkup('check')}</button>`:'';
  hydrateIcons(select);updateTopbarControls();
}
function v22RenderSearchConfirm(){const root=$('#v22SearchConfirm');if(!root)return;const action=state.v22SearchConfirm;if(!action){root.classList.remove('is-visible');root.innerHTML='';return;}root.classList.add('is-visible');root.innerHTML=`<div><b>${action==='trash'?'Pindahkan ke Sampah?':'Pindahkan ke Arsip?'}</b><small>${state.v22SearchSelected.size} item akan diproses. ${action==='trash'?'Item masih dapat dipulihkan sebelum penghapusan permanen.':'Item tidak akan dihapus.'}</small></div><button class="secondary-button liquid" data-action="v22-search-confirm-cancel">Batal</button><button class="${action==='trash'?'danger-button':'primary-button'} liquid" data-action="v22-search-confirm-yes">Konfirmasi</button>`;}
async function v22CloseSearch(){if(!state.v22SearchOpen)return;const shell=$('#v22SearchShell');shell?.classList.add('is-closing');state.v22SearchOpen=false;state.v22SearchSelectMode=false;state.v22SearchConfirm=null;state.v22SearchSelected=new Set();state.v22SearchSeq++;setTimeout(()=>{$('#floatingResultRoot')?.replaceChildren();updateTopbarControls();},220);}
async function v22SearchBulk(action){const selected=[...state.v22SearchSelected].map(x=>{const i=x.indexOf(':');return {kind:x.slice(0,i),id:x.slice(i+1)};}).filter(x=>x.kind!=='finance');if(!selected.length)return toast('Pilih item terlebih dahulu.','warning');const now=v20NowIso();
  for(const item of selected){let table=item.kind==='notes'?'notes':item.kind==='media'?'photos':item.kind==='albums'?'albums':null;if(!table)continue;const payload=action==='trash'?{deleted_at:now,is_archived:false}:{is_archived:true};const {error}=await state.supabase.from(table).update(payload).eq('id',item.id);if(error)throw error;}
  await Promise.all([loadNotes(),loadAlbums(),loadAllMedia(),refreshStorageStats()]);state.v22SearchSelected.clear();state.v22SearchSelectMode=false;state.v22SearchConfirm=null;await v22RunGlobalSearch($('#v22SearchInput')?.value||'');toast(`${selected.length} item berhasil ${action==='trash'?'dipindahkan ke Sampah':'diarsipkan'}.`);
}
const v22UpdateTopbarBase=updateTopbarControls;
updateTopbarControls=function(){v22UpdateTopbarBase();const search=$('.v20-search-button');search?.classList.remove('is-hidden');if(search)search.style.display='inline-flex';const select=$('#topbarSelectButton');if(select&&state.v22SearchOpen){select.classList.remove('is-hidden');select.classList.toggle('is-active',state.v22SearchSelectMode);select.innerHTML=`${iconMarkup(state.v22SearchSelectMode?'check':'checkSquare')}<span class="topbar-tool-label">${state.v22SearchSelectMode?'Selesai':'Pilih'}</span>`;}}
const v22ToggleSelectionBase=toggleTopbarSelection;
toggleTopbarSelection=function(){if(state.v22SearchOpen){state.v22SearchSelectMode=!state.v22SearchSelectMode;if(!state.v22SearchSelectMode)state.v22SearchSelected.clear();v22RenderSearchActions();return;}return v22ToggleSelectionBase();};


/* v2.2.1: unified in-app navigation history; Android/browser Back restores nested Cloud-in views first. */
function v221NavSnapshot(){return {view:state.activeView||'notes',financePage:state.financePage||'dashboard',financePageStack:[...(state.financePageStack||[])],currentAlbumId:state.currentAlbum?.id||null,galleryDay:state.galleryDay||null,privateGallery:Boolean(state.privateGallery),galleryMode:state.galleryMode||'albums',galleryRootMode:state.galleryRootMode||'albums',galleryDateFilter:state.galleryDateFilter||'',dayPinnedOnly:Boolean(state.dayPinnedOnly)};}
function v221NavKey(s){return JSON.stringify(s);}
function v221SetBackVisible(){const btn=$('#cloudinHistoryBack');if(btn)btn.classList.toggle('is-hidden',!(state.v221NavDepth>0));}
function v221PushNavSnapshot(snapshot){if(!snapshot||state._v226NavigationReset)return;try{history.pushState({cloudinRoute:true,cloudinSnapshot:snapshot,cloudinNavEpoch:state.v226NavigationEpoch||null},'',location.href);state.v221NavDepth=(state.v221NavDepth||0)+1;v221SetBackVisible();}catch(error){console.warn('App navigation history:',error);}}
async function v221RestoreNavSnapshot(snapshot){if(!snapshot)return;state._v221RestoringNav=true;try{state.financePage=snapshot.financePage||'dashboard';state.financePageStack=[...(snapshot.financePageStack||[])];state.currentAlbum=(state.albums||[]).find(x=>x.id===snapshot.currentAlbumId)||null;state.privateGallery=Boolean(snapshot.privateGallery);state.galleryMode=snapshot.galleryMode||'albums';state.galleryRootMode=snapshot.galleryRootMode||'albums';state.galleryDateFilter=snapshot.galleryDateFilter||'';state.dayPinnedOnly=Boolean(snapshot.dayPinnedOnly);state.galleryDay=null;state.dayPhotos=[];const baseSwitch=window.__cloudinBaseSwitchView||switchView;baseSwitch(snapshot.view||'notes',false);if(snapshot.view==='gallery'){if(snapshot.galleryDay){state.galleryDay=snapshot.galleryDay;await loadDayPhotos(true);}else await loadPhotoDays();}else if(snapshot.view==='finance'){renderFinance();}else if(snapshot.view==='settings'){renderSettings();}v221SetBackVisible();}finally{state._v221RestoringNav=false;}}
function v221NavigateSnapshot(before){if(state._v221RestoringNav||state._v226NavigationReset)return;const after=v221NavSnapshot();if(v221NavKey(before)===v221NavKey(after))return;v221PushNavSnapshot(before);try{history.replaceState({cloudinRoute:true,cloudinSnapshot:after,cloudinNavEpoch:state.v226NavigationEpoch||null},'',location.href);}catch{}}
window.__cloudinBaseSwitchView=window.__cloudinBaseSwitchView||switchView;
const v221SwitchViewBase=switchView;
switchView=function(view,load=true){const before=v221NavSnapshot();const result=v221SwitchViewBase(view,load);v221NavigateSnapshot(before);return result;};
const v221OpenFinancePageBase=openFinancePageV172;
openFinancePageV172=function(page){const before=v221NavSnapshot();const result=v221OpenFinancePageBase(page);v221NavigateSnapshot(before);return result;};
const v221OpenGalleryDayBase=openGalleryDay;
openGalleryDay=async function(dayKey){const before=v221NavSnapshot();const result=await v221OpenGalleryDayBase(dayKey);v221NavigateSnapshot(before);return result;};
document.addEventListener('click',event=>{const target=event.target.closest('[data-action="open-album"]');if(!target||state._v221RestoringNav)return;const before=v221NavSnapshot();setTimeout(()=>{const after=v221NavSnapshot();if(v221NavKey(before)!==v221NavKey(after)){v221PushNavSnapshot(before);try{history.replaceState({cloudinRoute:true,cloudinSnapshot:after,cloudinNavEpoch:state.v226NavigationEpoch||null},'',location.href);}catch{}}},0);},true);
window.addEventListener('popstate',event=>{if(cloudinProcessLocked){try{history.pushState({...(history.state||{}),cloudinProcessGuard:true},'',location.href);}catch{}return;}if(!state.user){state.v221NavDepth=0;v221SetBackVisible();return;}if(event.state?.cloudinRoute&&state.v226NavigationEpoch&&!v226NavigationEntryMatchesEpoch(event.state,state.v226NavigationEpoch)){state.v221NavDepth=0;v221SetBackVisible();const root=state.v226NavigationRootSnapshot||v221NavSnapshot();void v221RestoreNavSnapshot(root).finally(()=>{try{history.replaceState({cloudinRoute:true,cloudinSnapshot:root,cloudinNavEpoch:state.v226NavigationEpoch,cloudinNavRoot:true},'',location.href);}catch{}});return;}if(event.state?.cloudinRoute&&event.state.cloudinSnapshot){state.v221NavDepth=Math.max(0,(state.v221NavDepth||1)-1);void v221RestoreNavSnapshot(event.state.cloudinSnapshot);}else{state.v221NavDepth=0;v221SetBackVisible();}});
if(!history.state?.cloudinRoute){try{history.replaceState({cloudinRoute:true,cloudinSnapshot:v221NavSnapshot()},'',location.href);}catch{}}

document.addEventListener('change',event=>{const input=event.target;if(input.matches('[data-v221-backup-select]')){const path=input.dataset.v221BackupSelect;if(input.checked)state.v221BackupSelected.add(path);else state.v221BackupSelected.delete(path);v221BackupSelectionRefresh();}},true);

/* Help center uses one searchable catalogue and can hand the exact query to the AI. */
const V22_HELP=[
 ['Memulai','Login dan akun','Login menggunakan email dan password akun Supabase. Data cloud terikat pada user ID akun.','Bagaimana cara login dan mengamankan akun Cloud-in?'],
 ['Dashboard','Widget dashboard','Dashboard menampilkan ringkasan keuangan, penyimpanan, catatan, dan pintasan. Widget dapat diaktifkan atau dinonaktifkan.','Bagaimana cara mengatur widget dashboard?'],
 ['Catatan','Draft dan autosave','Catatan dapat disimpan sebagai draft. Perubahan online disimpan ke Supabase; saat offline teks masuk antrean lokal.','Bagaimana draft dan penyimpanan catatan bekerja?'],
 ['Catatan','Version History','Riwayat versi membuat snapshot catatan sebelum perubahan. Versi lama dapat dipulihkan dari editor.','Bagaimana cara melihat dan memulihkan Version History?'],
 ['Foto & Video','Album dan tumpukan harian','Foto/video masuk ke album berdasarkan jenis dan dikelompokkan berdasarkan tanggal.','Bagaimana cara mengelola album dan tumpukan media?'],
 ['Private Vault','Enkripsi dan PIN','File pribadi dienkripsi di browser menggunakan AES-GCM. Backup menyimpan ciphertext, bukan PIN atau file yang didekripsi.','Jelaskan keamanan Private Vault dan cara pemulihannya.'],
 ['Backup','Backup ZIP','Backup ZIP memuat data akun dan objek Storage yang berhasil dibaca. Manifest mencatat hash dan objek yang gagal dicadangkan.','Bagaimana membuat backup ZIP lengkap?'],
 ['Backup','Backup Cloud','Backup cloud diunggah ke bucket private memakai unggah resumable. Riwayat memuat versi aplikasi dan jumlah objek.','Bagaimana cara membuat dan mengunduh backup cloud?'],
 ['Backup','Restore dan duplikat','Restore menggabungkan data tanpa menghapus data aktif. Media yang identik akan tetap disalin dan diberi status duplikat.','Bagaimana cara memulihkan backup tanpa menimpa data baru?'],
 ['Penyimpanan','Smart Cleanup AI','Analisis memeriksa metadata file, ukuran, status, duplikat yang sudah terdeteksi, antrean lokal, dan kuota browser jika didukung.','Apa saja yang diperiksa oleh AI Storage Intelligence?'],
 ['Pencarian','Global Search','Gunakan ikon pencarian topbar. Ketik minimal dua karakter; pencarian berjalan setelah jeda 320 ms dan dapat difilter.','Bagaimana memakai pencarian global dan filter?'],
 ['Offline','Mode Offline','Catatan teks, lampiran, unggahan media baru, Vault upload baru, dan transaksi umum dapat masuk antrean. Perubahan tersinkron saat online.','Apa yang bisa dan belum bisa dilakukan saat offline?'],
 ['Offline','Konflik sinkronisasi','Jika catatan cloud berubah sejak cache dibuat, aplikasi menyimpan konflik dan meminta pilihan versi lokal atau cloud.','Bagaimana menyelesaikan konflik sinkronisasi?'],
 ['Keuangan','Transaksi berulang','Jadwal transaksi tidak memotong saldo otomatis. Pengguna harus meninjau dan mengonfirmasi saat jatuh tempo.','Bagaimana transaksi berulang bekerja?'],
 ['Keuangan','Hutang dan piutang','Catat pinjaman, jumlah dibayar, dan tanggal jatuh tempo. Pembayaran memerlukan transaksi dompet.','Bagaimana mencatat hutang dan piutang?'],
 ['Keuangan','Target dan anggaran','Anggaran membandingkan pengeluaran dengan batas kategori. Prediksi AI merupakan estimasi berdasarkan data yang tersedia.','Bagaimana membaca anggaran dan target tabungan?'],
 ['Keamanan','MFA TOTP','Security Center dapat mengaktifkan autentikasi dua langkah TOTP jika Supabase Auth mendukungnya.','Bagaimana mengaktifkan MFA?'],
 ['Keamanan','Perangkat dan aktivitas','Daftar perangkat adalah riwayat browser yang pernah login, bukan daftar semua sesi aktif. Logout global mengakhiri semua sesi.','Apa fungsi menu perangkat dan aktivitas?'],
 ['Pengaturan','Koneksi database','Tes koneksi membaca data dengan sesi saat ini melalui RLS. Status hijau berarti query berjalan pada saat tes.','Bagaimana memeriksa koneksi database?'],
 ['PWA','Install aplikasi','Cloud-in dapat dipasang dari Chrome melalui menu Install app atau Tambahkan ke layar utama.','Bagaimana memasang Cloud-in sebagai aplikasi?']
];
function v22OpenHelp(query=''){
  setModal(`<div class="modal-head"><div><span class="eyebrow">CLOUD-IN HELP CENTER</span><h2>Petunjuk penggunaan</h2><p>Panduan fitur dan cara kerja Cloud-in.</p></div><button class="modal-close" data-action="close-modal">×</button></div><div class="modal-body v22-help-body"><label class="v22-help-search"><span>${iconMarkup('search')}</span><input id="v22HelpQuery" type="search" value="${escapeHTML(query)}" placeholder="Cari petunjuk apa saja..."><button class="secondary-button liquid" data-action="v22-help-ask-ai">Tanya AI</button></label><div class="v22-help-results" id="v22HelpResults"></div></div>`,'v22-help-modal');
  const input=$('#v22HelpQuery');const draw=()=>{const q=(input?.value||'').toLocaleLowerCase('id-ID');const rows=V22_HELP.filter(x=>!q||x.join(' ').toLocaleLowerCase('id-ID').includes(q));$('#v22HelpResults').innerHTML=rows.length?rows.map((x,i)=>`<article class="v22-help-topic"><span class="eyebrow">${escapeHTML(x[0])}</span><b>${escapeHTML(x[1])}</b><p>${escapeHTML(x[2])}</p><button class="secondary-button liquid" data-action="v22-help-topic-ai" data-query="${escapeHTML(x[3])}">Bantuan AI ${iconMarkup('sparkles')}</button></article>`).join(''):'<div class="empty-state"><h3>Petunjuk belum ditemukan</h3><p>Kamu bisa meneruskan pertanyaan ini ke Asisten AI.</p><button class="primary-button liquid" data-action="v22-help-ask-ai">Tanyakan ke AI</button></div>';hydrateIcons($('#v22HelpResults'));};input?.addEventListener('input',draw);draw();input?.focus();
}
function v22AskAiFromHelp(query){const prompt=String(query||$('#v22HelpQuery')?.value||'').trim();clearModal();switchView('assistant');const input=$('#assistantInput');if(input){input.value=prompt?`Jelaskan di Cloud-in: ${prompt}`:'';input.focus();}setAssistantRobotMood('curious');}

/* Settings: accurate descriptions, version provenance, Help before logout and danger zone last. */
const v22RenderSettingsBase=renderSettings;
renderSettings=function(){
  v22RenderSettingsBase();
  const root=$('#settingsContent');const grid=root?.querySelector('.settings-grid');if(!root||!grid)return;
  // Remove old v2.0 extra cards appended outside the settings grid; v2.2 replaces them with a single ordered set.
  [...root.children].filter(node=>node!==grid).forEach(node=>node.remove());
  const account=grid.querySelector('.account-card');const danger=grid.querySelector('.danger-card');
  account?.remove();danger?.remove();
  const backup=document.createElement('section');backup.className='settings-card glass-panel';backup.id='v22BackupSettingsCard';backup.innerHTML=`<div class="settings-card-title">${iconMarkup('shieldCheck')}<div><strong>Backup & Restore</strong><small>Cadangkan dan pulihkan seluruh data akun</small></div></div><p class="settings-help">ZIP mencakup tabel aplikasi, objek Storage yang tersedia, file antrean offline lokal, metadata versi, dan hash untuk pemeriksaan duplikat. Private Vault tetap ciphertext; PIN/password tidak diekspor dalam bentuk plaintext.</p><button class="secondary-button liquid" data-action="v20-backup-open">Buka Backup Center</button>`;
  const history=document.createElement('section');history.className='settings-card glass-panel';history.id='v22HistorySettingsCard';history.innerHTML=`<div class="settings-card-title">${iconMarkup('history')}<div><strong>Version History</strong><small>Riwayat versi catatan</small></div></div><p class="settings-help">Cloud-in menyimpan snapshot sebelum perubahan isi catatan setelah migrasi v2.0. Buka Catatan, pilih catatan, lalu gunakan tombol Riwayat untuk melihat atau memulihkan versi. Versi foto/video belum tersedia.</p>`;
  const offline=document.createElement('section');offline.className='settings-card glass-panel';offline.id='v22OfflineCard';offline.innerHTML=`<div class="settings-card-title">${iconMarkup('wifi')}<div><strong>Mode Offline & Smart Sync</strong><small>Antrean lokal dan status sinkronisasi</small></div></div><div class="settings-row"><span>Koneksi</span><span class="connection-state ${navigator.onLine?'good':'warning'}">${navigator.onLine?'Online':'Offline'}</span></div><div class="settings-row"><span>Antrean tertunda</span><b id="v22OfflineQueueCount">Memeriksa...</b></div><p class="settings-help">Teks catatan, lampiran, upload foto/video baru, upload Private Vault yang dienkripsi sebelum disimpan lokal, dan transaksi umum dapat masuk antrean. Saat kembali online, antrean dikirim satu per satu. Pengeditan media cloud yang sudah ada, transaksi kompleks, dan operasi remote tetap memerlukan internet.</p><button class="secondary-button liquid" data-action="v20-sync-now" ${navigator.onLine?'':'disabled'}>Sinkronkan sekarang</button><button class="secondary-button liquid" data-action="v20-sync-conflicts">Tinjau konflik catatan</button>`;
  const devices=document.createElement('section');devices.className='settings-card glass-panel';devices.id='v22DevicesSettingsCard';devices.innerHTML=`<div class="settings-card-title">${iconMarkup('monitorSmartphone')}<div><strong>Perangkat & Aktivitas</strong><small>Riwayat browser, MFA, dan aktivitas akun</small></div></div><p class="settings-help">Daftar perangkat mencatat browser yang pernah login dan waktu terakhir terlihat; ini bukan daftar sesi aktif yang dapat dicabut satu per satu. MFA TOTP tersedia melalui Supabase Auth. Logout global dapat mengakhiri seluruh sesi. Passkey dan pencabutan sesi individual belum tersedia.</p><button class="secondary-button liquid" data-action="v20-security-open">Buka Security Center</button>`;
  const restored=localStorage.getItem('cloudin-last-restored-app-version')||'Belum ada';
  const version=document.createElement('section');version.className='settings-card glass-panel';version.id='v22VersionCard';version.innerHTML=`<div class="settings-card-title">${iconMarkup('info')}<div><strong>Versi aplikasi</strong><small>Versi saat ini dan asal pemulihan terakhir</small></div></div><div class="settings-row"><span>Versi Cloud-in saat ini</span><b>3.0.2</b></div><div class="settings-row"><span>Versi backup terakhir dipulihkan</span><b>${escapeHTML(restored)}</b></div><div class="settings-row"><span>Backup terakhir dibuat</span><b>${escapeHTML(localStorage.getItem('cloudin-last-backup-version')||'Belum ada')}</b></div>`;
  const help=document.createElement('section');help.className='settings-card glass-panel';help.id='v22HelpCard';help.innerHTML=`<div class="settings-card-title">${iconMarkup('bookOpen')}<div><strong>Petunjuk</strong><small>Pusat panduan seluruh fitur Cloud-in</small></div></div><p class="settings-help">Cari panduan berdasarkan menu dan fungsi. Pertanyaan bisa diteruskan ke Asisten AI dengan konteks aplikasi.</p><button class="secondary-button liquid" data-action="v22-help-open">Buka Petunjuk</button>`;
  grid.append(backup,history,offline,devices,version,help);
  if(account)grid.append(account);if(danger)grid.append(danger);
  hydrateIcons(grid);
  v22OutboxSummary().then(summary=>{state.v22OfflineDiagnostics=summary;const node=$('#v22OfflineQueueCount');if(node)node.textContent=String(summary.count);}).catch(()=>{const node=$('#v22OfflineQueueCount');if(node)node.textContent='Tidak tersedia';});
};

/* AI knows the whole app, including precise limitations. The facts are app documentation, not user data. */
const V22_APP_GUIDE={modules:{dashboard:'Dashboard tunggal dengan widget Keuangan, Penyimpanan, Catatan, dan AI.',notes:'Catatan, draft, autosave, pinned, arsip, sampah, lampiran; Version History menyimpan snapshot perubahan catatan setelah migrasi.',gallery:'Album Foto/Video, tumpukan berdasarkan tanggal, detail media, unduh, pinned, arsip, sampah, Private Vault.',vault:'Private Vault memakai AES-GCM di browser. Backup membawa ciphertext dan wrapped key settings; pengguna tetap membutuhkan PIN/password/recovery untuk membuka. Tidak ada plaintext PIN di backup.',storage:'Storage overview, kandidat file besar, trash/archive, Smart Cleanup AI, hash duplikat media, cache/outbox diagnostics.',finance:'Wallets, pemasukan/pengeluaran, budget, goals, recurring rules dengan konfirmasi manual, calendar, liabilities, CSV/XLSX/PDF export.',backup:'Backup Center membuat ZIP v3 dengan versi aplikasi, schema version, tabel RLS, objek Storage, hash SHA-256, manifest missing objects. Cloud upload resumable. Restore merge non-destruktif dan tandai media duplikat.',search:'Global Search lintas catatan, media, album, transaksi dengan jeda ketik dan filter jenis/status/tanggal.',offline:'Outbox lokal mendukung catatan teks, lampiran baru, pembuatan/rename/status album, upload foto-video baru, upload Vault yang dienkripsi sebelum antrean, perubahan status media yang sudah tersimpan di cache, dan transaksi pemasukan/pengeluaran umum idempotent. Perubahan tersinkron saat browser kembali online. Penghapusan permanen, enkripsi ulang album yang sudah ada, transaksi kompleks, pembuatan dompet/kategori, dan operasi Storage langsung tetap memerlukan koneksi.',security:'Login Supabase email/password; MFA TOTP jika diaktifkan; daftar perangkat adalah riwayat browser, bukan sesi aktif; logout global; tidak ada passkey/session revoke individual.',help:'Help Center searchable dan dapat meneruskan query ke AI.',pwa:'PWA installable dan cache shell; background sync tidak dijamin berjalan saat browser ditutup.'},globalRules:['Gunakan hanya context JSON untuk angka, nama file, transaksi dan statistik.','Jangan pernah mengklaim telah mengubah data kecuali aplikasi memanggil action terotorisasi.','Konfirmasi wajib untuk hapus, restore, arsip massal, serta perubahan keuangan.','Jangan membaca atau meminta isi Private Vault, PIN, password, recovery secret, atau API key.','Jelaskan batas offline, Backup, dan keamanan secara akurat.','Jika data belum dimuat, katakan tidak tersedia; jangan mengarang.']};
const v22BuildAssistantContextBase=buildAssistantContext;
buildAssistantContext=function(prompt=''){const context=v22BuildAssistantContextBase(prompt);context.applicationGuide=V22_APP_GUIDE;context.offlineQueue={available:true,summary:'Jumlah antrean diperbarui secara asynchronous sebelum konteks dikirim ke AI.'};return context;};
const v22AppendAssistantBase=appendAssistantMessage;
function v22CleanAssistantText(value){return String(value||'').replace(/```[a-z]*\n?/gi,'').replace(/```/g,'').replace(/^\s{0,3}#{1,6}\s*/gm,'').replace(/\*\*(.*?)\*\*/gs,'$1').replace(/__(.*?)__/gs,'$1').replace(/(?<!\*)\*(?!\s)(.*?)(?<!\s)\*(?!\*)/gs,'$1').replace(/`([^`]+)`/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/^\s*[-*+]\s+/gm,'• ').replace(/\|/g,' ').replace(/\n{3,}/g,'\n\n').trim();}
appendAssistantMessage=function(role,text){return v22AppendAssistantBase(role,role==='assistant'?v22CleanAssistantText(text):text);};

/* Storage AI audit: metadata only; no file content is sent to the model. */
async function v22CollectStorageAudit(){const queue=await v22OutboxSummary();let estimate=null;try{estimate=await navigator.storage?.estimate?.();}catch{}const media=(state.allMedia||[]).filter(x=>!x.is_encrypted);const hashGroups=new Map();for(const m of media)if(m.duplicate_sha256){if(!hashGroups.has(m.duplicate_sha256))hashGroups.set(m.duplicate_sha256,[]);hashGroups.get(m.duplicate_sha256).push(m.id);}const duplicateGroups=[...hashGroups.values()].filter(x=>x.length>1);const staleCutoff=Date.now()-30*86400000;const staleTrash=media.filter(x=>x.deleted_at&&new Date(x.deleted_at).getTime()<staleCutoff);const missingMeta=media.filter(x=>!x.object_path||!Number.isFinite(Number(x.size_bytes)));const large=media.filter(x=>Number(x.size_bytes)>100*1024*1024).sort((a,b)=>Number(b.size_bytes)-Number(a.size_bytes)).slice(0,30).map(x=>({id:x.id,name:x.file_name,sizeBytes:Number(x.size_bytes||0),type:x.media_type}));const notes=new Set((state.notes||[]).map(x=>x.id));const orphanAttachments=(state.attachments||[]).filter(x=>!notes.has(x.note_id));let cacheNames=[];try{cacheNames=await caches.keys();}catch{}const exact=(state.v20DuplicateGroups||[]).map(group=>({hash:group.hash,sizeBytes:group.sizeBytes,count:group.count,files:(group.files||[]).map(file=>({id:file.id,name:file.name,size:file.size,kind:file.kind}))}));return {checkedAt:v20NowIso(),scope:'metadata-only plus SHA-256 exact duplicate scan; no private Vault content inspection',browserQuota:estimate?{usage:estimate.usage||0,quota:estimate.quota||0,usagePercent:estimate.quota?Math.round((estimate.usage||0)/estimate.quota*100):null}:null,offlineQueue:queue,serviceWorkerCaches:cacheNames,duplicateGroupsKnown:duplicateGroups.length,duplicateItemsKnown:duplicateGroups.reduce((n,x)=>n+x.length,0),exactDuplicateGroups:exact,restoredDuplicateItems:media.filter(x=>x.duplicate_status==='restored_duplicate').length,unverifiedMedia:media.filter(x=>x.duplicate_status==='unverified').length,staleTrashOver30Days:staleTrash.length,missingMetadataItems:missingMeta.length,orphanAttachmentMetadata:orphanAttachments.length,largeFilesOver100MB:large,notesCacheCount:(await v20IdbGetAll('notes').catch(()=>[])).filter(x=>x.owner_id===state.user?.id).length,mediaMetadataCount:media.length};}
const v22AnalyzeStorageBase=analyzeStorageWithAIV172;
analyzeStorageWithAIV172=async function(){try{state.v22StorageAudit=await v22CollectStorageAudit();}catch(error){state.v22StorageAudit={available:false,error:error.message};}return v22AnalyzeStorageBase();};
const v22RequestAssistantBase=requestCloudAssistantV172;
requestCloudAssistantV172=async function(prompt,context,history=[]){const queue=await v22OutboxSummary().catch(()=>({count:null,bytes:null,types:{},available:false}));const merged={...context,applicationGuide:V22_APP_GUIDE,offlineQueue:queue};if(/storage|penyimpanan|cleanup|duplikat|file besar|cache|anomali/i.test(String(prompt)))merged.storageAudit={...(state.v22StorageAudit||await v22CollectStorageAudit()),exactDuplicateGroups:(state.v20DuplicateGroups||[]).map(group=>({hash:group.hash,sizeBytes:group.sizeBytes,count:group.count,files:(group.files||[]).map(file=>({id:file.id,name:file.name,size:file.size,kind:file.kind}))}))};return v22RequestAssistantBase(prompt,merged,history);};

/* Unified click actions for v2.2 features. */
document.addEventListener('click',async event=>{
 const el=event.target.closest('[data-action]');const action=el?.dataset.action;if(!action)return;const stop=()=>{event.preventDefault();event.stopImmediatePropagation();};
 if(action==='v22-help-open'){stop();v22OpenHelp();return;}
 if(action==='v22-help-topic-ai'){stop();v22AskAiFromHelp(el.dataset.query);return;}
 if(action==='v22-help-ask-ai'){stop();v22AskAiFromHelp();return;}
 if(action==='v22-backup-restore-cloud'){stop();await v22RestoreCloudBackup(el.dataset.path);return;}
 if(action==='v22-search-close'){stop();v22CloseSearch();return;}
 if(action==='v22-search-select-done'){stop();state.v22SearchSelectMode=false;state.v22SearchSelected.clear();v22RenderSearchActions();return;}
 if(action==='v22-search-archive'||action==='v22-search-trash'){stop();state.v22SearchConfirm=action.endsWith('trash')?'trash':'archive';v22RenderSearchConfirm();return;}
 if(action==='v22-search-confirm-cancel'){stop();state.v22SearchConfirm=null;v22RenderSearchConfirm();return;}
 if(action==='v22-search-confirm-yes'){stop();try{await v22SearchBulk(state.v22SearchConfirm);state.v22SearchConfirm=null;v22RenderSearchConfirm();v22RenderSearchActions();}catch(error){toast(`Aksi gagal: ${error.message}`,'error');}return;}
 if(action==='v22-search-open'){stop();const kind=el.dataset.kind,id=el.dataset.id;await v22CloseSearch();if(kind==='notes'){switchView('notes');await openEditor(id);}else if(kind==='finance'){const row=(state.financeTransactions||[]).find(x=>x.id===id);switchView('finance');openFinancePageV172('transactions');state.financeTxSearch=row?.title||'';renderFinance();}else if(kind==='albums'){switchView('gallery');await loadAlbums();const album=state.albums.find(x=>x.id===id);if(album){state.currentAlbum=album;state.privateGallery=false;state.galleryRootMode='albums';state.galleryMode='albums';await loadPhotoDays();}}else if(kind==='media'){const {data,error}=await state.supabase.from('photos').select('*').eq('id',id).eq('is_encrypted',false).single();if(error)return toast(error.message,'error');switchView('gallery');state.currentAlbum=(state.albums||[]).find(a=>a.id===data.album_id&&!a.is_encrypted)||null;state.privateGallery=false;await openGalleryDay(data.day_key);state.lightboxId=id;renderLightbox();}return;}
 if(action==='v22-open-note'){stop();const id=el.dataset.id;switchView('notes');await openEditor(id);return;}
 if(action==='v22-dashboard-widgets'){stop();v20OpenDashboardWidgetSettings();return;}
},true);
document.addEventListener('change',event=>{const input=event.target;if(input.matches('[data-v22-search-select]')){const key=input.dataset.v22SearchSelect;if(input.checked)state.v22SearchSelected.add(key);else state.v22SearchSelected.delete(key);v22RenderSearchActions();}},true);
document.addEventListener('click',event=>{if(!state.v22SearchOpen)return;const inShell=event.target.closest('#v22SearchShell');const inAnchor=event.target.closest('.v20-search-button,#topbarSelectButton');if(!inShell&&!inAnchor)v22CloseSearch();},true);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&state.v22SearchOpen){event.preventDefault();v22CloseSearch();}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();v22OpenGlobalSearch();}},true);

/* The Help modal can prefill AI from its search box; AI remains the final answer provider. */


// Topbar action rail: keyboard users can scroll the same horizontal viewport as touch and wheel users.
const topbarActionsViewport = document.getElementById('topbarActionsViewport');
topbarActionsViewport?.addEventListener('keydown', event => {
  if (event.target !== topbarActionsViewport) return;
  const maxScroll = topbarActionsViewport.scrollWidth - topbarActionsViewport.clientWidth;
  if (maxScroll <= 2) return;
  const step = Math.max(64, Math.round(topbarActionsViewport.clientWidth * 0.72));
  let next = null;
  if (event.key === 'ArrowRight') next = Math.min(maxScroll, topbarActionsViewport.scrollLeft + step);
  else if (event.key === 'ArrowLeft') next = Math.max(0, topbarActionsViewport.scrollLeft - step);
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = maxScroll;
  if (next === null) return;
  event.preventDefault();
  topbarActionsViewport.scrollTo({left:next,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
});

/* ============================== CLOUD-IN v2.2.10 ==============================
   Idle-aware route restoration and synchronized Dashboard trend analytics.
   Charts read only cloud-confirmed rows; offline edits are excluded until sync.
============================================================================= */
Object.assign(state, {
  v226ChartData: null,
  v226ChartMode: 'overview',
  v226ChartPeriod: localStorage.getItem('cloudin-chart-period-v226') || 'week',
  v226ChartAnchor: dateKeyFromDate(new Date()),
  v226ChartFetchSeq: 0,
  v226ChartRefreshing: false,
  v226ChartOffline: !navigator.onLine,
  v226ChartConnectionIssue: false,
  v226NavigationEpoch: `cloudin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,
  v226NavigationRootSnapshot: null,
  _v226NavigationReset: false,
  v226LoggedOutRootSet: false
});
try{history.replaceState({...history.state,cloudinNavEpoch:state.v226NavigationEpoch},'',location.href);}catch{}

const V226_IDLE_LIMIT_MS = 10 * 60 * 1000;
const V226_CHART_MODES = new Set(['overview','media','notes','storage','archive-trash','finance']);
const V226_CHART_PERIODS = new Set(['day','week','month','year']);
const V226_SERIES_KEYS = ['photo','video','encrypted','notes','storage','backup','archive','trash','income','expense'];

function v226ShouldRestorePreviousView(lastSeenAt, nowAt, forceDashboard = false) {
  const last = Number(lastSeenAt);
  const now = Number(nowAt);
  return !forceDashboard && Number.isFinite(last) && last > 0 && Number.isFinite(now) && now >= last && (now - last) <= V226_IDLE_LIMIT_MS;
}

const V226_RESTORABLE_VIEWS = new Set(['dashboard','notes','pinned','drafts','gallery','storage','finance','assistant','archive','trash','settings']);
function v226ResolveWorkspaceRoot(lastSeenAt,nowAt,forceDashboard,lastView){
  const keepPrevious=v226ShouldRestorePreviousView(lastSeenAt,nowAt,forceDashboard);
  return {keepPrevious,view:keepPrevious&&V226_RESTORABLE_VIEWS.has(String(lastView||''))?String(lastView):'dashboard'};
}
function v226NewNavigationEpoch(){return `cloudin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`;}
function v226NavigationEntryMatchesEpoch(entry,epoch){return Boolean(entry?.cloudinRoute&&epoch&&entry.cloudinNavEpoch===epoch);}
function v226StoreNavigationRoot(){
  state.v221NavDepth=0;
  const snapshot=v221NavSnapshot();
  state.v226NavigationRootSnapshot=JSON.parse(JSON.stringify(snapshot));
  try{history.replaceState({cloudinRoute:true,cloudinSnapshot:state.v226NavigationRootSnapshot,cloudinNavEpoch:state.v226NavigationEpoch,cloudinNavRoot:true},'',location.href);}catch(error){console.warn('Navigation root state:',error);}
  v221SetBackVisible();
}
function v226ResetNestedNavigationState(){
  state.financePage='dashboard';state.financePageStack=[];
  state.galleryDay=null;state.dayPhotos=[];state.dayHasMore=false;state.dayPage=0;
  state.currentAlbum=null;state.privateGallery=false;state.galleryMode='albums';state.galleryRootMode='albums';
  state.galleryDateFilter='';state.dayPinnedOnly=false;state.galleryReturnView='gallery';
}
function v226StartFreshNavigationRoot(view='dashboard',renderView=false){
  state._v226NavigationReset=true;
  state.v226NavigationEpoch=v226NewNavigationEpoch();
  try{
    state.financePage='dashboard';state.financePageStack=[];
    if(renderView&&state.user){
      // Let the router see the existing Vault context so it can lock and scrub it before clearing nested state.
      switchView(view,true);
    }else{
      state.activeView=view;
    }
    v226ResetNestedNavigationState();
    v226StoreNavigationRoot();
  }finally{state._v226NavigationReset=false;}
}

function v226DateKeyParts(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || '').slice(0,10));
  if (!match) return null;
  return {year:Number(match[1]),month:Number(match[2]),day:Number(match[3])};
}
function v226UtcDateKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
}
function v226RangeBuckets(period, anchorDate) {
  const mode = V226_CHART_PERIODS.has(period) ? period : 'week';
  const parts = v226DateKeyParts(anchorDate) || v226DateKeyParts(dateKeyFromDate(new Date()));
  const anchor = new Date(Date.UTC(parts.year,parts.month-1,parts.day));
  let start = new Date(anchor);
  const buckets = [];
  const fmtMonth = new Intl.DateTimeFormat('id-ID',{month:'short',timeZone:'UTC'});
  const fmtWeekday = new Intl.DateTimeFormat('id-ID',{weekday:'short',timeZone:'UTC'});
  if (mode === 'day') {
    const dayKey = v226UtcDateKey(start);
    for (let hour=0; hour<24; hour++) buckets.push({key:`${dayKey}T${String(hour).padStart(2,'0')}`,label:`${String(hour).padStart(2,'0')}:00`});
  } else if (mode === 'week') {
    start.setUTCDate(start.getUTCDate()-start.getUTCDay());
    for (let offset=0; offset<7; offset++) {
      const date = new Date(start); date.setUTCDate(date.getUTCDate()+offset);
      buckets.push({key:v226UtcDateKey(date),label:fmtWeekday.format(date).replace(/\.$/,'')});
    }
  } else if (mode === 'month') {
    start = new Date(Date.UTC(parts.year,parts.month-1,1));
    const count = new Date(Date.UTC(parts.year,parts.month,0)).getUTCDate();
    for (let day=1; day<=count; day++) buckets.push({key:`${parts.year}-${String(parts.month).padStart(2,'0')}-${String(day).padStart(2,'0')}`,label:String(day)});
  } else {
    start = new Date(Date.UTC(parts.year,0,1));
    for (let month=0; month<12; month++) {
      const date = new Date(Date.UTC(parts.year,month,1));
      buckets.push({key:`${parts.year}-${String(month+1).padStart(2,'0')}`,label:fmtMonth.format(date).replace(/\.$/,'')});
    }
  }
  const startKey = mode==='day' ? v226UtcDateKey(start) : mode==='year' ? `${parts.year}-01-01` : buckets[0].key;
  const lastBucket = buckets[buckets.length-1];
  const endKey = mode==='day' ? `${v226UtcDateKey(start)}T23` : mode==='year' ? `${parts.year}-12` : lastBucket.key;
  let title = '';
  if (mode==='day') title = new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(start);
  else if (mode==='week') {
    const first = new Date(`${buckets[0].key}T00:00:00Z`), last = new Date(`${buckets[6].key}T00:00:00Z`);
    const firstText = new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',timeZone:'UTC'}).format(first);
    const lastText = new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(last);
    title = `${firstText} – ${lastText}`;
  } else if (mode==='month') title = new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'UTC'}).format(start);
  else title = String(parts.year);
  return {period:mode,buckets,startKey,endKey,title,anchorKey:v226UtcDateKey(anchor)};
}
function v226ShiftDateKey(anchorDate, period, amount) {
  const parts = v226DateKeyParts(anchorDate) || v226DateKeyParts(dateKeyFromDate(new Date()));
  const date = new Date(Date.UTC(parts.year,parts.month-1,parts.day));
  if (period==='week') date.setUTCDate(date.getUTCDate()+7*amount);
  else if (period==='month') {
    const keepDay=date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth()+amount);
    date.setUTCDate(Math.min(keepDay,new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate()));
  } else if (period==='year') {
    const keepMonth=date.getUTCMonth(), keepDay=date.getUTCDate(); date.setUTCDate(1); date.setUTCFullYear(date.getUTCFullYear()+amount);
    date.setUTCMonth(keepMonth); date.setUTCDate(Math.min(keepDay,new Date(Date.UTC(date.getUTCFullYear(),keepMonth+1,0)).getUTCDate()));
  } else date.setUTCDate(date.getUTCDate()+amount);
  return v226UtcDateKey(date);
}
function v226AggregateEvents(events, buckets, period) {
  if(!Array.isArray(buckets)||!buckets.length)return [];
  const bucketValues=new Map(buckets.map(bucket=>[bucket.key,0]));
  const firstKey=buckets[0].key,lastKey=buckets[buckets.length-1].key;
  let baseline=0;
  for(const event of (Array.isArray(events)?events:[])) {
    const key=Array.isArray(event)?String(event[0]||''):String(event?.key||'');
    const value=Number(Array.isArray(event)?event[1]:event?.value);
    if(!key||!Number.isFinite(value)||value===0)continue;
    const day=key.slice(0,10);
    const target=period==='day'?key.slice(0,13):period==='year'?day.slice(0,7):day;
    if(!target)continue;
    if(target<firstKey)baseline+=value;
    else if(target<=lastKey&&bucketValues.has(target))bucketValues.set(target,(bucketValues.get(target)||0)+value);
  }
  let running=baseline;
  return buckets.map(bucket=>{
    running+=bucketValues.get(bucket.key)||0;
    return Math.max(0,running);
  });
}
function v226NormalizeTrend(values) {
  const max = Math.max(0,...values.map(value=>Number(value)||0));
  if (!max) return values.map(()=>0);
  return values.map(value=>Math.max(0,(Number(value)||0)/max*100));
}
function v226HourKey(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(date).map(part=>[part.type,part.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}`;
}
function v226BuildChartSeries(raw, ownerId) {
  const maps = Object.fromEntries(V226_SERIES_KEYS.map(key=>[key,new Map()]));
  const add = (name, timestamp, amount=1) => {
    const key=v226HourKey(timestamp), value=Number(amount);
    if(!key || !Number.isFinite(value) || value===0 || !maps[name]) return;
    maps[name].set(key,(maps[name].get(key)||0)+value);
  };
  const latestStatus = new Map();
  for(const log of raw.logs||[]) {
    if(log.action!=='chart.status' || !log.entity_type || !log.entity_id) continue;
    const key=`${log.entity_type}:${log.entity_id}`;
    const previous=latestStatus.get(key);
    if(!previous || String(log.created_at)>String(previous.created_at)) latestStatus.set(key,log);
  }
  const statusAt = (type,row,status) => {
    const event=latestStatus.get(`${type}:${row.id}`);
    if(event && event.metadata?.status===status) return event.created_at;
    if(status==='trash') return row.deleted_at || row.created_at;
    return row.updated_at || row.created_at;
  };
  for(const row of raw.photos||[]) {
    const status=row.deleted_at?'trash':row.is_archived?'archive':'active';
    if(row.is_encrypted) {
      const encryptedEvent=latestStatus.get(`media:${row.id}`);
      const encryptedAt=encryptedEvent?.metadata?.status==='encrypted'?encryptedEvent.created_at:(row.created_at||row.taken_at);
      add('encrypted',encryptedAt,1);
    } else if(status==='active') {
      const type=String(row.media_type||row.mime_type||'image').toLowerCase().includes('video')?'video':'photo';
      add(type,row.created_at||row.taken_at,1);
    } else add(status==='trash'?'trash':'archive',statusAt('media',row,status),1);
    add('storage',row.created_at||row.taken_at,Number(row.size_bytes||0));
  }
  for(const row of raw.notes||[]) {
    const status=row.deleted_at?'trash':row.is_archived?'archive':'active';
    if(status==='active') add('notes',row.created_at,1);
    else add(status==='trash'?'trash':'archive',statusAt('note',row,status),1);
    const bytes=new TextEncoder().encode(`${row.title||''}${row.body_html||''}`).length;
    add('storage',row.updated_at||row.created_at,bytes);
  }
  for(const row of raw.attachments||[]) add('storage',row.created_at,Number(row.size_bytes||0));
  for(const row of raw.backups||[]) add('backup',row.created_at,Number(row.size_bytes||0));
  for(const row of raw.logs||[]) if(row.action==='backup.export') add('backup',row.created_at,Number(row.metadata?.bytes||0));
  for(const row of raw.transactions||[]) {
    const type=String(row.type||'').toLowerCase();
    if(type==='income') add('income',row.transaction_at||row.created_at,Number(row.amount||0));
    else if(type==='expense') add('expense',row.transaction_at||row.created_at,Number(row.amount||0));
  }
  const series={};
  for(const key of V226_SERIES_KEYS) series[key]=[...maps[key].entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  return {schema:3,ownerId,savedAt:new Date().toISOString(),source:'supabase-confirmed',series};
}
function v226ChartCacheKey(ownerId) { return `cloudin-dashboard-chart-v229:${ownerId}`; }
function v226ReadChartCache(ownerId) {
  try {
    const current=localStorage.getItem(v226ChartCacheKey(ownerId));
    const previousV228=current?null:localStorage.getItem(`cloudin-dashboard-chart-v228:${ownerId}`);
    const previousV226=current||previousV228?null:localStorage.getItem(`cloudin-dashboard-chart-v226:${ownerId}`);
    const value=JSON.parse(current||previousV228||previousV226||'null');
    return (value?.schema===2||value?.schema===3) && value?.ownerId===ownerId && value?.series ? {...value,schema:3} : null;
  } catch { return null; }
}
async function v226FetchRows(table, columns, optional=false, signal=null) {
  try { return await fetchAllCloudRows(()=>state.supabase.from(table).select(columns).eq('owner_id',state.user.id),500,'id',signal); }
  catch(error) {
    if(optional && /does not exist|schema cache|could not find the table/i.test(String(error?.message||''))) return [];
    throw error;
  }
}
async function v226FetchChartLogs(ownerId, signal=null) {
  try { return await fetchAllCloudRows(()=>state.supabase.from('cloudin_activity_logs').select('id,action,entity_type,entity_id,metadata,created_at').eq('owner_id',ownerId).in('action',['chart.status','backup.export']),500,'id',signal); }
  catch(error) { if(/does not exist|schema cache|could not find the table/i.test(String(error?.message||''))) return []; throw error; }
}
const V226_CHART_SOURCE_META={
  photos:{label:'Foto & video',series:['photo','video','encrypted','storage','archive','trash']},
  notes:{label:'Catatan',series:['notes','storage','archive','trash']},
  attachments:{label:'Lampiran',series:['storage']},
  backups:{label:'Backup cloud',series:['backup']},
  transactions:{label:'Keuangan',series:['income','expense']},
  logs:{label:'Riwayat status',series:['encrypted','archive','trash','backup']}
};
const V226_CHART_SERIES_DEPENDENCIES={
  photo:['photos'],video:['photos'],encrypted:['photos','logs'],notes:['notes'],
  storage:['photos','notes','attachments'],backup:['backups','logs'],
  archive:['photos','notes','logs'],trash:['photos','notes','logs'],
  income:['transactions'],expense:['transactions']
};
function v226ApplyChartSourceFallback(data,previous,failedSources){
  const failed=new Set(Array.isArray(failedSources)?failedSources:[]);
  const preserved=[];
  for(const [seriesKey,dependencies] of Object.entries(V226_CHART_SERIES_DEPENDENCIES)){
    if(dependencies.some(name=>failed.has(name)) && Array.isArray(previous?.series?.[seriesKey])){
      data.series[seriesKey]=previous.series[seriesKey];
      preserved.push(seriesKey);
    }
  }
  data.preservedSeries=preserved;
  return data;
}
v226LoadChartData = async function () {
  if(!state.user || !state.supabase) return;
  const ownerId=state.user.id;
  const sequence=++state.v226ChartFetchSeq;
  if(!navigator.onLine) {
    state.v226ChartLoading=false;
    state.v226ChartData=v226ReadChartCache(ownerId);
    state.v226ChartOffline=true;
    state.v226ChartConnectionIssue=false;
    if(state.activeView==='dashboard') v226RenderDashboardChart();
    return;
  }
  state.v226ChartLoading=true;
  if(state.activeView==='dashboard')v226RenderDashboardChart();
  const tasks=[
    ['photos',signal=>v226FetchRows('photos','id,media_type,mime_type,is_encrypted,is_archived,deleted_at,size_bytes,created_at,taken_at',false,signal)],
    ['notes',signal=>v226FetchRows('notes','id,title,body_html,is_archived,deleted_at,created_at,updated_at',false,signal)],
    ['attachments',signal=>v226FetchRows('note_attachments','id,size_bytes,created_at',true,signal)],
    ['backups',signal=>v226FetchRows('cloudin_backups','id,size_bytes,created_at',true,signal)],
    ['transactions',signal=>v226FetchRows('finance_transactions','id,type,amount,transaction_at,created_at',true,signal)],
    ['logs',signal=>v226FetchChartLogs(ownerId,signal)]
  ];
  const settled=await Promise.allSettled(tasks.map(([name,load])=>v229RunChartSource(name,load,12000)));
  if(sequence!==state.v226ChartFetchSeq || state.user?.id!==ownerId)return;
  state.v226ChartLoading=false;
  const previous=v226ReadChartCache(ownerId);
  const raw={photos:[],notes:[],attachments:[],backups:[],transactions:[],logs:[]};
  const sourceStatus={};
  const failed=[];
  settled.forEach((result,index)=>{
    const name=tasks[index][0];
    if(result.status==='fulfilled'){
      raw[name]=Array.isArray(result.value)?result.value:[];
      sourceStatus[name]={ok:true,count:raw[name].length,label:V226_CHART_SOURCE_META[name].label};
    }else{
      const message=String(result.reason?.message||result.reason||'Gagal membaca sumber data').slice(0,180);
      sourceStatus[name]={ok:false,count:null,label:V226_CHART_SOURCE_META[name].label,error:message};
      failed.push(name);
      console.warn(`Dashboard chart source ${name}:`,message);
    }
  });
  const data=v226BuildChartSeries(raw,ownerId);
  v226ApplyChartSourceFallback(data,previous,failed);
  data.schema=3;
  data.source=failed.length?'supabase-confirmed-partial':'supabase-confirmed';
  data.sourceStatus=sourceStatus;
  data.failedSources=failed;
  state.v226ChartData=data;
  state.v226ChartOffline=false;
  state.v226ChartConnectionIssue=failed.length>0;
  try { localStorage.setItem(v226ChartCacheKey(ownerId),JSON.stringify(data)); }
  catch(error) { console.warn('Dashboard chart cache storage:',error); }
  if(state.activeView==='dashboard')v226RenderDashboardChart();
}
function v226FormatMetric(value, format, compact=false) {
  const number=Math.max(0,Number(value)||0);
  if(format==='bytes') return humanSize(number);
  if(format==='money') {
    if(compact) return `Rp${new Intl.NumberFormat('id-ID',{notation:'compact',maximumFractionDigits:1}).format(number)}`;
    return rupiah(number);
  }
  return new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(number);
}
function v226MakeChartSeries(data,range,mode) {
  const source=data?.series||{};
  const get=key=>v226AggregateEvents(source[key],range.buckets,range.period);
  const sum=(...keys)=>range.buckets.map((_,index)=>keys.reduce((total,key)=>total+(get(key)[index]||0),0));
  const make=(key,label,format,color)=>{const values=get(key);return {key,label,format,color,values,total:values[values.length-1]||0};};
  if(mode==='overview') {
    const groups=[
      {key:'media',label:'Foto · Video · Enkripsi',format:'count',color:'#54a9ed',values:sum('photo','video','encrypted')},
      {key:'notes',label:'Catatan',format:'count',color:'#aa8bf2',values:get('notes')},
      {key:'storage',label:'Penyimpanan · Backup',format:'bytes',color:'#34c9b2',values:sum('storage','backup')},
      {key:'archive-trash',label:'Arsip · Sampah',format:'count',color:'#e7a858',values:sum('archive','trash')},
      {key:'finance',label:'Arus Keuangan',format:'money',color:'#ec82b3',values:sum('income','expense')}
    ];
    return groups.map(group=>{const total=group.values[group.values.length-1]||0;return {...group,total,values:v226NormalizeTrend(group.values),displayTotal:v226FormatMetric(total,group.format,true),axisFormat:'index'};});
  }
  if(mode==='media') return [make('photo','Foto','count','#55a9ed'),make('video','Video','count','#a58af0'),make('encrypted','Enkripsi','count','#49cbb8')];
  if(mode==='notes') return [make('notes','Catatan','count','#aa8bf2')];
  if(mode==='storage') return [make('storage','Penyimpanan','bytes','#35c8b3'),make('backup','Backup','bytes','#e6a85b')];
  if(mode==='archive-trash') return [make('archive','Arsip','count','#e7a858'),make('trash','Sampah','count','#ed7c94')];
  if(mode==='finance') return [make('income','Uang masuk','money','#39c9ae'),make('expense','Uang keluar','money','#ed8295')];
  return v226MakeChartSeries(data,range,'overview');
}
function v226RenderSvgChart(series,buckets,mode) {
  const width=960,height=300,left=58,right=18,top=22,bottom=48;
  const plotWidth=width-left-right,plotHeight=height-top-bottom;
  const maxValue=Math.max(0,...series.flatMap(item=>item.values.map(value=>Number(value)||0)));
  const yMax=mode==='overview'?100:(maxValue>0?maxValue:1);
  const steps=4;
  const x=index=>left+(buckets.length<=1?plotWidth/2:index/(buckets.length-1)*plotWidth);
  const y=value=>top+plotHeight-(Math.max(0,Number(value)||0)/yMax)*plotHeight;
  let grid='';
  for(let tick=0;tick<=steps;tick++) {
    const ratio=tick/steps,yy=top+plotHeight-ratio*plotHeight;
    const label=mode==='overview'?String(Math.round(ratio*100)):v226FormatMetric(yMax*ratio,series[0]?.format||'count',true);
    grid+=`<line x1="${left}" y1="${yy.toFixed(2)}" x2="${(width-right)}" y2="${yy.toFixed(2)}" class="v226-chart-gridline"/><text x="${left-12}" y="${(yy+4).toFixed(2)}" text-anchor="end" class="v226-chart-y-label">${escapeHTML(label)}</text>`;
  }
  const positions=(buckets.length===7 || buckets.length===12) ? buckets.map((_,index)=>index) : [...new Set([0,Math.round((buckets.length-1)*.25),Math.round((buckets.length-1)*.5),Math.round((buckets.length-1)*.75),buckets.length-1])];
  let xLabels='';
  for(const index of positions) xLabels+=`<text x="${x(index).toFixed(2)}" y="${height-16}" text-anchor="middle" class="v226-chart-x-label">${escapeHTML(buckets[index]?.label||'')}</text>`;
  let lines='';
  for(const item of series) {
    const points=item.values.map((value,index)=>`${index===0?'M':'L'} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`).join(' ');
    const circles=item.values.map((value,index)=>{const tip=mode==='overview'?`Indeks ${Math.round(Number(value)||0)} / 100`:v226FormatMetric(value,item.format,true);return `<circle cx="${x(index).toFixed(2)}" cy="${y(value).toFixed(2)}" r="3.6" fill="${item.color}" class="v226-chart-point"><title>${escapeHTML(item.label)} · ${escapeHTML(buckets[index]?.label||'')}: ${escapeHTML(tip)}</title></circle>`;}).join('');
    const drill=mode==='overview'?`data-v226-chart-group="${escapeHTML(item.key)}" role="button" tabindex="0" aria-label="Buka detail ${escapeHTML(item.label)}"`:'';
    lines+=`<g class="v226-chart-series-group ${mode==='overview'?'is-drillable':''}" ${drill}><path d="${points}" fill="none" stroke="transparent" stroke-width="20" pointer-events="stroke" class="v226-chart-hit-target"/> <path d="${points}" fill="none" stroke="${item.color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" class="v226-chart-line"/>${circles}</g>`;
  }
  return `<svg class="v226-chart-svg" viewBox="0 0 ${width} ${height}" role="group" aria-label="Grafik tren Cloud-in">${grid}${lines}${xLabels}</svg>`;
}
function v226NormalizeChartMode(value){return V226_CHART_MODES.has(String(value||''))?String(value):'overview';}
function v226SetChartMode(value){
  const mode=v226NormalizeChartMode(value);
  state.v226ChartMode=mode;
  const card=$('#v226DashboardAnalytics');
  if(card){card.dataset.chartMode=mode;}
  v226RenderDashboardChart();
  return mode;
};
v226RenderDashboardChart = function () {
  const card=$('#v226DashboardAnalytics');
  if(!card)return;
  const data=state.v226ChartData;
  const mode=v226NormalizeChartMode(state.v226ChartMode);
  state.v226ChartMode=mode;
  const period=V226_CHART_PERIODS.has(state.v226ChartPeriod)?state.v226ChartPeriod:'week';
  state.v226ChartPeriod=period;
  const range=v226RangeBuckets(period,state.v226ChartAnchor||dateKeyFromDate(new Date()));
  const selector=$('#v226ChartMode');if(selector)selector.value=mode;
  card.dataset.chartMode=mode;
  const dateInput=$('#v226ChartDate');if(dateInput)dateInput.value=range.anchorKey;
  card.querySelectorAll('[data-v226-period]').forEach(button=>button.classList.toggle('is-active',button.dataset.v226Period===period));
  const titleMap={overview:'Ringkasan aktivitas',media:'Foto, video & enkripsi',notes:'Jejak catatan',storage:'Penyimpanan & backup','archive-trash':'Arsip & sampah',finance:'Arus keuangan'};
  const subtitleMap={overview:'Lima kelompok dibandingkan dengan indeks tren 0–100. Setiap titik menunjukkan akumulasi data hingga waktu tersebut. Pilih garis atau legenda untuk membuka rinciannya.',media:'Akumulasi jumlah foto, video, dan item Private Vault hingga setiap periode. Vault dihitung sebagai jumlah saja; isi dan nama privat tidak dibaca.',notes:'Akumulasi jumlah catatan yang masih tersimpan berdasarkan waktu pembuatannya.',storage:'Akumulasi perkiraan byte media, catatan, lampiran, serta arsip backup yang masih tersedia.', 'archive-trash':'Jumlah catatan dan media yang saat ini berada dalam Arsip atau Sampah. Perubahan baru memakai catatan status; data lama memakai waktu pembaruan terakhir.',finance:'Akumulasi nilai uang masuk dan uang keluar berdasarkan tanggal transaksi.'};
  const heading=card.querySelector('[data-v226-chart-title]');if(heading)heading.textContent=titleMap[mode];
  const sub=card.querySelector('[data-v226-chart-subtitle]');if(sub)sub.textContent=subtitleMap[mode];
  const selectedLabel=card.querySelector('[data-v226-chart-selection]');if(selectedLabel)selectedLabel.textContent=({overview:'Ringkasan · 5 garis',media:'Foto · Video · Enkripsi',notes:'Catatan',storage:'Penyimpanan · Backup','archive-trash':'Arsip · Sampah',finance:'Keuangan'})[mode];
  const periodLabel=card.querySelector('[data-v226-chart-range]');if(periodLabel)periodLabel.textContent=range.title;
  const status=card.querySelector('[data-v226-chart-status]');
  if(status) {
    const stamp=data?.savedAt?formatDate(data.savedAt,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'';
    if(state.v226ChartLoading){
      status.textContent=data?.savedAt?`Memperbarui data cloud · menampilkan snapshot ${stamp}.`:'Mengambil data grafik dari Supabase...';
      status.title='Dashboard tetap dapat digunakan saat sumber data sedang dibaca.';
    }else if(state.v226ChartOffline){
      status.textContent=`Offline · snapshot cloud terakhir${stamp?` ${stamp}`:''}. Perubahan lokal menunggu sinkronisasi.`;
    }else if(data?.failedSources?.length){
      const failed=data.failedSources.map(name=>V226_CHART_SOURCE_META[name]?.label||name).join(', ');
      const preserved=data.preservedSeries?.length?` Seri terkait memakai snapshot terakhir.`:'';
      status.textContent=`Sebagian sumber gagal dibaca: ${failed}.${preserved}${stamp?` Snapshot ${stamp}.`:''}`;
      status.title=data.failedSources.map(name=>`${V226_CHART_SOURCE_META[name]?.label||name}: ${data.sourceStatus?.[name]?.error||'Gagal dibaca'}`).join('\n');
    }else if(!data){
      status.textContent='Belum ada snapshot grafik cloud.';
      status.title='Data grafik akan ditampilkan setelah sumber cloud berhasil dibaca.';
    }else{
      const sourceLabels=Object.entries(data?.sourceStatus||{}).filter(([,item])=>item?.ok).map(([,item])=>`${item.label} ${item.count}`).join(' · ');
      status.textContent=`Data Supabase tersinkron${stamp?` · ${stamp}`:''}${sourceLabels?` · ${sourceLabels}`:''}`;
      status.title='Jumlah baris cloud yang berhasil dibaca untuk tiap sumber grafik.';
    }
    status.classList.toggle('is-offline',Boolean(state.v226ChartOffline||data?.failedSources?.length));
    status.classList.toggle('is-loading',Boolean(state.v226ChartLoading));
  }
  const chartHost=card.querySelector('[data-v226-chart-canvas]');
  const legendHost=card.querySelector('[data-v226-chart-legend]');
  const summaryHost=card.querySelector('[data-v226-chart-summary]');
  if(!data?.series) {
    if(chartHost)chartHost.innerHTML=`<div class="v226-chart-empty"><span>${iconMarkup('chart')}</span><b>${state.v226ChartOffline?'Belum ada snapshot grafik di perangkat ini':state.v226ChartLoading?'Membaca aktivitas cloud...':'Belum ada data grafik'}</b><small>${state.v226ChartOffline?'Hubungkan ke internet dan buka Dashboard untuk mengambil data cloud pertama kali.':state.v226ChartLoading?'Ringkasan Dashboard tetap bisa digunakan. Grafik muncul setelah pembacaan selesai.':'Aktivitas akan muncul setelah data tersinkron ke cloud.'}</small></div>`;
    if(legendHost)legendHost.innerHTML='';if(summaryHost)summaryHost.innerHTML='';
    return;
  }
  const series=v226MakeChartSeries(data,range,mode);
  if(chartHost)chartHost.innerHTML=v226RenderSvgChart(series,range.buckets,mode);
  if(legendHost)legendHost.innerHTML=series.map(item=>{
    const total=item.total??item.values.reduce((a,b)=>a+b,0);
    const format=item.axisFormat==='index'?'index':item.format;
    const formatted=format==='index'?'Indeks tren':v226FormatMetric(total,format,true);
    return `<button type="button" class="v226-chart-legend-item ${mode==='overview'?'is-clickable':''}" ${mode==='overview'?`data-v226-chart-group="${escapeHTML(item.key)}"`:''}><i style="--v226-chart-color:${item.color}"></i><span>${escapeHTML(item.label)}</span><b>${escapeHTML(formatted)}</b>${mode==='overview'?`<span class="v226-legend-arrow">›</span>`:''}</button>`;
  }).join('');
  const totals=series.map(item=>{
    const raw=mode==='overview'?item.total:item.total;
    const format=item.format||'count';
    return `<div class="v226-chart-summary-chip"><small>${escapeHTML(item.label)}</small><b>${escapeHTML(v226FormatMetric(raw,format,true))}</b></div>`;
  }).join('');
  if(summaryHost)summaryHost.innerHTML=totals;
}
function v226DashboardChartMarkup() {
  const modes=[['overview','Ringkasan · 5 garis'],['media','Foto · Video · Enkripsi'],['notes','Catatan'],['storage','Penyimpanan · Backup'],['archive-trash','Arsip · Sampah'],['finance','Keuangan']];
  return `<section class="v226-dashboard-analytics glass-panel" id="v226DashboardAnalytics">
    <div class="v226-chart-head"><div class="v226-chart-heading"><span class="eyebrow"><i class="live-dot"></i> CLOUD ACTIVITY INTELLIGENCE</span><h2 data-v226-chart-title>Ringkasan aktivitas</h2><p data-v226-chart-subtitle>Lima kelompok aktivitas Cloud-in dalam satu tampilan.</p></div><label class="v226-chart-mode-wrap"><span>Detail grafik</span><select id="v226ChartMode" aria-label="Pilih kelompok grafik">${modes.map(([value,label])=>`<option value="${value}" ${state.v226ChartMode===value?'selected':''}>${label}</option>`).join('')}</select><small data-v226-chart-selection aria-live="polite">Ringkasan · 5 garis</small></label></div>
    <div class="v226-chart-toolbar"><div class="v226-period-tabs" role="group" aria-label="Periode grafik">${[['day','Hari'],['week','Minggu'],['month','Bulan'],['year','Tahun']].map(([value,label])=>`<button type="button" data-v226-period="${value}" class="${state.v226ChartPeriod===value?'is-active':''}">${label}</button>`).join('')}</div><div class="v226-chart-date-nav"><button type="button" data-v226-chart-shift="-1" aria-label="Periode sebelumnya">‹</button><span data-v226-chart-range></span><button type="button" data-v226-chart-shift="1" aria-label="Periode berikutnya">›</button><input id="v226ChartDate" type="date" aria-label="Pilih tanggal acuan grafik" value="${escapeHTML(state.v226ChartAnchor)}"></div></div>
    <div class="v226-chart-summary" data-v226-chart-summary></div>
    <div class="v226-chart-canvas" data-v226-chart-canvas><div class="v226-chart-empty"><span>${iconMarkup('chart')}</span><b>Menyiapkan grafik...</b><small>Mengambil data cloud yang sudah tersinkron.</small></div></div>
    <div class="v226-chart-legend" data-v226-chart-legend></div>
    <div class="v226-chart-foot"><span data-v226-chart-status>Memuat status sinkronisasi...</span><span>Asia/Jakarta · Kalender Minggu–Sabtu · Grafik gabungan memakai indeks tren 0–100</span></div>
  </section>`;
}
function v226RenderDashboardHero() {
  const name=escapeHTML((state.user?.email||'Admin').split('@')[0].replace(/[._-]+/g,' '));
  const now=new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date());
  return `<section class="v226-dashboard-hero glass-panel"><div class="v226-hero-orbit v226-orbit-one"></div><div class="v226-hero-orbit v226-orbit-two"></div><div class="v226-hero-copy"><span class="eyebrow"><i class="live-dot"></i> YOUR DIGITAL ECOSYSTEM</span><h1>Selamat datang, <em>${name}.</em></h1><p>Semua kenangan, catatan, dan aktivitas digitalmu terhubung dalam satu ruang.</p><small>${escapeHTML(now)}</small></div><div class="v226-hero-visual" aria-hidden="true"><span class="v226-hero-ring"></span><span class="v226-hero-core">${iconMarkup('cloud')}</span><i class="v226-hero-node node-a"></i><i class="v226-hero-node node-b"></i><i class="v226-hero-node node-c"></i></div></section>`;
}
function v226ScheduleChartRefresh() {
  if(!state.user || !navigator.onLine || state.activeView!=='dashboard')return;
  clearTimeout(state.v226ChartRefreshTimer);
  state.v226ChartRefreshTimer=window.setTimeout(()=>void v226LoadChartData(),650);
}

/* A fresh workspace entry owns a new history epoch. The route is restored only on a recent refresh. */
const v226EnterWorkspaceBase=enterWorkspace;
enterWorkspace=async function(user) {
  const now=Date.now();
  const decision=v226ResolveWorkspaceRoot(localStorage.getItem('cloudin-last-active-at'),now,localStorage.getItem('cloudin-force-dashboard')==='1',localStorage.getItem('cloudin-last-view'));
  const rootView=decision.view;
  state._v226NavigationReset=true;
  state.v226NavigationEpoch=v226NewNavigationEpoch();
  state.v221NavDepth=0;
  state.v226LoggedOutRootSet=false;
  state.activeView=rootView;
  v226ResetNestedNavigationState();
  v226StoreNavigationRoot();
  localStorage.setItem('cloudin-last-view',rootView);
  localStorage.removeItem('cloudin-force-dashboard');
  localStorage.setItem('cloudin-last-active-at',String(now));
  try {
    await v226EnterWorkspaceBase(user);
    if(state.activeView!==rootView)switchView(rootView,true);
  } finally {
    state._v226NavigationReset=false;
    v226StoreNavigationRoot();
  }
  if(state.activeView==='dashboard')void v226LoadChartData();
};
const v226ShowLoginBase=showLogin;
showLogin=function(...args){
  if(!state.user){
    localStorage.setItem('cloudin-last-view','dashboard');
    localStorage.removeItem('cloudin-last-active-at');
    localStorage.setItem('cloudin-force-dashboard','1');
    if(!state.v226LoggedOutRootSet){
      state.v226LoggedOutRootSet=true;
      v226StartFreshNavigationRoot('dashboard',false);
    }
  }
  return v226ShowLoginBase(...args);
};
const v226LogoutBase=logout;
logout=async function(...args) {
  await v226LogoutBase(...args);
  if(!state.user) {
    localStorage.setItem('cloudin-last-view','dashboard');
    localStorage.removeItem('cloudin-last-active-at');
    localStorage.setItem('cloudin-force-dashboard','1');
    if(!state.v226LoggedOutRootSet){state.v226LoggedOutRootSet=true;v226StartFreshNavigationRoot('dashboard',false);}
  }
};
const v226SwitchViewBase=switchView;
switchView=function(view,load=true) {
  const result=v226SwitchViewBase(view,load);
  if(state.user && (viewTitles[view] || ['dashboard','finance','assistant','settings','storage'].includes(view))) {
    try { localStorage.setItem('cloudin-last-view',view); } catch {}
  }
  if(view==='dashboard')v226ScheduleChartRefresh();
  return result;
};
function v226MarkActivity() {
  if(!state.user)return;
  const now=Date.now();
  if(now-(state.v226LastActivityWrite||0)<4000)return;
  state.v226LastActivityWrite=now;
  try { localStorage.setItem('cloudin-last-active-at',String(now)); } catch {}
}
function v226CheckIdleExpiry() {
  if(!state.user)return;
  const now=Date.now();
  const last=localStorage.getItem('cloudin-last-active-at');
  if(v226ShouldRestorePreviousView(last,now,false))return;
  localStorage.setItem('cloudin-last-view','dashboard');
  localStorage.setItem('cloudin-last-active-at',String(now));
  v226StartFreshNavigationRoot('dashboard',true);
  v226StoreNavigationRoot();
  if(state.activeView==='dashboard')void v226LoadChartData();
}
['pointerdown','pointermove','keydown','touchstart','click','input','change','wheel','scroll'].forEach(type=>document.addEventListener(type,v226MarkActivity,{capture:true,passive:['touchstart','wheel','scroll','pointermove'].includes(type)}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')v226CheckIdleExpiry();});
window.addEventListener('pageshow',()=>v226CheckIdleExpiry());

/* Dashboard presentation keeps the existing Cloud-in cards, but adds the futuristic hero and chart layer. */
const v226RenderDashboardBase=renderDashboardV190;
renderDashboardV190=function() {
  v226RenderDashboardBase();
  const root=$('#dashboardContent');if(!root)return;
  root.querySelector('.dashboard-hero')?.remove();
  root.insertAdjacentHTML('afterbegin',`${v226RenderDashboardHero()}${v226DashboardChartMarkup()}`);
  hydrateIcons(root);
  v226RenderDashboardChart();
  if(navigator.onLine)void v226LoadChartData();
  else {state.v226ChartData=v226ReadChartCache(state.user?.id);state.v226ChartOffline=true;v226RenderDashboardChart();}
};

/* Status transitions are recorded as metadata only. Private Vault payloads/names never enter chart logs. */
async function v226LogChartStatus(entityType,ids,status) {
  if(!state.user || !state.supabase || !navigator.onLine || !ids?.length)return;
  const rows=[...new Set(ids.filter(Boolean))].map(id=>({owner_id:state.user.id,action:'chart.status',entity_type:entityType,entity_id:String(id),summary:`Status ${entityType} diperbarui`,metadata:{status,chartVersion:1}}));
  for(let offset=0;offset<rows.length;offset+=100) {
    const {error}=await state.supabase.from('cloudin_activity_logs').insert(rows.slice(offset,offset+100));
    if(error){console.warn('Dashboard status history:',error.message);return;}
  }
  v226ScheduleChartRefresh();
}
const v226TransferMediaToVaultBase=transferMediaToVault;
transferMediaToVault=async function(item,...args) {
  const result=await v226TransferMediaToVaultBase(item,...args);
  if(result && item?.is_encrypted) await v226LogChartStatus('media',[item.id],'encrypted');
  return result;
};

function v226HasOwn(object,key){return Object.prototype.hasOwnProperty.call(object||{},key);}
function v226ResolveMediaStatus(changes,previous={}){
  if(v226HasOwn(changes,'deleted_at') && changes.deleted_at) return 'trash';
  const archived=v226HasOwn(changes,'is_archived')?Boolean(changes.is_archived):Boolean(previous.is_archived);
  const deleted=v226HasOwn(changes,'deleted_at')?Boolean(changes.deleted_at):Boolean(previous.deleted_at);
  if(deleted) return 'trash';
  if(v226HasOwn(changes,'is_archived') || v226HasOwn(changes,'deleted_at')) return archived?'archive':'active';
  return null;
}
async function v226CaptureOutboxMediaStatuses(ops,ownerId){
  const statusOps=(ops||[]).filter(op=>['media.update','media.bulk-state','album.state'].includes(op.type));
  if(!statusOps.length || !state.supabase || !navigator.onLine) return {rows:new Map(),ops:statusOps};
  const ids=new Set(),albumIds=new Set();
  for(const op of statusOps){
    const changes=op.type==='album.state'?op.payload?.changes:op.payload?.changes;
    if(!v226HasOwn(changes,'is_archived')&&!v226HasOwn(changes,'deleted_at')) continue;
    if(op.type==='media.update'&&op.payload?.id) ids.add(op.payload.id);
    if(op.type==='media.bulk-state') for(const id of op.payload?.ids||[]) if(id) ids.add(id);
    if(op.type==='album.state'&&op.payload?.id) albumIds.add(op.payload.id);
  }
  const snapshots=[];
  if(ids.size){
    for(const chunk of [...ids].reduce((all,id,index)=>{if(index%400===0)all.push([]);all[all.length-1].push(id);return all;},[])){
      const rows=await fetchAllCloudRows(()=>state.supabase.from('photos').select('id,album_id,is_archived,deleted_at').eq('owner_id',ownerId).in('id',chunk),500,'id');
      snapshots.push(...rows);
    }
  }
  for(const albumId of albumIds){
    const rows=await fetchAllCloudRows(()=>state.supabase.from('photos').select('id,album_id,is_archived,deleted_at').eq('owner_id',ownerId).eq('album_id',albumId),500,'id');
    snapshots.push(...rows);
  }
  return {rows:new Map(snapshots.map(row=>[row.id,{...row}])),ops:statusOps};
}
async function v226RecordSyncedOutboxStatuses(snapshot,successfulIds){
  if(!snapshot?.rows?.size || !successfulIds?.size) return;
  const current=new Map(snapshot.rows),events=[];
  for(const op of snapshot.ops){
    if(!successfulIds.has(op.id)) continue;
    const changes=op.payload?.changes||{};
    if(!v226HasOwn(changes,'is_archived')&&!v226HasOwn(changes,'deleted_at')) continue;
    let affected=[];
    if(op.type==='media.update') affected=op.payload?.id?[op.payload.id]:[];
    else if(op.type==='media.bulk-state') affected=op.payload?.ids||[];
    else if(op.type==='album.state') affected=[...current.values()].filter(row=>row.album_id===op.payload?.id).map(row=>row.id);
    const changedByStatus=new Map();
    for(const id of affected){
      const previous=current.get(id);if(!previous)continue;
      const next=v226ResolveMediaStatus(changes,previous);if(!next)continue;
      const previousStatus=previous.deleted_at?'trash':previous.is_archived?'archive':'active';
      if(previousStatus!==next){if(!changedByStatus.has(next))changedByStatus.set(next,[]);changedByStatus.get(next).push(id);}
      if(v226HasOwn(changes,'deleted_at')) previous.deleted_at=changes.deleted_at;
      if(v226HasOwn(changes,'is_archived')) previous.is_archived=Boolean(changes.is_archived);
    }
    for(const [status,ids] of changedByStatus) events.push({status,ids});
  }
  for(const event of events) await v226LogChartStatus('media',event.ids,event.status);
}
const v226SaveEditorBase=saveEditorContent;
saveEditorContent=async function(...args){const result=await v226SaveEditorBase(...args);if(result!==false&&navigator.onLine)v226ScheduleChartRefresh();return result;};
const v226ArchiveNoteBase=archiveCurrentNote;
archiveCurrentNote=async function(...args){const id=state.editor?.id;await v226ArchiveNoteBase(...args);const row=state.notes.find(item=>item.id===id);if(row?.is_archived&&!row.deleted_at)await v226LogChartStatus('note',[id],'archive');};
const v226UnarchiveNoteBase=unarchiveCurrentNote;
unarchiveCurrentNote=async function(...args){const id=state.editor?.id;await v226UnarchiveNoteBase(...args);const row=state.notes.find(item=>item.id===id);if(row&&!row.is_archived&&!row.deleted_at)await v226LogChartStatus('note',[id],'active');};
const v226TrashNoteBase=trashCurrentNote;
trashCurrentNote=async function(...args){const id=state.editor?.id,wasTrash=Boolean(state.editor?.deleted_at);await v226TrashNoteBase(...args);const row=state.notes.find(item=>item.id===id);if(!wasTrash&&row?.deleted_at)await v226LogChartStatus('note',[id],'trash');};
const v226RestoreNoteBase=restoreCurrentNote;
restoreCurrentNote=async function(...args){const id=state.editor?.id;await v226RestoreNoteBase(...args);const row=state.notes.find(item=>item.id===id);if(row&&!row.deleted_at&&!row.is_archived)await v226LogChartStatus('note',[id],'active');};
const v226ArchiveMediaBase=archiveMedia;
archiveMedia=async function(id,...args){await v226ArchiveMediaBase(id,...args);const row=state.allMedia?.find(item=>item.id===id);if(row?.is_archived&&!row.deleted_at)await v226LogChartStatus('media',[id],'archive');};
const v226TrashMediaBase=trashMedia;
trashMedia=async function(id,...args){await v226TrashMediaBase(id,...args);const row=state.allMedia?.find(item=>item.id===id);if(row?.deleted_at)await v226LogChartStatus('media',[id],'trash');};
const v226RestoreMediaBase=restoreMedia;
restoreMedia=async function(id,...args){await v226RestoreMediaBase(id,...args);const row=state.allMedia?.find(item=>item.id===id);if(row&&!row.deleted_at&&!row.is_archived)await v226LogChartStatus('media',[id],'active');};
const v226UpdateAlbumStateBase=updateAlbumState;
updateAlbumState=async function(id,changes,message){const mediaIds=(state.allMedia||[]).filter(item=>item.album_id===id).map(item=>item.id);await v226UpdateAlbumStateBase(id,changes,message);let status=null;if(changes?.deleted_at)status='trash';else if(changes?.deleted_at===null)status='active';else if(changes?.is_archived===true)status='archive';else if(changes?.is_archived===false)status='active';if(status)await v226LogChartStatus('media',mediaIds,status);};
const v226ArchiveDayBase=archiveDay;
archiveDay=async function(dayKey,...args){const ids=(state.allMedia||[]).filter(item=>item.day_key===dayKey&&!item.deleted_at&&(!state.currentAlbum?.id||item.album_id===state.currentAlbum.id)&&(!state.dayPinnedOnly||item.is_pinned)).map(item=>item.id);await v226ArchiveDayBase(dayKey,...args);const changed=(state.allMedia||[]).filter(item=>ids.includes(item.id)&&item.is_archived&&!item.deleted_at).map(item=>item.id);await v226LogChartStatus('media',changed,'archive');};
const v226TrashDayBase=trashDay;
trashDay=async function(dayKey,...args){const ids=(state.allMedia||[]).filter(item=>item.day_key===dayKey&&!item.deleted_at&&(!state.currentAlbum?.id||item.album_id===state.currentAlbum.id)&&(!state.dayPinnedOnly||item.is_pinned)).map(item=>item.id);await v226TrashDayBase(dayKey,...args);const changed=(state.allMedia||[]).filter(item=>ids.includes(item.id)&&item.deleted_at).map(item=>item.id);await v226LogChartStatus('media',changed,'trash');};
const v226BulkActionBase=applyBulkAction;
applyBulkAction=async function(action,...args){
  const selected=[...(state.bulkSelection?.values?.()||[])];
  const mediaIds=new Set(),noteIds=new Set();
  for(const item of selected){
    if(item.kind==='note')noteIds.add(item.id);
    else if(item.kind==='media')mediaIds.add(item.id);
    else if(item.kind==='day')for(const row of state.allMedia||[])if(row.day_key===item.id&&!row.is_encrypted)mediaIds.add(row.id);
    else if(item.kind==='album')for(const row of state.allMedia||[])if(row.album_id===item.id&&!row.is_encrypted)mediaIds.add(row.id);
  }
  await v226BulkActionBase(action,...args);
  if(state.bulkMode===false && !state.bulkSelection?.size && ['archive','trash','restore'].includes(action)) {
    const status=action==='archive'?'archive':action==='trash'?'trash':'active';
    await Promise.all([v226LogChartStatus('note',[...noteIds],status),v226LogChartStatus('media',[...mediaIds],status)]);
  }
};
const v226SearchBulkBase=v22SearchBulk;
v22SearchBulk=async function(action,...args){
  const selected=[...(state.v22SearchSelected||new Set())].map(key=>{const index=key.indexOf(':');return {kind:key.slice(0,index),id:key.slice(index+1)};});
  await v226SearchBulkBase(action,...args);
  const status=action==='archive'?'archive':'trash';
  await Promise.all([v226LogChartStatus('note',selected.filter(item=>item.kind==='notes').map(item=>item.id),status),v226LogChartStatus('media',selected.filter(item=>item.kind==='media').map(item=>item.id),status)]);
};

/* Refresh the chart after the outbox has completed; pending local rows are never used as a chart source. */
const v226SyncOutboxBase=v22SyncOutbox;
v22SyncOutbox=async function(...args){
  if(!state.user||!state.supabase||!navigator.onLine||state.v22OfflineSyncBusy){await v226SyncOutboxBase(...args);return;}
  const ownerId=state.user.id;
  let beforeOps=[],snapshot={rows:new Map(),ops:[]};
  try{
    beforeOps=(await v20IdbGetAll('ops')).filter(op=>op.owner_id===ownerId).sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
    snapshot=await v226CaptureOutboxMediaStatuses(beforeOps,ownerId);
  }catch(error){console.warn('Dashboard sync status snapshot:',error);}
  await v226SyncOutboxBase(...args);
  if(state.user?.id!==ownerId)return;
  try{
    const afterOps=new Set((await v20IdbGetAll('ops')).filter(op=>op.owner_id===ownerId).map(op=>op.id));
    const successfulIds=new Set(beforeOps.filter(op=>!afterOps.has(op.id)).map(op=>op.id));
    await v226RecordSyncedOutboxStatuses(snapshot,successfulIds);
    if(navigator.onLine)await v226LoadChartData();
  }catch(error){console.warn('Dashboard chart after media sync:',error);}
};
const v226SyncNotesBase=v20SyncOfflineNotes;
v20SyncOfflineNotes=async function(...args){
  const ownerId=state.user?.id;
  let beforeQueue=[],beforeRows=new Map();
  if(ownerId&&state.supabase&&navigator.onLine){
    try{
      beforeQueue=(await v20IdbGetAll('queue')).filter(entry=>(entry.note?.owner_id||entry.owner_id)===ownerId);
      const ids=[...new Set(beforeQueue.map(entry=>entry.note?.id).filter(Boolean))];
      if(ids.length){
        const rows=[];
        for(const chunk of ids.reduce((all,id,index)=>{if(index%400===0)all.push([]);all[all.length-1].push(id);return all;},[])) rows.push(...await fetchAllCloudRows(()=>state.supabase.from('notes').select('id,is_archived,deleted_at').eq('owner_id',ownerId).in('id',chunk),500,'id'));
        beforeRows=new Map(rows.map(row=>[row.id,row]));
      }
    }catch(error){console.warn('Dashboard note sync snapshot:',error);}
  }
  await v226SyncNotesBase(...args);
  if(ownerId&&state.user?.id===ownerId&&navigator.onLine){
    try{
      const remaining=new Set((await v20IdbGetAll('queue')).filter(entry=>(entry.note?.owner_id||entry.owner_id)===ownerId).map(entry=>entry.note?.id||entry.id));
      const byStatus=new Map();
      for(const entry of beforeQueue){
        const note=entry.note;if(!note||remaining.has(note.id))continue;
        const previous=beforeRows.get(note.id);if(!previous)continue;
        const before=previous.deleted_at?'trash':previous.is_archived?'archive':'active';
        const after=note.deleted_at?'trash':note.is_archived?'archive':'active';
        if(before===after)continue;
        if(!byStatus.has(after))byStatus.set(after,[]);byStatus.get(after).push(note.id);
      }
      for(const [status,ids] of byStatus)await v226LogChartStatus('note',ids,status);
      await v226LoadChartData();
    }catch(error){console.warn('Dashboard chart after note sync:',error);}
  }
};
const v226DeleteAllBase=deleteAllCloudData;
deleteAllCloudData=async function(...args){
  await v226DeleteAllBase(...args);
  if(state.user) {
    localStorage.setItem('cloudin-last-view',state.activeView||'settings');
    localStorage.setItem('cloudin-last-active-at',String(Date.now()));
    if(navigator.onLine)await v226LoadChartData();
  }
};

/* Chart controls: all use the same Asia/Jakarta calendar range and do not touch local pending queues. */
document.addEventListener('click',event=>{
  const period=event.target.closest('[data-v226-period]');
  if(period){event.preventDefault();event.stopImmediatePropagation();const value=period.dataset.v226Period;if(V226_CHART_PERIODS.has(value)){state.v226ChartPeriod=value;localStorage.setItem('cloudin-chart-period-v300',value);if(state.user?.id)localStorage.setItem(`cloudin-chart-anchor-v300:${state.user.id}`,state.v226ChartAnchor);v226RenderDashboardChart();}return;}
  const group=event.target.closest('[data-v226-chart-group]');
  if(group){event.preventDefault();event.stopImmediatePropagation();v226SetChartMode(group.dataset.v226ChartGroup);return;}
  const shift=event.target.closest('[data-v226-chart-shift]');
  if(shift){event.preventDefault();event.stopImmediatePropagation();state.v226ChartAnchor=v226ShiftDateKey(state.v226ChartAnchor,state.v226ChartPeriod,Number(shift.dataset.v226ChartShift)||0);if(state.user?.id)localStorage.setItem(`cloudin-chart-anchor-v300:${state.user.id}`,state.v226ChartAnchor);v226RenderDashboardChart();return;}
},true);
document.addEventListener('change',event=>{
  if(event.target?.id==='v226ChartMode'){v226SetChartMode(event.target.value);}
  if(event.target?.id==='v226ChartDate' && /^\d{4}-\d{2}-\d{2}$/.test(event.target.value)){state.v226ChartAnchor=event.target.value;if(state.user?.id)localStorage.setItem(`cloudin-chart-anchor-v300:${state.user.id}`,state.v226ChartAnchor);v226RenderDashboardChart();}
},true);
document.addEventListener('keydown',event=>{
  const group=event.target.closest?.('[data-v226-chart-group]');
  if(group&&(event.key==='Enter'||event.key===' ')){event.preventDefault();event.stopImmediatePropagation();v226SetChartMode(group.dataset.v226ChartGroup);}
},true);

/* Refresh when modules are reloaded on Dashboard, and after a browser reconnect. */
for(const [name,base] of [['loadNotes',loadNotes],['loadAllMedia',loadAllMedia],['refreshStorageStats',refreshStorageStats],['loadFinanceData',loadFinanceData]]) {
  const wrapped=async function(...args){const result=await base(...args);v226ScheduleChartRefresh();return result;};
  if(name==='loadNotes')loadNotes=wrapped;
  else if(name==='loadAllMedia')loadAllMedia=wrapped;
  else if(name==='refreshStorageStats')refreshStorageStats=wrapped;
  else if(name==='loadFinanceData')loadFinanceData=wrapped;
}
window.addEventListener('offline',()=>{if(!state.user)return;state.v226ChartData=v226ReadChartCache(state.user.id);state.v226ChartOffline=true;state.v226ChartConnectionIssue=false;if(state.activeView==='dashboard')v226RenderDashboardChart();});
window.addEventListener('online',()=>{if(state.user){state.v226ChartConnectionIssue=false;window.setTimeout(()=>void v226LoadChartData(),1200);}});

/* ============================== CLOUD-IN v2.2.10 ==============================
   The workspace shell and selected route must render immediately. Cloud hydration
   runs as bounded background work so one slow Supabase request cannot hold the app.
============================================================================= */
function v229RunWorkspaceTask(name, task, timeoutMs=12000) {
  let timer=null;
  const work=Promise.resolve().then(task).then(
    value=>({name,ok:true,value}),
    error=>({name,ok:false,error})
  );
  const deadline=new Promise(resolve=>{
    timer=window.setTimeout(()=>resolve({name,ok:false,timedOut:true,error:new Error(`${name} melewati batas waktu ${Math.round(timeoutMs/1000)} detik.`)}),timeoutMs);
  });
  return Promise.race([work,deadline]).then(result=>{
    if(timer!==null)window.clearTimeout(timer);
    if(!result.ok)console.warn(`Cloud-in workspace hydration · ${name}:`,result.error?.message||result.error);
    return result;
  });
}
function v229RunChartSource(name, load, timeoutMs=12000) {
  const controller=typeof AbortController==='function'?new AbortController():null;
  let timer=null;
  const work=Promise.resolve().then(()=>load(controller?.signal||null));
  const deadline=new Promise((resolve,reject)=>{
    timer=window.setTimeout(()=>{
      const error=new Error(`${V226_CHART_SOURCE_META[name]?.label||name} tidak merespons dalam ${Math.round(timeoutMs/1000)} detik.`);
      try{controller?.abort(error);}catch{try{controller?.abort();}catch{}}
      reject(error);
    },timeoutMs);
  });
  return Promise.race([work,deadline]).finally(()=>{if(timer!==null)window.clearTimeout(timer);});
}
async function v229HydrateWorkspace(userId, sequence) {
  const stillCurrent=()=>state.user?.id===userId&&state.v229HydrationSequence===sequence;
  if(!stillCurrent())return;

  // Default albums and the first data reads are independent of the visible shell.
  const phaseOne=await Promise.all([
    v229RunWorkspaceTask('Album default',()=>ensureDefaultAlbums(),8000),
    v229RunWorkspaceTask('Catatan',()=>loadNotes(),14000),
    v229RunWorkspaceTask('Foto dan video',()=>loadAllMedia(),14000),
    v229RunWorkspaceTask('Daftar album',()=>loadAlbums(),14000),
    v229RunWorkspaceTask('Pengaturan Vault',()=>loadVaultSettings(),10000),
    v229RunWorkspaceTask('Pendaftaran perangkat',()=>v20RegisterDevice(),9000)
  ]);
  if(!stillCurrent())return;

  // Ensure albums created during the initial pass are visible even if the two reads raced.
  const defaultAlbums=phaseOne.find(item=>item.name==='Album default');
  if(defaultAlbums?.ok){
    await v229RunWorkspaceTask('Penyegaran daftar album',()=>loadAlbums(),9000);
    if(!stillCurrent())return;
  }

  const phaseTwo=await Promise.all([
    v229RunWorkspaceTask('Kalender galeri',()=>loadPhotoDays(),14000),
    v229RunWorkspaceTask('Statistik penyimpanan',()=>refreshStorageStats(),14000),
    v229RunWorkspaceTask('Pemeliharaan Sampah',()=>purgeExpiredTrashClient(),12000)
  ]);
  if(!stillCurrent())return;

  const cacheResult=await v229RunWorkspaceTask('Cache Catatan offline',()=>v20CacheNotes(state.notes||[]),7000);
  if(!stillCurrent())return;

  let syncResult={name:'Sinkronisasi Catatan offline',ok:true,skipped:true};
  if(navigator.onLine)syncResult=await v229RunWorkspaceTask('Sinkronisasi Catatan offline',()=>v20SyncOfflineNotes(),15000);
  if(!stillCurrent())return;

  const pendingMedia=await v229RunWorkspaceTask('Antrean media lokal',()=>v22HydratePendingMedia(),9000);
  if(!stillCurrent())return;

  const allResults=[...phaseOne,...phaseTwo,cacheResult,syncResult,pendingMedia];
  const failed=allResults.filter(item=>!item.ok);
  state.v229WorkspaceDiagnostics={ownerId:userId,finishedAt:new Date().toISOString(),failed:failed.map(item=>({name:item.name,message:String(item.error?.message||item.error||'Gagal')}))};
  state.v229WorkspaceHydrationPending=false;

  // Dashboard cards are refreshed after data arrives, but the route is never reset here.
  if(state.activeView==='dashboard')renderDashboardV190();
  if(state.activeView==='gallery')renderGallery();
  if(failed.length)console.warn(`Cloud-in opened successfully; ${failed.length} background task(s) need retry.`,state.v229WorkspaceDiagnostics);
}

const v229ShowLoginBase=showLogin;
showLogin=function(...args){
  if(!state.user){
    state.v229HydrationSequence=(state.v229HydrationSequence||0)+1;
    state.v229WorkspaceHydrationPending=false;
    state.v226ChartLoading=false;
  }
  return v229ShowLoginBase(...args);
};
const v229LogoutBase=logout;
logout=async function(...args){
  const result=await v229LogoutBase(...args);
  if(!state.user){
    state.v229HydrationSequence=(state.v229HydrationSequence||0)+1;
    state.v229WorkspaceHydrationPending=false;
  }
  return result;
};

// Override the older serial startup wrapper: establish the navigation root, render it,
// then start all non-visual cloud work without awaiting it.
enterWorkspace=async function(user){
  if(!user?.id)throw new Error('Sesi akun tidak valid. Silakan login kembali.');
  const now=Date.now();
  const decision=v226ResolveWorkspaceRoot(
    localStorage.getItem('cloudin-last-active-at'),
    now,
    localStorage.getItem('cloudin-force-dashboard')==='1',
    localStorage.getItem('cloudin-last-view')
  );
  const rootView=decision.view;
  const sequence=(state.v229HydrationSequence||0)+1;
  state.v229HydrationSequence=sequence;
  state.v229WorkspaceHydrationPending=true;
  state.v229ChartReloadQueued=false;
  state.v229WorkspaceDiagnostics=null;

  state._v226NavigationReset=true;
  state.v226NavigationEpoch=v226NewNavigationEpoch();
  state.v221NavDepth=0;
  state.v226LoggedOutRootSet=false;
  state.user=user;
  state.activeView=rootView;
  v226ResetNestedNavigationState();
  state.v226ChartData=v226ReadChartCache(user.id);
  state.v226ChartOffline=!navigator.onLine;
  state.v226ChartMode='overview';

  const email=user.email||'Admin';
  const display=email.includes('@')?email.split('@')[0]:'Admin';
  const name=display.replace(/[._-]+/g,' ').replace(/\b\w/g,char=>char.toUpperCase());
  $('#userName').textContent=name;
  $('#userAvatar').textContent=(name[0]||'A').toUpperCase();
  $('#topAvatar').textContent=(name[0]||'A').toUpperCase();
  $('#storageLabel').textContent='Private';
  $('#loginScreen').classList.add('is-hidden');
  $('#appShell').classList.remove('is-hidden');
  applyDeviceMode(state.deviceMode);

  localStorage.setItem('cloudin-last-view',rootView);
  localStorage.removeItem('cloudin-force-dashboard');
  localStorage.setItem('cloudin-last-active-at',String(now));
  switchView(rootView,true);
  state._v226NavigationReset=false;
  v226StoreNavigationRoot();

  // This promise is intentionally detached from the login/boot critical path.
  state.v229WorkspaceHydration=Promise.resolve().then(()=>v229HydrateWorkspace(user.id,sequence)).catch(error=>{
    if(state.user?.id!==user.id||state.v229HydrationSequence!==sequence)return;
    state.v229WorkspaceHydrationPending=false;
    state.v229WorkspaceDiagnostics={ownerId:user.id,finishedAt:new Date().toISOString(),failed:[{name:'Inisialisasi cloud',message:String(error?.message||error)}]};
    console.error('Cloud-in background workspace hydration:',error);
  });
  return true;
};

// Show the last cloud snapshot immediately while fresh chart sources are fetched.
const v229RenderDashboardBase=renderDashboardV190;
renderDashboardV190=function(...args){
  if(state.user&&!state.v226ChartData)state.v226ChartData=v226ReadChartCache(state.user.id);
  state.v226ChartOffline=!navigator.onLine;
  return v229RenderDashboardBase(...args);
};

// Deduplicate chart refreshes triggered by the Dashboard plus the several module loaders.
const v229LoadChartDataBase=v226LoadChartData;
v226LoadChartData=function(...args){
  if(state.v229ChartLoadPromise){if(!state.v229WorkspaceHydrationPending)state.v229ChartReloadQueued=true;return state.v229ChartLoadPromise;}
  const work=Promise.resolve().then(()=>v229LoadChartDataBase(...args));
  state.v229ChartLoadPromise=work.finally(()=>{
    state.v229ChartLoadPromise=null;
    if(state.v229ChartReloadQueued&&state.user&&navigator.onLine){
      state.v229ChartReloadQueued=false;
      window.setTimeout(()=>void v226LoadChartData(),350);
    }
  });
  return state.v229ChartLoadPromise;
};

/* ============================== CLOUD-IN v3.0.2 ==============================
   Dashboard analytics model v3: five common-scale event-count trends. Storage
   remaining is a separate percentage indicator; it is never added to counts.
============================================================================= */
const V300_CHART_CACHE_VERSION = 4;
const V300_CHART_MODES = new Set(['overview','media','notes','storage','archive-trash','finance']);
const V300_CHART_SOURCE_META = {
  photos: { label: 'Foto & video' },
  notes: { label: 'Catatan' },
  backups: { label: 'Backup' },
  transactions: { label: 'Keuangan' },
  logs: { label: 'Riwayat aktivitas' }
};
const V300_LINE_MARKERS = ['circle','square','diamond','triangle','cross'];
const V300_LINE_DASHES = ['', '7 4', '3 3', '10 4 2 4', '2 4'];

Object.assign(state, {
  v226ChartMode: 'overview',
  v226ChartPeriod: localStorage.getItem('cloudin-chart-period-v300') || 'year',
  v226ChartAnchor: dateKeyFromDate(new Date()),
  v300ChartLoadPromise: null,
  v300ChartSnapshotVersion: 3
});
if (!V226_CHART_PERIODS.has(state.v226ChartPeriod)) state.v226ChartPeriod = 'year';

function v300ChartCacheKey(ownerId) { return `cloudin-dashboard-chart-v300:${ownerId}`; }
v226ReadChartCache = function (ownerId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(v300ChartCacheKey(ownerId)) || 'null');
    return parsed?.schema === V300_CHART_CACHE_VERSION && parsed?.ownerId === ownerId && parsed?.events
      ? parsed : null;
  } catch { return null; }
};
function v300Number(value) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.max(0, Number(value) || 0));
}
function v300EventSum(values) { return (values || []).reduce((total, value) => total + (Number(value) || 0), 0); }
function v300SafeText(value) { return escapeHTML(String(value ?? '')); }
function v300Mode(value) {
  if (value === 'backup') return 'storage';
  return V300_CHART_MODES.has(String(value || '')) ? String(value) : 'overview';
}
function v300GetStoragePercent(data, range) {
  const values = v300AggregateStorage(data?.events?.storage || [], range.buckets, range.period);
  for (let index = values.length - 1; index >= 0; index--) {
    if (Number.isFinite(values[index])) return values[index];
  }
  // Only a cloud-confirmed snapshot belongs in historical charts. Never substitute
  // the current local inventory: it may contain pending offline changes.
  return null;
}
function v300StorageSubtitle(data, range) {
  const snapshots = [...(data?.events?.storage || [])].sort((a, b) => a.key.localeCompare(b.key));
  const finalBucket = range?.buckets?.at(-1);
  const cutoff = !finalBucket ? '' : range.period === 'day' ? finalBucket.key : range.period === 'year' ? `${finalBucket.key}-99` : `${finalBucket.key}T23`;
  const snapshot = snapshots.filter(item => !cutoff || item.key <= cutoff).at(-1);
  if (!snapshot) return 'Belum ada snapshot persentase penyimpanan.';
  const used = snapshot.usedBytes ? humanSize(snapshot.usedBytes) : '—';
  const quota = snapshot.quotaBytes ? humanSize(snapshot.quotaBytes) : '—';
  return `${used} digunakan dari ${quota} kapasitas aplikasi`;
}
function v300SummaryChip(label, value, detail = '') {
  return `<div class="v226-chart-summary-chip v300-summary-chip"><small>${v300SafeText(label)}</small><b>${v300SafeText(value)}</b>${detail ? `<span>${v300SafeText(detail)}</span>` : ''}</div>`;
}
function v300StorageCardMarkup(percent, detail, values, buckets) {
  const clean = Number.isFinite(percent) ? `${percent.toFixed(1).replace('.', ',')}%` : '—';
  const points = (values || []).filter(value => Number.isFinite(value));
  const min = points.length ? Math.min(...points) : 0;
  const max = points.length ? Math.max(...points) : 100;
  const span = Math.max(1, max - min);
  const width = 240, height = 56, pad = 5;
  const coords = (values || []).map((value, index) => {
    if (!Number.isFinite(value)) return null;
    const x = pad + (values.length <= 1 ? (width - pad * 2) / 2 : index / (values.length - 1) * (width - pad * 2));
    const y = height - pad - ((value - min) / span) * (height - pad * 2);
    return [x, y];
  });
  const path = coords.filter(Boolean).map((point, index) => `${index ? 'L' : 'M'} ${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(' ');
  return `<button type="button" class="v300-storage-indicator" data-v226-chart-group="storage" aria-label="Buka detail persentase sisa penyimpanan dan backup">
    <span class="v300-storage-indicator-copy"><small>SISA PENYIMPANAN</small><b>${v300SafeText(clean)}</b><em>${v300SafeText(detail || 'Berdasarkan kapasitas aplikasi')}</em></span>
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Tren sisa penyimpanan"><path d="${path}" fill="none" stroke="${V300_CHART_COLORS.storage}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${coords.filter(Boolean).slice(-1).map(([x,y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${V300_CHART_COLORS.storage}"/>`).join('')}</svg>
    <span class="v300-storage-indicator-action">Detail storage & backup <b>›</b></span>
  </button>`;
}
function v300PlotAxisLabel(value, format) {
  const number = Math.max(0, Number(value) || 0);
  return format === 'percent' ? `${Math.round(number)}%` : v300Number(Math.round(number));
}
function v300Marker(shape, x, y, color, value, label) {
  const zero = Number(value) === 0;
  const fill = zero ? 'none' : color;
  const stroke = color;
  const common = `stroke="${stroke}" stroke-width="2" fill="${fill}" class="v300-chart-point"`;
  const size = zero ? 5 : 3.8;
  let element = '';
  if (shape === 'square') element = `<rect x="${(x-size).toFixed(2)}" y="${(y-size).toFixed(2)}" width="${(size*2).toFixed(2)}" height="${(size*2).toFixed(2)}" rx="1" ${common}/>`;
  else if (shape === 'diamond') element = `<polygon points="${x},${(y-size-1).toFixed(2)} ${(x+size+1).toFixed(2)},${y} ${x},${(y+size+1).toFixed(2)} ${(x-size-1).toFixed(2)},${y}" ${common}/>`;
  else if (shape === 'triangle') element = `<polygon points="${x},${(y-size-1).toFixed(2)} ${(x+size+1).toFixed(2)},${(y+size).toFixed(2)} ${(x-size-1).toFixed(2)},${(y+size).toFixed(2)}" ${common}/>`;
  else if (shape === 'cross') element = `<path d="M ${(x-size).toFixed(2)} ${(y-size).toFixed(2)} L ${(x+size).toFixed(2)} ${(y+size).toFixed(2)} M ${(x+size).toFixed(2)} ${(y-size).toFixed(2)} L ${(x-size).toFixed(2)} ${(y+size).toFixed(2)}" fill="none" stroke="${stroke}" stroke-width="2.7" stroke-linecap="round"/>`;
  else element = `<circle cx="${x}" cy="${y}" r="${size}" ${common}/>`;
  return `<g><title>${v300SafeText(label)}: ${v300SafeText(v300Number(value))}</title>${element}</g>`;
}
function v300RenderSvgPlot(series, buckets, format = 'count', drillable = false) {
  const width = 1000, height = 320, left = 66, right = 22, top = 22, bottom = 52;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const allValues = series.flatMap(item => item.values.filter(value => Number.isFinite(value)).map(Number));
  const maxValue = format === 'percent' ? 100 : Math.max(0, ...allValues);
  const yMax = format === 'percent' ? 100 : v300NiceAxisMax(maxValue);
  const x = index => left + (buckets.length <= 1 ? plotWidth / 2 : index / (buckets.length - 1) * plotWidth);
  const y = value => {
    const numeric = Math.max(0, Number(value) || 0);
    const ratio = format === 'percent' ? numeric / yMax : v300ProjectCount(numeric, yMax);
    return top + plotHeight - ratio * plotHeight;
  };
  let grid = '';
  const tickValues = format === 'percent' ? [0,25,50,75,100] : v300CountTicks(yMax, 5);
  for (const value of tickValues) {
    const yy = y(value);
    grid += `<line x1="${left}" y1="${yy.toFixed(2)}" x2="${width-right}" y2="${yy.toFixed(2)}" class="v226-chart-gridline"/><text x="${left-12}" y="${(yy+4).toFixed(2)}" text-anchor="end" class="v226-chart-y-label">${v300SafeText(v300PlotAxisLabel(value, format))}</text>`;
  }
  let labelIndexes;
  if (buckets.length <= 12) labelIndexes = buckets.map((_, index) => index);
  else labelIndexes = [...new Set([0, Math.round((buckets.length-1)*.2), Math.round((buckets.length-1)*.4), Math.round((buckets.length-1)*.6), Math.round((buckets.length-1)*.8), buckets.length-1])];
  const xLabels = labelIndexes.map(index => `<text x="${x(index).toFixed(2)}" y="${height-16}" text-anchor="middle" class="v226-chart-x-label">${v300SafeText(buckets[index]?.label || '')}</text>`).join('');
  // Draw zero/low-activity series first and active/high-count series last.
  // Identical zero baselines remain truthful but cannot cover active traces.
  const renderSeries = [...series].sort((a, b) => v300EventSum(a.values) - v300EventSum(b.values));
  const paths = renderSeries.map(item => {
    const itemIndex = series.indexOf(item); // stable marker shape follows the series identity
    let path = '', started = false;
    item.values.forEach((value, index) => {
      if (!Number.isFinite(value)) { started = false; return; }
      path += `${started ? ' L' : ' M'} ${x(index).toFixed(2)} ${y(value).toFixed(2)}`;
      started = true;
    });
    const dash = V300_LINE_DASHES[itemIndex % V300_LINE_DASHES.length];
    const line = `<path d="${path}" fill="none" stroke="${item.color}" stroke-width="3.2" stroke-opacity="0.82" stroke-linecap="round" stroke-linejoin="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`;
    const markers = item.values.map((value, index) => Number.isFinite(value)
      ? v300Marker(V300_LINE_MARKERS[itemIndex % V300_LINE_MARKERS.length], x(index), y(value), item.color, value, `${item.label} · ${buckets[index]?.label || ''}`)
      : '').join('');
    const drill = drillable && item.drill ? `data-v226-chart-group="${v300SafeText(item.drill)}" role="button" tabindex="0" aria-label="Buka detail ${v300SafeText(item.label)}"` : '';
    const hitTarget = drillable && item.drill ? `<path d="${path}" fill="none" stroke="transparent" stroke-width="24" pointer-events="stroke"/>` : '';
    return `<g class="v300-chart-series ${drillable ? 'is-drillable' : ''}" ${drill}>${hitTarget}${line}${markers}</g>`;
  }).join('');
  return `<svg class="v226-chart-svg v300-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafik jumlah data Cloud-in dengan satu sumbu angka bersama">${grid}${paths}${xLabels}</svg>`;
}
function v300RenderStoragePlots(result, buckets) {
  return `<div class="v300-split-plots">${result.panels.map((panel, index) => {
    const format = panel.format;
    const plot = v300RenderSvgPlot(panel.series, buckets, format, false);
    const legend = panel.series.map(item => `<span class="v300-panel-legend"><i style="--v300-color:${item.color}"></i>${v300SafeText(item.label)}${format === 'percent' ? ' (%)' : ' · data'}</span>`).join('');
    return `<section class="v300-plot-panel"><header><div><b>${v300SafeText(panel.title)}</b><small>${v300SafeText(panel.subtitle)}</small></div><span class="v300-plot-unit">${format === 'percent' ? 'PERSEN' : 'JUMLAH DATA'}</span></header><div class="v226-chart-canvas v300-detail-canvas">${plot}</div><div class="v300-panel-legend-row">${legend}</div></section>`;
  }).join('')}</div>`;
}
function v300RenderLegend(series, mode) {
  return series.map(item => {
    const value = v300EventSum(item.values);
    const clickable = mode === 'overview';
    const button = clickable ? 'button' : 'div';
    const attrs = clickable ? `type="button" data-v226-chart-group="${v300SafeText(item.drill || item.key)}"` : '';
    return `<${button} class="v226-chart-legend-item ${clickable ? 'is-clickable' : ''} v300-chart-legend-item" ${attrs}><i style="--v226-chart-color:${item.color}"></i><span>${v300SafeText(item.label)}</span><b>${v300SafeText(v300Number(value))} data</b>${clickable ? '<span class="v226-legend-arrow">›</span>' : ''}</${button}>`;
  }).join('');
}
function v300DashboardChartMarkup() {
  const modes = [['overview','Ringkasan · 5 garis'],['media','Foto · Video · Enkripsi'],['notes','Catatan'],['storage','Penyimpanan · Backup'],['archive-trash','Arsip · Sampah'],['finance','Transaksi']];
  return `<section class="v226-dashboard-analytics glass-panel v300-dashboard-analytics" id="v226DashboardAnalytics">
    <div class="v226-chart-head"><div class="v226-chart-heading"><span class="eyebrow"><i class="live-dot"></i> CLOUD ACTIVITY INTELLIGENCE</span><h2 data-v226-chart-title>Ringkasan aktivitas</h2><p data-v226-chart-subtitle>Lima garis hitungan aktivitas dengan satu kalender dan satu sumbu angka.</p></div><label class="v226-chart-mode-wrap"><span>Detail grafik</span><select id="v226ChartMode" aria-label="Pilih kelompok grafik">${modes.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select><small data-v226-chart-selection aria-live="polite">Ringkasan · 5 garis</small></label></div>
    <div class="v226-chart-toolbar"><div class="v226-period-tabs" role="group" aria-label="Periode grafik">${[['day','Hari'],['week','Minggu'],['month','Bulan'],['year','Tahun']].map(([value,label])=>`<button type="button" data-v226-period="${value}" class="${state.v226ChartPeriod===value?'is-active':''}">${label}</button>`).join('')}</div><div class="v226-chart-date-nav"><button type="button" data-v226-chart-shift="-1" aria-label="Periode sebelumnya">‹</button><span data-v226-chart-range></span><button type="button" data-v226-chart-shift="1" aria-label="Periode berikutnya">›</button><input id="v226ChartDate" type="date" aria-label="Pilih tanggal acuan grafik" value="${v300SafeText(state.v226ChartAnchor)}"></div></div>
    <div class="v226-chart-summary" data-v226-chart-summary></div>
    <div data-v300-storage-indicator></div>
    <div class="v226-chart-canvas" data-v226-chart-canvas><div class="v226-chart-empty"><span>${iconMarkup('chart')}</span><b>Menyiapkan grafik...</b><small>Memuat hitungan aktivitas yang tersinkron.</small></div></div>
    <div class="v226-chart-legend" data-v226-chart-legend></div>
    <div class="v226-chart-foot"><span data-v226-chart-status>Memuat status data cloud...</span><span data-v300-chart-units>Lima garis memakai hitungan kejadian per periode dan satu skala logaritmik bersama. Semua seri memakai pemetaan yang sama; angka kartu dan tooltip adalah jumlah aktual. Sisa penyimpanan ditampilkan terpisah dalam persen.</span></div>
  </section>`;
}
v226DashboardChartMarkup = v300DashboardChartMarkup;

v226SetChartMode = function (value) {
  const mode = v300Mode(value);
  state.v226ChartMode = mode;
  const card = $('#v226DashboardAnalytics');
  if (card) card.dataset.chartMode = mode;
  v226RenderDashboardChart();
  return mode;
};
v226RenderDashboardChart = function () {
  const card = $('#v226DashboardAnalytics');
  if (!card) return;
  if (!v300ChartModuleReady) {
    const canvas = card.querySelector('[data-v226-chart-canvas]');
    const status = card.querySelector('[data-v226-chart-status]');
    if (canvas) canvas.innerHTML = `<div class=\"v226-chart-empty\"><span>${iconMarkup('chart')}</span><b>${v300ChartModuleError ? 'Grafik belum tersedia' : 'Menyiapkan komponen grafik...'}</b><small>${v300ChartModuleError ? 'Dashboard dan seluruh menu tetap dapat digunakan. Muat ulang setelah aset aplikasi berhasil diperbarui.' : 'Memuat komponen analitik secara terpisah dari aplikasi utama.'}</small></div>`;
    if (status) status.textContent = v300ChartModuleError ? 'Modul analitik gagal dimuat; fitur utama tetap aktif.' : 'Menyiapkan modul analitik...';
    return;
  }
  const mode = v300Mode(state.v226ChartMode);
  state.v226ChartMode = mode;
  const period = V226_CHART_PERIODS.has(state.v226ChartPeriod) ? state.v226ChartPeriod : 'year';
  state.v226ChartPeriod = period;
  const range = v226RangeBuckets(period, state.v226ChartAnchor || dateKeyFromDate(new Date()));
  const data = state.v226ChartData;
  const selector = $('#v226ChartMode'); if (selector) selector.value = mode;
  card.dataset.chartMode = mode;
  const dateInput = $('#v226ChartDate'); if (dateInput) dateInput.value = range.anchorKey;
  card.querySelectorAll('[data-v226-period]').forEach(button => button.classList.toggle('is-active', button.dataset.v226Period === period));

  const titleMap = {
    overview: 'Ringkasan aktivitas', media: 'Foto, video & Enkripsi', notes: 'Aktivitas Catatan',
    storage: 'Penyimpanan & Backup', 'archive-trash': 'Arsip & Sampah', finance: 'Riwayat Transaksi'
  };
  const subtitleMap = {
    overview: 'Lima garis menampilkan jumlah data/kejadian pada periode yang sama. Semua garis berbagi kalender dan sumbu angka yang sama.',
    media: 'Hitungan foto, video, dan item Enkripsi. Setiap item dihitung satu kali berdasarkan waktu masuk ke kelompoknya.',
    notes: 'Jumlah catatan yang dibuat pada setiap bucket kalender, termasuk catatan yang kini berada di Arsip atau Sampah.',
    storage: 'Dua metrik terpisah: persentase kapasitas yang tersisa dan jumlah backup baru. Keduanya tidak dijumlahkan karena satuannya berbeda.',
    'archive-trash': 'Jumlah item yang masuk Arsip, dipulihkan, masuk Sampah, dan dihapus permanen pada setiap periode.',
    finance: 'Jumlah baris riwayat transaksi berdasarkan tanggal transaksi, bukan nominal Rupiah.'
  };
  const selectionMap = { overview: 'Ringkasan · 5 garis', media: 'Foto · Video · Enkripsi', notes: 'Catatan', storage: 'Penyimpanan · Backup', 'archive-trash': 'Arsip · Sampah', finance: 'Keuangan · Jumlah transaksi' };
  const heading = card.querySelector('[data-v226-chart-title]'); if (heading) heading.textContent = titleMap[mode];
  const subtitle = card.querySelector('[data-v226-chart-subtitle]'); if (subtitle) subtitle.textContent = subtitleMap[mode];
  const selection = card.querySelector('[data-v226-chart-selection]'); if (selection) selection.textContent = selectionMap[mode];
  const rangeLabel = card.querySelector('[data-v226-chart-range]'); if (rangeLabel) rangeLabel.textContent = range.title;

  const status = card.querySelector('[data-v226-chart-status]');
  if (status) {
    const stamp = data?.savedAt ? formatDate(data.savedAt, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    if (state.v226ChartOffline) status.textContent = `Offline · memakai snapshot cloud terakhir${stamp ? ` (${stamp})` : ''}. Data lokal yang belum sinkron tidak dihitung.`;
    else if (state.v226ChartLoading) status.textContent = data ? `Memperbarui data cloud · snapshot ${stamp || 'tersedia'} tetap ditampilkan.` : 'Membaca sumber data cloud secara terpisah...';
    else if (data?.failedSources?.length) {
      const labels = data.failedSources.map(name => V300_CHART_SOURCE_META[name]?.label || name).join(', ');
      status.textContent = `Sebagian sumber belum terbaca: ${labels}. Seri terkait memakai snapshot terakhir.`;
      status.title = data.failedSources.map(name => `${V300_CHART_SOURCE_META[name]?.label || name}: ${data.sourceStatus?.[name]?.error || 'Gagal dibaca'}`).join('\n');
    } else if (!data) status.textContent = 'Belum ada snapshot grafik. Hubungkan ke internet untuk mengambil data cloud.';
    else {
      const sourceCounts = Object.entries(data?.sourceStatus || {})
        .filter(([, item]) => item?.ok)
        .map(([name, item]) => `${V300_CHART_SOURCE_META[name]?.label || name}: ${v300Number(item.count || 0)}`)
        .join(' · ');
      status.textContent = `Data cloud tersinkron${stamp ? ` · ${stamp}` : ''}. ${sourceCounts ? `Sumber: ${sourceCounts}. ` : ''}Jumlah dihitung per bucket, bukan kumulatif.`;
      status.title = sourceCounts || 'Jumlah data yang berhasil dibaca dari setiap sumber cloud.';
    }
    status.classList.toggle('is-offline', Boolean(state.v226ChartOffline || data?.failedSources?.length));
    status.classList.toggle('is-loading', Boolean(state.v226ChartLoading));
  }

  const chartHost = card.querySelector('[data-v226-chart-canvas]');
  const legendHost = card.querySelector('[data-v226-chart-legend]');
  const summaryHost = card.querySelector('[data-v226-chart-summary]');
  const storageHost = card.querySelector('[data-v300-storage-indicator]');
  if (!data?.events) {
    if (chartHost) chartHost.innerHTML = `<div class="v226-chart-empty"><span>${iconMarkup('chart')}</span><b>${state.v226ChartOffline ? 'Belum ada snapshot grafik offline' : state.v226ChartLoading ? 'Membaca aktivitas cloud...' : 'Belum ada data grafik'}</b><small>${state.v226ChartOffline ? 'Buka Dashboard saat online sekali untuk menyimpan snapshot cloud.' : 'Grafik akan tampil setelah pembacaan sumber selesai.'}</small></div>`;
    if (legendHost) legendHost.innerHTML = '';
    if (summaryHost) summaryHost.innerHTML = '';
    if (storageHost) storageHost.innerHTML = '';
    return;
  }

  const result = v300BuildSeries(data, range, mode);
  if (mode === 'storage') {
    if (chartHost) chartHost.innerHTML = v300RenderStoragePlots(result, range.buckets);
    const panels = result.panels;
    const storageValues = panels[0].series[0].values;
    const lastStorage = [...storageValues].reverse().find(Number.isFinite);
    const backupTotal = panels[1].series[0].total;
    if (summaryHost) summaryHost.innerHTML = v300SummaryChip('Sisa penyimpanan', Number.isFinite(lastStorage) ? `${lastStorage.toFixed(1).replace('.', ',')}%` : '—', 'kapasitas tersisa') + v300SummaryChip('Backup dibuat', v300Number(backupTotal), 'dalam periode terpilih');
    if (legendHost) legendHost.innerHTML = panels.map(panel => panel.series.map(item => `<div class="v226-chart-legend-item v300-chart-legend-item"><i style="--v226-chart-color:${item.color}"></i><span>${v300SafeText(item.label)}</span><b>${panel.format === 'percent' ? `${Number(lastStorage || 0).toFixed(1)}%` : `${v300Number(item.total)} data`}</b></div>`).join('')).join('');
  } else {
    const series = result;
    series.forEach(item => { item.drill = item.key === 'media' ? 'media' : item.key === 'notes' ? 'notes' : item.key === 'backup' ? 'storage' : item.key === 'archive-trash' ? 'archive-trash' : 'finance'; });
    if (chartHost) chartHost.innerHTML = v300RenderSvgPlot(series, range.buckets, 'count', mode === 'overview');
    if (legendHost) legendHost.innerHTML = v300RenderLegend(series, mode);
    if (summaryHost) summaryHost.innerHTML = series.map(item => v300SummaryChip(item.label, v300Number(item.total), 'data dalam periode')).join('');
  }

  if (storageHost) {
    const values = v300AggregateStorage(data.events.storage || [], range.buckets, range.period);
    const remaining = v300GetStoragePercent(data, range);
    storageHost.innerHTML = mode === 'overview' ? v300StorageCardMarkup(remaining, v300StorageSubtitle(data, range), values, range.buckets) : '';
  }
};

async function v300FetchChartRows(table, columns, ownerId, signal) {
  return fetchAllCloudRows(
    () => state.supabase.from(table).select(columns).eq('owner_id', ownerId),
    500, 'id', signal
  );
}
async function v300FetchChartLogs(ownerId, signal) {
  return fetchAllCloudRows(
    () => state.supabase.from('cloudin_activity_logs')
      .select('id,action,entity_type,entity_id,metadata,created_at')
      .eq('owner_id', ownerId)
      .in('action', ['chart.created','chart.status','chart.lifecycle','chart.storage.snapshot','backup.export']),
    500, 'id', signal
  );
}
function v300PreserveFailedSources(next, previous, failed) {
  return v300ApplySourceFallback(next, previous, failed);
}
function v300AnchorStorageKey(ownerId) { return `cloudin-chart-anchor-v300:${ownerId}`; }
async function v300LogCreatedItems(items = []) {
  if (!state.user || !state.supabase || !navigator.onLine || !items.length) return false;
  const valid = items.filter(item => item?.id && ['media','note'].includes(item.type) && ['photo','video','encrypted','note'].includes(item.kind));
  if (!valid.length) return false;
  const rows = valid.map(item => ({
    owner_id: state.user.id, action: 'chart.created', entity_type: item.type, entity_id: String(item.id),
    summary: item.type === 'note' ? 'Catatan dibuat' : 'Media dibuat',
    metadata: { chartVersion: 3, kind: item.kind, occurredAt: item.occurredAt || new Date().toISOString() }
  }));
  for (let index = 0; index < rows.length; index += 100) {
    const { error } = await state.supabase.from('cloudin_activity_logs').insert(rows.slice(index, index + 100));
    if (error) throw error;
  }
  v226ScheduleChartRefresh();
  return true;
}
v226LoadChartData = async function () {
  if (!state.user || !state.supabase) return;
  if (!v300ChartModuleReady) {
    state.v226ChartLoading = false;
    if (state.activeView === 'dashboard') v226RenderDashboardChart();
    return;
  }
  const ownerId = state.user.id;
  const sequence = (state.v300ChartFetchSequence || 0) + 1;
  state.v300ChartFetchSequence = sequence;
  if (!navigator.onLine) {
    state.v226ChartData = v226ReadChartCache(ownerId);
    if (!localStorage.getItem(v300AnchorStorageKey(ownerId)) && state.v226ChartData?.events) { state.v226ChartAnchor = v300SelectRepresentativeYear(state.v226ChartData); localStorage.setItem(v300AnchorStorageKey(ownerId), state.v226ChartAnchor); }
    state.v226ChartLoading = false;
    state.v226ChartOffline = true;
    state.v226ChartConnectionIssue = false;
    if (state.activeView === 'dashboard') v226RenderDashboardChart();
    return;
  }
  state.v226ChartLoading = true;
  if (state.activeView === 'dashboard') v226RenderDashboardChart();
  const tasks = [
    ['photos', signal => v300FetchChartRows('photos', 'id,media_type,mime_type,is_encrypted,is_archived,deleted_at,created_at,taken_at', ownerId, signal)],
    ['notes', signal => v300FetchChartRows('notes', 'id,is_archived,deleted_at,created_at,updated_at', ownerId, signal)],
    ['backups', signal => v300FetchChartRows('cloudin_backups', 'id,created_at', ownerId, signal)],
    ['transactions', signal => v300FetchChartRows('finance_transactions', 'id,type,transaction_at,created_at', ownerId, signal)],
    ['logs', signal => v300FetchChartLogs(ownerId, signal)]
  ];
  const previous = v226ReadChartCache(ownerId);
  const settled = await Promise.allSettled(tasks.map(([name, load]) => v229RunChartSource(name, load, 12000)));
  if (sequence !== state.v300ChartFetchSequence || state.user?.id !== ownerId) return;
  const raw = { photos: [], notes: [], backups: [], transactions: [], logs: [] };
  const failed = [];
  const sourceStatus = {};
  settled.forEach((result, index) => {
    const name = tasks[index][0];
    if (result.status === 'fulfilled') {
      raw[name] = Array.isArray(result.value) ? result.value : [];
      sourceStatus[name] = { ok: true, count: raw[name].length, label: V300_CHART_SOURCE_META[name].label };
    } else {
      const message = String(result.reason?.message || result.reason || 'Gagal membaca sumber').slice(0, 200);
      failed.push(name);
      sourceStatus[name] = { ok: false, count: null, label: V300_CHART_SOURCE_META[name].label, error: message };
      console.warn(`Dashboard v3 chart · ${name}:`, message);
    }
  });
  let data = v300BuildChartData(raw, ownerId);
  data = v300PreserveFailedSources(data, previous, failed);
  if (!localStorage.getItem(v300AnchorStorageKey(ownerId))) { state.v226ChartAnchor = v300SelectRepresentativeYear(data); localStorage.setItem(v300AnchorStorageKey(ownerId), state.v226ChartAnchor); }
  data.source = failed.length ? 'supabase-confirmed-partial' : 'supabase-confirmed';
  data.sourceStatus = sourceStatus;
  data.failedSources = failed;
  data = { ...data, schema: V300_CHART_CACHE_VERSION, ownerId, appVersion: '3.0.2', savedAt: new Date().toISOString() };
  state.v226ChartData = data;
  state.v226ChartLoading = false;
  state.v226ChartOffline = false;
  state.v226ChartConnectionIssue = failed.length > 0;
  try { localStorage.setItem(v300ChartCacheKey(ownerId), JSON.stringify(data)); }
  catch (error) { console.warn('Dashboard v3 chart cache:', error); }
  if (state.activeView === 'dashboard') v226RenderDashboardChart();
};

// Share a single in-flight read between Dashboard and module refreshes.
const v300LoadChartDataUncoalesced = v226LoadChartData;
v226LoadChartData = function (...args) {
  if (state.v300ChartLoadPromise) return state.v300ChartLoadPromise;
  const work = Promise.resolve().then(() => v300LoadChartDataUncoalesced(...args));
  state.v300ChartLoadPromise = work.finally(() => { state.v300ChartLoadPromise = null; });
  return state.v300ChartLoadPromise;
};

// Calendar filters are versioned separately so a previous v2.2 weekly preference
// cannot silently replace the clearer year overview on the first v3.0 launch.
// Period controls are handled by the shared v226 listener, now persisted in the v300 namespace.

// Persist a cloud-confirmed storage remaining-percent snapshot. Do not snapshot offline edits.
async function v300RecordStorageSnapshot() {
  if (!state.user || !state.supabase || !navigator.onLine || !state.storageStats) return false;
  const ownerId = state.user.id;
  const quotaBytes = Number(state.storageQuotaBytes || 0);
  const usedBytes = Math.max(0, Number(state.storageStats.used || 0));
  if (!Number.isFinite(quotaBytes) || quotaBytes <= 0) return false;
  const remainingPercent = Math.max(0, Math.min(100, 100 - usedBytes / quotaBytes * 100));
  const now = new Date();
  const day = v226HourKey(now.toISOString()).slice(0, 10);
  const key = `cloudin-storage-snapshot-v300:${ownerId}`;
  let previous = null;
  try { previous = JSON.parse(localStorage.getItem(key) || 'null'); } catch {}
  const changed = !previous || Number(previous.usedBytes) !== usedBytes || Number(previous.quotaBytes) !== quotaBytes || Math.abs(Number(previous.remainingPercent) - remainingPercent) >= 0.1 || previous.day !== day;
  if (!changed) return false;
  const { error } = await state.supabase.from('cloudin_activity_logs').insert({
    owner_id: ownerId,
    action: 'chart.storage.snapshot',
    entity_type: 'storage',
    entity_id: ownerId,
    summary: 'Snapshot sisa kapasitas penyimpanan',
    metadata: { chartVersion: 3, usedBytes, quotaBytes, remainingPercent: Number(remainingPercent.toFixed(2)) }
  });
  if (error) { console.warn('Dashboard storage snapshot:', error.message); return false; }
  try { localStorage.setItem(key, JSON.stringify({ day, usedBytes, quotaBytes, remainingPercent })); } catch {}
  v226ScheduleChartRefresh();
  return true;
}
const v300RefreshStorageStatsBase = refreshStorageStats;
refreshStorageStats = async function (...args) {
  const before = state.storageStats;
  const result = await v300RefreshStorageStatsBase(...args);
  if (state.storageStats && state.storageStats !== before) await v300RecordStorageSnapshot().catch(error => console.warn('Dashboard storage snapshot:', error));
  return result;
};

async function v300LogLifecycle(entityType, ids, status) {
  if (!state.user || !state.supabase || !navigator.onLine || !Array.isArray(ids) || !ids.length) return;
  const rows = [...new Set(ids.filter(Boolean).map(String))].map(id => ({
    owner_id: state.user.id,
    action: 'chart.lifecycle',
    entity_type: entityType,
    entity_id: id,
    summary: status === 'trash_purged' ? 'Item dihapus permanen dari Sampah' : 'Item dihapus permanen dari Arsip',
    metadata: { chartVersion: 3, status }
  }));
  for (let index = 0; index < rows.length; index += 100) {
    const { error } = await state.supabase.from('cloudin_activity_logs').insert(rows.slice(index, index + 100));
    if (error) { console.warn('Dashboard lifecycle history:', error.message); return; }
  }
  v226ScheduleChartRefresh();
}

// Capture successful permanent removal from the Trash (never log cancelled/failed actions).
const v300HandleCloudActionBase = handleCloudInAction;
handleCloudInAction = async function (action, id, element, event) {
  let before = null;
  if (action === 'context-note-permanent') {
    const row = state.notes.find(item => item.id === id);
    if (row?.deleted_at) before = { type: 'note', ids: [id] };
  } else if (action === 'context-media-permanent') {
    const row = state.allMedia.find(item => item.id === id);
    if (row?.deleted_at && !row.is_encrypted) before = { type: 'media', ids: [id] };
  } else if (action === 'context-album-permanent') {
    const album = state.albums.find(item => item.id === id);
    if (album?.deleted_at && !album.is_encrypted) {
      before = { type: 'media', ids: state.allMedia.filter(item => item.album_id === id && !item.is_encrypted).map(item => item.id) };
      before.albumId = id;
    }
  }
  const result = await v300HandleCloudActionBase(action, id, element, event);
  if (before?.ids?.length) {
    const remaining = before.type === 'note' ? new Set(state.notes.map(item => item.id)) : new Set(state.allMedia.map(item => item.id));
    const removed = before.ids.filter(itemId => !remaining.has(itemId));
    if (removed.length) await v300LogLifecycle(before.type, removed, 'trash_purged');
  }
  return result;
};

const v300EmptyTrashBase = emptyTrashPermanently;
emptyTrashPermanently = async function (...args) {
  const albumIds = new Set((state.albums || []).filter(item => item.deleted_at && !item.is_encrypted).map(item => item.id));
  const photoIds = (state.allMedia || []).filter(item => !item.is_encrypted && (item.deleted_at || albumIds.has(item.album_id))).map(item => item.id);
  const noteIds = (state.notes || []).filter(item => item.deleted_at).map(item => item.id);
  await v300EmptyTrashBase(...args);
  const remainingPhotos = new Set((state.allMedia || []).map(item => item.id));
  const remainingNotes = new Set((state.notes || []).map(item => item.id));
  const removedPhotos = photoIds.filter(id => !remainingPhotos.has(id));
  const removedNotes = noteIds.filter(id => !remainingNotes.has(id));
  if (removedPhotos.length) await v300LogLifecycle('media', removedPhotos, 'trash_purged');
  if (removedNotes.length) await v300LogLifecycle('note', removedNotes, 'trash_purged');
};

const v300SetNoteByIdBase = setNoteById;
setNoteById = async function (id, changes, message) {
  const previous = state.notes.find(item => item.id === id);
  const beforeStatus = previous?.deleted_at ? 'trash' : previous?.is_archived ? 'archive' : 'active';
  await v300SetNoteByIdBase(id, changes, message);
  const current = state.notes.find(item => item.id === id);
  const afterStatus = current?.deleted_at ? 'trash' : current?.is_archived ? 'archive' : 'active';
  if (current && beforeStatus !== afterStatus && afterStatus !== 'active') await v226LogChartStatus('note', [id], afterStatus);
  else if (current && beforeStatus !== afterStatus && afterStatus === 'active') await v226LogChartStatus('note', [id], 'active');
};

const v300TrashCurrentNoteBase = trashCurrentNote;
trashCurrentNote = async function (...args) {
  const id = state.editor?.id;
  const wasInTrash = Boolean(state.editor?.deleted_at);
  await v300TrashCurrentNoteBase(...args);
  if (id && wasInTrash && !state.notes.some(row => row.id === id)) await v300LogLifecycle('note', [id], 'trash_purged');
};

const v300RestoreAllArchivedBase = restoreAllArchived;
restoreAllArchived = async function (...args) {
  const noteIds = (state.notes || []).filter(row => row.is_archived && !row.deleted_at).map(row => row.id);
  const mediaIds = (state.allMedia || []).filter(row => row.is_archived && !row.deleted_at && !row.is_encrypted).map(row => row.id);
  await v300RestoreAllArchivedBase(...args);
  const restoredNotes = new Set((state.notes || []).filter(row => !row.is_archived && !row.deleted_at).map(row => row.id));
  const restoredMedia = new Set((state.allMedia || []).filter(row => !row.is_archived && !row.deleted_at && !row.is_encrypted).map(row => row.id));
  await v226LogChartStatus('note', noteIds.filter(id => restoredNotes.has(id)), 'active');
  await v226LogChartStatus('media', mediaIds.filter(id => restoredMedia.has(id)), 'active');
};

// Fresh cloud hydration also writes an initial storage sample on the current device.
if (navigator.onLine && state.user && state.storageStats) void v300RecordStorageSnapshot();


/* ============================== CLOUD-IN v3.0.2 STARTUP SAFETY ==============================
   Protect core app startup from optional chart/render failures. The dashboard content
   must never remain on the initial 'Menyiapkan dashboard...' placeholder after auth.
============================================================================================== */
function v302WithDeadline(promise, timeoutMs, label) {
  let timer = null;
  const deadline = new Promise((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(`${label} melewati batas waktu ${Math.round(timeoutMs / 1000)} detik.`)), timeoutMs);
  });
  return Promise.race([Promise.resolve(promise), deadline]).finally(() => { if (timer !== null) window.clearTimeout(timer); });
}

function v302EmergencyDashboardMarkup(error = null) {
  const notes = Array.isArray(state.notes) ? state.notes.filter(item => !item.deleted_at && !item.is_archived).length : 0;
  const media = Array.isArray(state.allMedia) ? state.allMedia.filter(item => !item.deleted_at && !item.is_archived && !item.is_encrypted).length : 0;
  const detail = error ? 'Sebagian komponen belum berhasil dimuat. Data akan dicoba kembali di latar belakang.' : 'Ruang kerjamu siap digunakan.';
  return `<section class=\"dashboard-hero glass-panel\"><div class=\"dashboard-hero-copy\"><span class=\"eyebrow\"><i class=\"live-dot\"></i> CLOUD-IN WORKSPACE</span><h2>Dashboard siap digunakan.</h2><p>${escapeHTML(detail)}</p></div><div class=\"dashboard-hero-art\" aria-hidden=\"true\"><img src=\"/assets/icons/cloudin-512.png\" alt=\"\"></div></section><section class=\"dashboard-stat-grid\"><button class=\"dashboard-stat-card glass-panel liquid\" data-view=\"notes\"><small>Catatan aktif</small><strong>${notes}</strong><span class=\"dashboard-stat-foot\">Buka Catatan</span></button><button class=\"dashboard-stat-card glass-panel liquid\" data-view=\"gallery\"><small>Foto &amp; video</small><strong>${media}</strong><span class=\"dashboard-stat-foot\">Buka Galeri</span></button><button class=\"dashboard-stat-card glass-panel liquid\" data-view=\"finance\"><small>Keuangan</small><strong>Buka</strong><span class=\"dashboard-stat-foot\">Dompet dan transaksi</span></button></section><section class=\"dashboard-shortcuts\"><div class=\"dashboard-section-head\"><div><span class=\"eyebrow\">QUICK ACCESS</span><h2>Pintasan</h2></div></div><div class=\"dashboard-shortcut-grid\"><button class=\"dashboard-shortcut glass-panel liquid\" data-view=\"notes\"><b>Catatan</b><small>Ide dan hal penting</small></button><button class=\"dashboard-shortcut glass-panel liquid\" data-view=\"gallery\"><b>Foto &amp; video</b><small>Album kenangan</small></button><button class=\"dashboard-shortcut glass-panel liquid\" data-view=\"storage\"><b>Penyimpanan</b><small>Kelola ruang cloud</small></button><button class=\"dashboard-shortcut glass-panel liquid\" data-view=\"settings\"><b>Pengaturan</b><small>Preferensi aplikasi</small></button></div></section>${error ? `<p class=\"muted v302-startup-notice\" role=\"status\">Dashboard dibuka dalam mode pemulihan. Detail teknis: ${escapeHTML(String(error.message || error).slice(0, 180))}</p>` : ''}`;
}

function v302RenderEmergencyDashboard(error = null) {
  const root = $('#dashboardContent');
  if (!root) return false;
  root.innerHTML = v302EmergencyDashboardMarkup(error);
  try { hydrateIcons(root); } catch {}
  return true;
}

// A broken analytics renderer is downgraded to an analytics-only notice, never a failed app render.
const v302RenderChartBase = v226RenderDashboardChart;
v226RenderDashboardChart = function (...args) {
  try { return v302RenderChartBase(...args); }
  catch (error) {
    console.error('Cloud-in Dashboard analytics renderer:', error);
    const card = $('#v226DashboardAnalytics');
    const canvas = card?.querySelector('[data-v226-chart-canvas]');
    const status = card?.querySelector('[data-v226-chart-status]');
    if (canvas) canvas.innerHTML = `<div class=\"v226-chart-empty\"><span>${iconMarkup('chart')}</span><b>Grafik belum dapat ditampilkan</b><small>Dashboard dan menu lainnya tetap bisa digunakan. Coba muat ulang bagian analitik.</small></div>`;
    if (status) status.textContent = 'Komponen grafik mengalami kendala.';
    return false;
  }
};

// Guard the whole dashboard render too. A component exception must not preserve the HTML placeholder.
const v302RenderDashboardBase = renderDashboardV190;
renderDashboardV190 = function (...args) {
  try {
    const result = v302RenderDashboardBase(...args);
    const root = $('#dashboardContent');
    if (root && root.querySelector('.loading-state')) v302RenderEmergencyDashboard();
    return result;
  } catch (error) {
    console.error('Cloud-in Dashboard render recovered:', error);
    v302RenderEmergencyDashboard(error);
    return false;
  }
};

function v302RecoverWorkspaceStartup(user, error) {
  if (!user?.id) { console.error('Cloud-in could not recover unauthenticated startup:', error); return false; }
  console.error('Cloud-in workspace startup recovered into Dashboard:', error);
  state.user = user;
  state.activeView = 'dashboard';
  state._v226NavigationReset = false;
  state.v229WorkspaceHydrationPending = true;
  state.v229HydrationSequence = (state.v229HydrationSequence || 0) + 1;
  const sequence = state.v229HydrationSequence;
  try {
    $('#loginScreen')?.classList.add('is-hidden');
    $('#appShell')?.classList.remove('is-hidden');
    $$('.view-panel').forEach(panel => panel.classList.toggle('is-hidden', panel.id !== 'dashboardView'));
    $$('.nav-link[data-view], .dock-btn[data-view]').forEach(button => button.classList.toggle('is-active', button.dataset.view === 'dashboard'));
    const title = $('#breadcrumbTitle'); if (title) title.textContent = 'Dashboard';
    localStorage.setItem('cloudin-last-view', 'dashboard');
    localStorage.setItem('cloudin-last-active-at', String(Date.now()));
    localStorage.setItem('cloudin-force-dashboard', '0');
  } catch (uiError) { console.error('Cloud-in emergency navigation:', uiError); }
  try { v226ResetNestedNavigationState(); } catch {}
  try { v226StartFreshNavigationRoot('dashboard', true); } catch {}
  v302RenderEmergencyDashboard(error);
  try { updateTopbarControls(); } catch {}
  state.v229WorkspaceHydration = Promise.resolve().then(() => v229HydrateWorkspace(user.id, sequence)).catch(hydrationError => {
    if (state.user?.id === user.id && state.v229HydrationSequence === sequence) {
      state.v229WorkspaceHydrationPending = false;
      console.warn('Cloud-in recovered workspace hydration:', hydrationError);
    }
  });
  return true;
}

// Dashboard placeholder watchdog. It only intervenes when the exact initial placeholder
// is still present; it never replaces a successfully rendered page or chart loading state.
function v302ScheduleDashboardWatchdog(userId, sequence, delay = 2400) {
  if (state.v302DashboardWatchdog) window.clearTimeout(state.v302DashboardWatchdog);
  state.v302DashboardWatchdog = window.setTimeout(() => {
    state.v302DashboardWatchdog = null;
    if (state.user?.id !== userId || state.v229HydrationSequence !== sequence || state.activeView !== 'dashboard') return;
    const root = $('#dashboardContent');
    if (!root) return;
    const stillInitial = /menyiapkan dashboard/i.test(root.textContent || '') && Boolean(root.querySelector('.loading-state'));
    if (stillInitial) {
      console.error('Cloud-in Dashboard watchdog: initial dashboard placeholder did not render in time.');
      v302RenderEmergencyDashboard(new Error('Dashboard utama dipulihkan karena renderer belum menyelesaikan tampilan awal.'));
    }
  }, delay);
}

// The final workspace entry no longer calls any legacy enterWorkspace wrapper. It owns
// route restoration, first paint, and background hydration in one predictable sequence.
enterWorkspace = async function (user) {
  if (!user?.id) throw new Error('Sesi akun tidak valid. Silakan login kembali.');

  const now = Date.now();
  const decision = v226ResolveWorkspaceRoot(
    localStorage.getItem('cloudin-last-active-at'),
    now,
    localStorage.getItem('cloudin-force-dashboard') === '1',
    localStorage.getItem('cloudin-last-view')
  );
  const rootView = decision.view;
  const sequence = (state.v229HydrationSequence || 0) + 1;

  state.v229HydrationSequence = sequence;
  state.v229WorkspaceHydrationPending = true;
  state.v229ChartReloadQueued = false;
  state.v229WorkspaceDiagnostics = null;
  state._v226NavigationReset = true;
  state.v226NavigationEpoch = v226NewNavigationEpoch();
  state.v221NavDepth = 0;
  state.v226LoggedOutRootSet = false;
  state.user = user;
  state.activeView = rootView;
  state.v226ChartMode = 'overview';
  try { state.v226ChartData = v226ReadChartCache(user.id); }
  catch (error) { state.v226ChartData = null; console.warn('Cloud-in chart cache could not be read:', error); }
  state.v226ChartOffline = !navigator.onLine;

  const email = user.email || 'Admin';
  const display = email.includes('@') ? email.split('@')[0] : 'Admin';
  const name = display.replace(/[._-]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase());

  try {
    const userName = $('#userName'); if (userName) userName.textContent = name;
    const userAvatar = $('#userAvatar'); if (userAvatar) userAvatar.textContent = (name[0] || 'A').toUpperCase();
    const topAvatar = $('#topAvatar'); if (topAvatar) topAvatar.textContent = (name[0] || 'A').toUpperCase();
    const storageLabel = $('#storageLabel'); if (storageLabel) storageLabel.textContent = 'Private';
    $('#loginScreen')?.classList.add('is-hidden');
    $('#appShell')?.classList.remove('is-hidden');
    applyDeviceMode(state.deviceMode);

    localStorage.setItem('cloudin-last-view', rootView);
    localStorage.removeItem('cloudin-force-dashboard');
    localStorage.setItem('cloudin-last-active-at', String(now));

    // Render synchronously from the local snapshot. `load=false` prevents this
    // first paint from waiting on any module-specific cloud request.
    switchView(rootView, false);
    if (rootView === 'dashboard') {
      const dashboard = $('#dashboardContent');
      if (!dashboard || /menyiapkan dashboard/i.test(dashboard.textContent || '')) {
        v302RenderEmergencyDashboard(new Error('Dashboard renderer belum menghasilkan konten awal.'));
      }
      v302ScheduleDashboardWatchdog(user.id, sequence);
    }
  } catch (renderError) {
    console.error('Cloud-in first workspace paint:', renderError);
    state.activeView = 'dashboard';
    try {
      $$('.view-panel').forEach(panel => panel.classList.toggle('is-hidden', panel.id !== 'dashboardView'));
      $('#appShell')?.classList.remove('is-hidden');
      $('#loginScreen')?.classList.add('is-hidden');
      $('#breadcrumbTitle').textContent = 'Dashboard';
    } catch {}
    v302RenderEmergencyDashboard(renderError);
    v302ScheduleDashboardWatchdog(user.id, sequence);
  } finally {
    state._v226NavigationReset = false;
    try { v226StoreNavigationRoot(); } catch (historyError) { console.warn('Cloud-in navigation root:', historyError); }
  }

  // Cloud reads, sync, and maintenance are always detached from first paint.
  const hydrationTasks = [Promise.resolve().then(() => v229HydrateWorkspace(user.id, sequence))];
  // Finance is a separate module and is not part of the shared media/note hydration.
  // Start it after the first paint only when Finance is the restored route.
  if (rootView === 'finance') {
    hydrationTasks.push(v229RunWorkspaceTask('Data Keuangan', async () => {
      await loadFinanceData();
      if (state.user?.id === user.id && state.activeView === 'finance') renderFinance();
    }, 15000));
  }
  state.v229WorkspaceHydration = Promise.all(hydrationTasks).catch(error => {
    if (state.user?.id !== user.id || state.v229HydrationSequence !== sequence) return;
    state.v229WorkspaceHydrationPending = false;
    state.v229WorkspaceDiagnostics = {
      ownerId: user.id,
      finishedAt: new Date().toISOString(),
      failed: [{ name: 'Inisialisasi cloud', message: String(error?.message || error) }]
    };
    console.error('Cloud-in background workspace hydration:', error);
    if (state.activeView === 'dashboard') {
      const root = $('#dashboardContent');
      if (root && /menyiapkan dashboard/i.test(root.textContent || '')) v302RenderEmergencyDashboard(error);
    }
  });
  return true;
};

// Boot wrapper guarantees the splash is dismissed even when auth listener setup or
// a future startup extension throws unexpectedly. The login form remains available.
const v302BootBase = boot;
boot = async function (...args) {
  try {
    return await v302BootBase(...args);
  } catch (error) {
    console.error('Cloud-in boot recovered:', error);
    if (state.user?.id) v302RecoverWorkspaceStartup(state.user, error);
    else {
      try { setLoginMessage('Cloud-in belum dapat menyelesaikan pemeriksaan awal. Periksa koneksi lalu coba masuk kembali.'); } catch {}
      try { if ($('#loginButton')) $('#loginButton').disabled = false; } catch {}
    }
    return false;
  } finally {
    hideSplash();
  }
};

// Invoke boot only after every module, event handler, and safety wrapper has been defined.
void boot();
