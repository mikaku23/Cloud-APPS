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
  downloadBusy: false
};

const viewTitles = {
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
  el.innerHTML = `<span class="toast-dot"></span><span>${escapeHTML(message)}</span>`;
  stack.append(el);
  window.setTimeout(() => el.remove(), duration);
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
function setModal(html, className = "") {
  $("#modalRoot").innerHTML = `<div class="modal-backdrop" data-modal-backdrop><section class="modal-card ${className}" role="dialog" aria-modal="true">${html}</section></div>`;
  document.body.style.overflow = "hidden";
}
function clearModal() {
  $("#modalRoot").innerHTML = "";
  document.body.style.overflow = "";
}
function emptyState(icon, title, description, action = "") {
  return `<div class="empty-state"><div class="empty-illustration">${icon}</div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(description)}</p>${action}</div>`;
}

async function boot() {
  setTheme(localStorage.getItem("aura-theme") || "light");
  bindPWA();
  setConnection(navigator.onLine);
  window.addEventListener("online", () => setConnection(true));
  window.addEventListener("offline", () => setConnection(false));
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
  let config;
  try { config = await window.CLOUDIN_CONFIG.load(); }
  catch (error) {
    console.error("Cloud-in config:", error);
    setLoginMessage("Konfigurasi cloud tidak dapat dimuat. Periksa koneksi dan environment variables Supabase.");
    $("#loginButton").disabled = true;
    hideSplash();
    return;
  }
  if (!config.url || !config.anonKey) {
    setLoginMessage("Konfigurasi Supabase belum tersedia. Ikuti langkah setup di README terlebih dahulu.");
    $("#loginButton").disabled = true;
    return;
  }
  let createClient;
  try {
    ({ createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"));
  } catch (error) {
    console.error("Supabase client library failed to load:", error);
    setLoginMessage("Library autentikasi tidak dapat dimuat. Periksa koneksi internet lalu muat ulang halaman.");
    $("#loginButton").disabled = true;
    return;
  }
  state.supabase = createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const { data, error } = await state.supabase.auth.getSession();
  if (error) console.warn("Session check:", error.message);
  if (data?.session?.user) await enterWorkspace(data.session.user);
  state.supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      queueMicrotask(() => showPasswordRecovery());
      return;
    }
    if (session?.user && !state.user && $("#appShell").classList.contains("is-hidden")) {
      queueMicrotask(() => enterWorkspace(session.user));
    } else if (!session && state.user) {
      state.user = null;
      showLogin();
    }
  });
}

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
  if (!state.supabase) return setLoginMessage("Supabase belum dikonfigurasi.");
  button.disabled = true;
  button.querySelector("span:first-child").textContent = "Memeriksa akun...";
  setLoginMessage("");
  try {
    const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error("Akun tidak ditemukan.");
    await enterWorkspace(data.user);
  } catch (error) {
    setLoginMessage(error.message || "Login gagal. Periksa email dan password.");
  } finally {
    button.disabled = false;
    button.querySelector("span:first-child").textContent = "Masuk ke Cloud-in";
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
  const { error } = await state.supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/` });
  if (error) return setLoginMessage(error.message);
  setLoginMessage("Tautan reset password telah dikirim jika email tersebut terdaftar.", "success");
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
  let notes = state.notes.filter(noteMatchesView).filter((note) => {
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
  await openEditor(data.id);
}
async function openEditor(id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note) return;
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
  return `<article class="photo-card liquid ${selected ? "is-selected" : ""}" data-action="open-photo" data-id="${escapeHTML(photo.id)}" tabindex="0" role="button" aria-label="Buka foto ${escapeHTML(photo.file_name)}">
    <img src="${escapeHTML(photo.signedUrl || "")}" alt="${escapeHTML(photo.file_name)}" loading="lazy"><span class="photo-check" data-action="toggle-photo" data-id="${escapeHTML(photo.id)}">✓</span><span class="photo-time">${escapeHTML(formatTime(photo.taken_at))}</span>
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
function setProgressDialog(title, subtitle, detail) {
  setModal(`<div class="progress-dialog"><div class="progress-icon" id="progressIcon">${iconMarkup("download")}</div><h2 id="progressTitle">${escapeHTML(title)}</h2><p id="progressSubtitle">${escapeHTML(subtitle)}</p><div class="progress-track"><span id="progressBar" style="width:0%"></span></div><div class="progress-caption"><span id="progressDetail">${escapeHTML(detail)}</span><b id="progressPercent">0%</b></div><div id="progressClose" class="is-hidden" style="margin-top:17px"><button class="secondary-button liquid" data-action="close-modal">Tutup</button></div></div>`, "progress-dialog-shell");
}
function updateProgressDialog(percent, title, detail, success = false, failed = false) {
  const titleEl = $("#progressTitle");
  if (!titleEl) return;
  titleEl.textContent = title;
  $("#progressSubtitle").textContent = success ? "Semua proses telah selesai." : failed ? "Periksa koneksi dan coba kembali." : "Proses berjalan. Kamu bisa melihat statusnya di sini.";
  $("#progressDetail").textContent = detail;
  $("#progressPercent").textContent = `${Math.round(percent)}%`;
  $("#progressBar").style.width = `${Math.max(0, Math.min(100, percent))}%`;
  if (success || failed) {
    $("#progressIcon").textContent = success ? "✓" : "!";
    $(".progress-dialog").classList.toggle("progress-success", success);
    $("#progressClose").classList.remove("is-hidden");
  }
}
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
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
    const cleanup = () => { clearModal(); resolve(false); };
    $("[data-action='confirm-cancel']").addEventListener("click", cleanup);
    $("[data-action='confirm-ok']").addEventListener("click", () => { clearModal(); resolve(true); });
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
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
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

boot = async function() {
  hydrateIcons();
  setTheme(localStorage.getItem("cloudin-theme") || localStorage.getItem("aura-theme") || "light");
  bindPWA();
  setConnection(navigator.onLine);
  window.addEventListener("online", () => setConnection(true));
  window.addEventListener("offline", () => setConnection(false));
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  let config;
  try { config = await window.CLOUDIN_CONFIG.load(); }
  catch (error) {
    console.error("Cloud-in config:", error);
    setLoginMessage("Konfigurasi cloud tidak dapat dimuat. Periksa koneksi dan environment variables Supabase.");
    $("#loginButton").disabled = true;
    hideSplash();
    return;
  }
  if (!config.url || !config.anonKey) {
    setLoginMessage("Konfigurasi Supabase belum tersedia. Ikuti langkah setup di README terlebih dahulu.");
    $("#loginButton").disabled = true;
    hideSplash();
    return;
  }
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    state.supabase = createClient(config.url, config.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  } catch (error) {
    console.error(error);
    setLoginMessage("Library autentikasi tidak dapat dimuat. Periksa koneksi internet lalu muat ulang.");
    $("#loginButton").disabled = true;
    hideSplash();
    return;
  }
  const { data, error } = await state.supabase.auth.getSession();
  if (error) console.warn("Session check:", error.message);
  if (data?.session?.user) await enterWorkspace(data.session.user);
  state.supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") { queueMicrotask(() => showPasswordRecovery()); return; }
    if (session?.user && !state.user && $("#appShell").classList.contains("is-hidden")) queueMicrotask(() => enterWorkspace(session.user));
    else if (!session && state.user) { state.user = null; state.privateKey = null; state.privateUnlocked = false; showLogin(); }
  });
  hideSplash();
}
function hideSplash() {
  const splash = $("#appSplash");
  if (!splash) return;
  window.setTimeout(() => { splash.classList.add("is-gone"); window.setTimeout(() => splash.remove(), 520); }, 420);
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
  switchView("notes", false);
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
async function attachSignedUrls(rows, decryptPrivate = false) {
  if (!rows.length) return rows;
  const groups = new Map();
  rows.forEach((row) => { const bucket = row.bucket_id || "cloud-photos"; if (!groups.has(bucket)) groups.set(bucket, []); groups.get(bucket).push(row); });
  for (const [bucket, batch] of groups) {
    const { data, error } = await state.supabase.storage.from(bucket).createSignedUrls(batch.map((row) => row.object_path), 1800);
    if (error) { console.warn(error.message); continue; }
    for (let index = 0; index < batch.length; index += 1) {
      const row = batch[index];
      const signedUrl = data?.[index]?.signedUrl || "";
      row.signedUrl = signedUrl;
      if (decryptPrivate && row.is_encrypted && state.privateKey && signedUrl) {
        try {
          const response = await fetch(signedUrl);
          if (!response.ok) throw new Error("File terenkripsi tidak dapat dimuat.");
          const decrypted = await decryptBlob(await response.blob(), row.mime_type);
          const localUrl = URL.createObjectURL(decrypted);
          state.privateObjectUrls.add(localUrl);
          row.signedUrl = localUrl;
        } catch (error) { console.warn("Private media decrypt:", error.message); row.signedUrl = ""; }
      }
    }
  }
  return rows;
}
visiblePhotoDays = function() {
  let days = [...state.photoDays];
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
      const { data, error } = await state.supabase.storage.from(item.bucket_id || "cloud-photos").createSignedUrl(item.object_path, 300);
      if (error) throw error;
      const response = await fetch(data.signedUrl); if (!response.ok) throw new Error(`Tidak dapat membaca ${item.file_name}`);
      const encryptedBlob = await encryptBlob(await response.blob());
      const newPath = `${state.user.id}/private/${id}/${crypto.randomUUID()}.enc`;
      const { error: uploadError } = await state.supabase.storage.from("cloud-media").upload(newPath, encryptedBlob, { contentType: "application/octet-stream", upsert: false });
      if (uploadError) throw uploadError;
      const { error: updateError } = await state.supabase.from("photos").update({ object_path: newPath, bucket_id: "cloud-media", is_encrypted: true }).eq("id", item.id);
      if (updateError) { await state.supabase.storage.from("cloud-media").remove([newPath]); throw updateError; }
      await state.supabase.storage.from(item.bucket_id || "cloud-photos").remove([item.object_path]);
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
  const { data, error } = await state.supabase.storage.from(item.bucket_id || "cloud-photos").createSignedUrl(item.object_path, 180, { download: item.file_name });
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
          const { data, error } = await state.supabase.storage.from(item.bucket_id || "cloud-photos").createSignedUrl(item.object_path, 600);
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
  const [mediaResult, attachResult] = await Promise.all([
    state.supabase.from("photos").select("id,file_name,mime_type,media_type,size_bytes,day_key,deleted_at,is_archived,album_id,is_pinned").limit(6000),
    state.supabase.from("note_attachments").select("id,file_name,mime_type,size_bytes,object_path,note_id").limit(4000)
  ]);
  if (mediaResult.error) { console.warn(mediaResult.error); return toast("Data penyimpanan gagal dimuat.","error"); }
  const previousUrls = new Map(state.allMedia.map((row)=>[row.id,row.signedUrl]));
  state.allMedia = (mediaResult.data || state.allMedia).map((row)=>({ ...row, signedUrl: previousUrls.get(row.id) || "" }));
  state.attachments = attachResult.data || [];
  const notesActive = state.notes.filter((n)=>!n.deleted_at&&!n.is_archived);
  const notesArchived = state.notes.filter((n)=>n.is_archived&&!n.deleted_at);
  const notesTrash = state.notes.filter((n)=>n.deleted_at);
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
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("lock")}<div><strong>Keamanan pribadi</strong><small>PIN, password, pola, dan pemulihan</small></div></div><div class="settings-row"><span>${vaultLabel}</span><span class="connection-state ${state.vaultSettings?"good":"warning"}">${state.vaultSettings?"Aktif":"Belum dibuat"}</span></div><p class="settings-help">${state.vaultSettings?`Jenis kunci: ${escapeHTML(state.vaultSettings.credential_mode)}. File pribadi dienkripsi di browser dengan AES-GCM.`:"Buat keamanan sekali saja. Pertanyaan keamanan digunakan untuk memulihkan kunci."}</p><button class="secondary-button liquid" data-action="settings-vault">${state.vaultSettings?"Buka ruang pribadi":"Buat PIN / password / pola"}</button></section>
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("cloud")}<div><strong>Kapasitas penyimpanan</strong><small>Atur kapasitas yang ditampilkan pada dashboard</small></div></div><div class="settings-row"><span>Kapasitas tampilan</span><select id="quotaSelect"><option value="1073741824">1 GB</option><option value="2147483648">2 GB</option><option value="5368709120">5 GB</option><option value="10737418240">10 GB</option><option value="21474836480">20 GB</option></select></div><p class="settings-help">Pilih sesuai kuota paket Supabase. Nilai ini hanya untuk visualisasi kapasitas, bukan pengunci upload di sisi Supabase.</p></section>
  <section class="settings-card glass-panel"><div class="settings-card-title">${iconMarkup("refresh")}<div><strong>Koneksi database</strong><small>Periksa koneksi Cloud-in ke Supabase</small></div></div><div class="settings-row"><span>Status koneksi</span><span id="databaseStatus" class="connection-state">Belum diperiksa</span></div><button class="secondary-button liquid" data-action="test-connection">Tes koneksi</button><p class="settings-help">${connection}</p></section>
  <section class="settings-card glass-panel account-card"><div class="settings-card-title">${iconMarkup("logout")}<div><strong>Akun</strong><small>${escapeHTML(state.user?.email||"Admin")}</small></div></div><p class="settings-help">Logout hanya mengakhiri sesi pada perangkat ini. Data cloud tetap tersimpan dan tidak akan dihapus.</p><button class="secondary-button liquid" data-action="settings-logout">Logout</button></section>
  <section class="settings-card danger-card"><div class="settings-card-title">${iconMarkup("trash")}<div><strong>Danger Zone</strong><small>Penghapusan permanen</small></div></div><p class="settings-help">Hapus seluruh catatan, lampiran, album, foto, video, arsip, sampah, dan pengaturan ruang pribadi milik akun ini.</p><button class="danger-button liquid" data-action="delete-all-data">Hapus semua data</button></section></div>`;
  $("#deviceModeSelect").value=state.deviceMode;
  $("#quotaSelect").value=String(state.storageQuotaBytes);
  hydrateIcons($("#settingsContent"));
}
async function testDatabaseConnection() {
  const status=$("#databaseStatus");if(status){status.textContent="Memeriksa...";status.className="connection-state warning";}
  const {error}=await state.supabase.from("notes").select("id",{head:true,count:"exact"});
  if(status){status.textContent=error?"Terputus / bermasalah":"Terhubung";status.className=`connection-state ${error?"danger":"good"}`;}
  if(error)toast(`Tes database gagal: ${error.message}`,"error");else toast("Koneksi database berjalan normal.");
}
async function deleteAllCloudData() {
  const first=await confirmDialog("Hapus seluruh data?","Semua catatan, foto, video, album, lampiran, arsip, dan sampah milik akun ini akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.","Lanjutkan");
  if(!first)return;
  const second=await confirmDialog("Konfirmasi terakhir","Ketik persetujuan tidak tersedia pada dialog ini. Pastikan kamu benar-benar ingin menghapus seluruh data Cloud-in.","Ya, hapus semuanya");
  if(!second)return;
  setProgressDialog("Menghapus data Cloud-in","Mengumpulkan file...","Data sedang dihapus dari database dan storage.");
  try{
    const [media,attachments]=await Promise.all([
      state.supabase.from("photos").select("object_path,bucket_id"),
      state.supabase.from("note_attachments").select("object_path")
    ]);
    if(media.error)throw media.error;if(attachments.error)throw attachments.error;
    const buckets=new Map();for(const row of media.data||[]){const bucket=row.bucket_id||"cloud-photos";if(!buckets.has(bucket))buckets.set(bucket,[]);buckets.get(bucket).push(row.object_path);}
    for(const [bucket,paths] of buckets){for(let i=0;i<paths.length;i+=100){const {error}=await state.supabase.storage.from(bucket).remove(paths.slice(i,i+100));if(error)throw error;}}
    const paths=(attachments.data||[]).map((row)=>row.object_path);for(let i=0;i<paths.length;i+=100){const {error}=await state.supabase.storage.from("note-attachments").remove(paths.slice(i,i+100));if(error)throw error;}
    for(const table of ["photos","note_attachments","notes","albums","private_vault_settings"]){const {error}=await state.supabase.from(table).delete().eq("owner_id",state.user.id);if(error)throw error;}
    state.privateKey=null;state.privateUnlocked=false;state.vaultSettings=null;state.currentAlbum=null;state.privateGallery=false;
    await ensureDefaultAlbums();await Promise.all([loadNotes(),loadAlbums(),loadAllMedia(),loadPhotoDays(),refreshStorageStats()]);
    updateProgressDialog(100,"Data berhasil dihapus","Seluruh data cloud akun ini sudah dihapus.",true);toast("Seluruh data Cloud-in berhasil dihapus.");
  }catch(error){updateProgressDialog(100,"Penghapusan gagal",error.message||"Terjadi kesalahan.",false,true);}
}
async function purgeExpiredTrashClient() {
  // Safety net for old deployments; daily deletion itself is handled by the Vercel Cron API.
  const expired=new Date(Date.now()-30*86400000).toISOString();
  const {data,error}=await state.supabase.from("photos").select("id,object_path,bucket_id").eq("is_encrypted",false).lt("deleted_at",expired).limit(150);
  if(error||!data?.length)return;
  const grouped=new Map();for(const row of data){const bucket=row.bucket_id||"cloud-photos";if(!grouped.has(bucket))grouped.set(bucket,[]);grouped.get(bucket).push(row);}
  for(const [bucket,rows] of grouped){await state.supabase.storage.from(bucket).remove(rows.map((row)=>row.object_path));await state.supabase.from("photos").delete().in("id",rows.map((row)=>row.id));}
}

/* Menus */
function closeContextMenu() { state.contextMenuOpen=false; state.contextMenuAnchor=null; const root=$("#contextMenuRoot"); if(root) root.innerHTML=""; }
function createContextMenu(title, entries, anchor) {
  const root = $("#contextMenuRoot");
  if (!root || !entries?.length) return;
  if (state.contextMenuOpen && state.contextMenuAnchor === anchor && root.firstElementChild) return;
  closeContextMenu();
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
}

function menuEntriesFor(menuKey, target) {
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
    {label:"Arsip",view:"archive",icon:"archive"},{label:"Sampah",view:"trash",icon:"trash"},{label:"Penyimpanan",view:"storage",icon:"cloud"},{label:"Pengaturan",view:"settings",icon:"settings"},{label:"Logout",action:"settings-logout",icon:"logout",danger:true}
  ];
}
function openNavigationMenu(element) {
  const key=element.dataset.menu||"more";
  const title={notes:"Menu catatan",pinned:"Menu pinned",create:"Tambah baru",gallery:"Foto & video",storage:"Penyimpanan",settings:"Pengaturan",more:"Lainnya",archive:"Arsip",trash:"Sampah"}[key]||"Menu";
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
  "refresh-storage","settings-vault","settings-logout","delete-all-data","test-connection",
  "context-note-restore","context-media-pin","context-media-unarchive","context-media-restore","context-day-pin",
  "context-stack-restore","context-stack-trash","context-stack-permanent","context-album-restore"
].forEach((action)=>CLOUDIN_ACTIONS.add(action));

async function handleCloudInAction(action,id,element,event) {
  switch(action){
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
    case "context-media-permanent":{const item=state.allMedia.find((row)=>row.id===id);const ok=await confirmDialog("Hapus file permanen?","File tidak akan bisa dipulihkan setelah dihapus.","Hapus permanen");if(ok&&item){await state.supabase.storage.from(item.bucket_id||"cloud-photos").remove([item.object_path]);const {error}=await state.supabase.from("photos").delete().eq("id",id);if(error)toast(error.message,"error");else{await loadAllMedia();await renderNotes();toast("File dihapus permanen.");}}break;}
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
    case "context-album-permanent":{const ok=await confirmDialog("Hapus album permanen?","Album dan semua file di dalamnya akan dihapus permanen.","Hapus permanen");if(ok){const rows=state.allMedia.filter((item)=>item.album_id===id);for(const row of rows)await state.supabase.storage.from(row.bucket_id||"cloud-photos").remove([row.object_path]);await state.supabase.from("photos").delete().eq("album_id",id);await state.supabase.from("albums").delete().eq("id",id);await loadAlbums();await loadAllMedia();renderGallery();toast("Album dihapus permanen.");}break;}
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
    cloudinLiquidElement.classList.remove("is-pressed");
    cloudinLiquidElement.style.transform = "";
    cloudinLiquidElement = null;
  }
  state.pressInteraction = null;
}
document.addEventListener("pointerdown", (event) => {
  clearCloudinPress();
  const target = event.target.closest("[data-menu], [data-context-type]");
  const liquid = event.target.closest(".liquid, select, .segmented-filter button");
  if (liquid) {
    cloudinLiquidElement = liquid;
    const rect = liquid.getBoundingClientRect();
    liquid.style.setProperty("--press-x", `${event.clientX - rect.left}px`);
    liquid.style.setProperty("--press-y", `${event.clientY - rect.top}px`);
    liquid.classList.add("is-pressed");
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
    openUnifiedPressMenu(target);
  }, CLOUDIN_HOLD_DELAY);
  state.pressInteraction = press;
}, { passive: true });
document.addEventListener("pointermove", (event) => {
  const press = state.pressInteraction;
  if (!press || press.pointerId !== event.pointerId) return;
  const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
  if (distance > 14 && !press.long) {
    if (press.timer) clearTimeout(press.timer);
    press.timer = null;
    return;
  }
  if (press.long && press.target.dataset.menu && distance > 14) {
    press.drag = true;
    const over = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-menu]");
    if (over) {
      const key = over.dataset.menu;
      if (key !== press.lastMenu) {
        press.lastMenu = key;
        const view = over.dataset.view;
        if (view) switchView(view);
        over.classList.add("is-drag-target");
        window.setTimeout(() => over.classList.remove("is-drag-target"), 230);
      }
    }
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
CLOUDIN_ICONS.chevronLeft='<path d="m15 18-6-6 6-6"/>';
CLOUDIN_ICONS.sparkles='<path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>';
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

// Hydrate dynamic icon tags after the application DOM is ready.
hydrateIcons();

/* ------------------------------ Unified Cloud-in event handling ------------------------------ */
document.addEventListener("submit", (event) => {
  if (event.target.id === "loginForm") login(event);
});
document.addEventListener("input", (event) => {
  if (event.target.id === "notesSearch") { state.noteSearch = event.target.value; renderNotes(); }
  if (event.target.id === "galleryDateFilter") { state.galleryDateFilter = event.target.value; renderGallery(); }
});
document.addEventListener("change", (event) => {
  if (event.target.id === "noteAttachmentInput") { uploadNoteFiles([...event.target.files]); event.target.value = ""; }
  if (event.target.id === "deviceModeSelect") applyDeviceMode(event.target.value);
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
    event.preventDefault(); closeContextMenu();
    if (window.matchMedia("(max-width: 820px)").matches) $("#sidebar")?.classList.remove("is-open");
    switchView(navButton.dataset.view); return;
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
    if (window.matchMedia("(max-width: 820px)").matches && !event.target.closest("#sidebar, [data-action='toggle-sidebar']")) $("#sidebar")?.classList.remove("is-open");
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
        owner_id:state.user.id,album_id:album?.id || null,object_path:path,bucket_id:"cloud-media",
        file_name:privateMode?"File pribadi":file.name,mime_type:privateMode?"application/octet-stream":file.type,
        private_metadata:metadata,media_type:mediaType,size_bytes:file.size,taken_at:storedAt.toISOString(),
        day_key:dayKey,is_encrypted:privateMode
      };
      const {error:rowError} = await state.supabase.from("photos").insert(row);
      if (rowError) { await state.supabase.storage.from("cloud-media").remove([path]); failed += 1; console.error(rowError); }
      else uploaded += 1;
      updateProgressDialog(5 + Math.round(((uploaded + failed) / selected.length) * 90), privateMode?"Mengenkripsi media pribadi":"Mengunggah media", `${uploaded + failed} dari ${selected.length} file diproses · ${uploaded} berhasil.`);
    }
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
  const sourceBucket = item.bucket_id || "cloud-media";
  const {data:signed,error:signedError} = await state.supabase.storage.from(sourceBucket).createSignedUrl(item.object_path,300);
  if (signedError || !signed?.signedUrl) throw signedError || new Error("Tautan file sumber tidak tersedia.");
  const response = await fetch(signed.signedUrl);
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
  try {
    for(const [table,filter] of [["notes",{is_archived:true}], ["photos",{is_archived:true,is_encrypted:false}], ["albums",{is_archived:true,is_encrypted:false}]]){
      let q=state.supabase.from(table).update({is_archived:false});for(const [k,v] of Object.entries(filter))q=q.eq(k,v);q=q.is("deleted_at",null);const {error}=await q;if(error)throw error;
    }
    await Promise.all([loadNotes(),loadAlbums(),loadAllMedia()]);await loadPhotoDays();renderNotes();updateProgressDialog(100,"Arsip dikembalikan",`${count} item berhasil dikembalikan.`,true);
  }catch(error){updateProgressDialog(100,"Gagal memulihkan arsip",error.message||"Terjadi kesalahan.",false,true);}
}
async function fetchAllCloudRows(queryFactory, pageSize = 500) {
  const rows = [];
  let offset = 0;
  while (true) {
    const { data, error } = await queryFactory()
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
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
    updateProgressDialog(8, "Mengosongkan sampah", `${total} item ditemukan. Menghapus file storage...`);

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


boot();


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
function buildAssistantContext(prompt){const context={module:"Cloud-in",requestType:"general"};if(/keuangan|uang|budget|anggaran|pengeluaran|pemasukan|saldo/i.test(prompt)){const t=financeTotals();context.finance={period:"bulan berjalan",balance:t.balance,income:t.income,expense:t.expense,net:t.net,budgets:state.financeBudgets.map(b=>({category:b.category,limit:b.amount,spent:state.financeTransactions.filter(x=>x.type==="expense"&&x.category===b.category).reduce((a,x)=>a+Number(x.amount),0)})),recent:state.financeTransactions.slice(0,20).map(x=>({type:x.type,amount:x.amount,category:x.category,title:x.title,date:x.transaction_at}))};}
if(/penyimpanan|file besar|storage|foto|video/i.test(prompt)){context.storage={items:(state.allMedia||[]).filter(x=>!x.is_encrypted&&!x.deleted_at).map(x=>({name:x.file_name,size_bytes:x.size_bytes,type:x.media_type||x.mime_type})).sort((a,b)=>b.size_bytes-a.size_bytes).slice(0,20),total_files:(state.allMedia||[]).filter(x=>!x.is_encrypted&&!x.deleted_at).length};}
if(/catatan|notes|draf/i.test(prompt)){const q=(prompt.match(/(?:mengenai|tentang|berkaitan dengan|cari|cariin)\s+(.+)/i)||[])[1]||"";if(/sandi|password|kata sandi|pin|token|api.?key|secret/i.test(q)){context.notes={privacy:"Permintaan ini mengarah pada kredensial. Pencarian isi catatan sensitif dibatasi di perangkat dan tidak dikirim ke AI."};}else{const safe=(state.notes||[]).filter(n=>!n.deleted_at&&!n.is_archived&&!/(password|kata sandi|sandi|pin|token|api.?key|secret|credential)/i.test((n.title||"")+" "+stripHTML(n.body_html)));const matches=safe.filter(n=>(n.title+" "+stripHTML(n.body_html)).toLowerCase().includes(q.toLowerCase())).slice(0,12);context.notes={query:q,results:matches.map(n=>({id:n.id,title:n.title,excerpt:stripHTML(n.body_html).slice(0,220),updated_at:n.updated_at}))};}}
return context;}
function appendAssistantMessage(role,text){const root=$("#assistantMessages");root.querySelector(".assistant-welcome")?.remove();const el=document.createElement("div");el.className=`assistant-message ${role}`;el.textContent=text;root.append(el);root.scrollTop=root.scrollHeight;}
async function askAssistant(prompt){const clean=String(prompt||"").trim();if(!clean)return;appendAssistantMessage("user",clean);state.assistantHistory.push({role:"user",content:clean});const context=buildAssistantContext(clean);
// Local intent routing for safe navigation/filter actions. Never transmit credentials or private Vault data.
const sensitive= /sandi|password|kata sandi|pin|token|api.?key|secret/i.test(clean);
const noteIntent=clean.match(/(?:tampilkan|cari|buka)\s+(?:catatan)?\s*(?:saya\s*)?(?:mengenai|tentang|yang berisi)?\s*["“]?([^"”]+)["”]?/i);
if(noteIntent){const q=noteIntent[1].trim();state.noteSearch=q;switchView("notes");$("#notesSearch").value=q;renderNotes();appendAssistantMessage("assistant",sensitive?`Saya membuka Catatan dan menerapkan filter “${q}” secara lokal di perangkat. Isi catatan yang mungkin berisi kredensial tidak dikirim ke AI.`:`Saya membuka Catatan dan menerapkan filter “${q}”.`);return;}
const access=await state.supabase.auth.getSession();const token=access.data?.session?.access_token;if(!token)return appendAssistantMessage("assistant","Sesi login tidak tersedia. Silakan login ulang.");
appendAssistantMessage("assistant","Sedang menganalisis konteks Cloud-in...");try{const response=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:JSON.stringify({prompt:clean,context})});const data=await response.json();const messages=$("#assistantMessages");messages.lastElementChild?.remove();if(!response.ok)throw new Error(data.error||"AI gagal merespons.");appendAssistantMessage("assistant",data.answer);state.assistantHistory.push({role:"assistant",content:data.answer});}catch(error){$("#assistantMessages").lastElementChild?.remove();appendAssistantMessage("assistant",error.message||"AI tidak dapat dihubungi.");}}

const switchViewWithFinanceAI = switchView;
switchView = function(view, load=true){
  if(view==="finance"||view==="assistant"){
    if(state.privateGallery||state.currentAlbum?.is_encrypted)lockVaultAndScrubMemory();
    if(state.bulkMode)cancelBulkSelection();
    state.activeView=view;
    ["notesView","galleryView","storageView","settingsView","financeView","assistantView"].forEach(id=>$("#"+id)?.classList.toggle("is-hidden",id!==({finance:"financeView",assistant:"assistantView"}[view])));
    $$(".nav-link[data-view], .dock-btn[data-view]").forEach(b=>b.classList.toggle("is-active",b.dataset.view===view));
    $("#sidebar")?.classList.remove("is-open");$("#breadcrumbTitle").textContent=view==="finance"?"Keuangan":"Asisten AI";cancelMoreMenu();updateTopbarControls();
    if(view==="finance")loadFinanceData().then(renderFinance).catch(e=>toast(e.message,"error"));
    return;
  }
  ["financeView","assistantView"].forEach(id=>$("#"+id)?.classList.add("is-hidden"));
  return switchViewWithFinanceAI(view,load);
};

document.addEventListener("click",(event)=>{
 const nav=event.target.closest('[data-view="finance"], [data-view="assistant"]');if(nav){event.preventDefault();event.stopImmediatePropagation();switchView(nav.dataset.view);return;}
 const prompt=event.target.closest("[data-ai-prompt]");if(prompt){switchView("assistant");$("#assistantInput").value=prompt.dataset.aiPrompt;return;}
 const a=event.target.closest("[data-action]")?.dataset.action;
 if(a==="finance-add"){event.preventDefault();event.stopImmediatePropagation();financeTransactionModal(event.target.closest("[data-type]")?.dataset.type||"expense");return;}
 if(a==="finance-wallet-add"){event.preventDefault();event.stopImmediatePropagation();financeWalletModal();return;}
 if(a==="finance-transfer"){event.preventDefault();event.stopImmediatePropagation();financeTransferModal();return;}
 if(a==="finance-adjust"){event.preventDefault();event.stopImmediatePropagation();financeAdjustModal();return;}
 if(a==="finance-budget-add"){event.preventDefault();event.stopImmediatePropagation();financeBudgetModal();return;}
 if(a==="finance-report"){event.preventDefault();event.stopImmediatePropagation();financeReport();return;}
 if(a==="finance-ai-analyze"){event.preventDefault();event.stopImmediatePropagation();switchView("assistant");askAssistant("Analisis keuangan saya berdasarkan pemasukan, pengeluaran, saldo dompet, dan anggaran bulan ini. Beri peringatan jika ada kategori mendekati overbudget.");return;}
},true);
document.addEventListener("click",(event)=>{const t=event.target.closest("[data-finance-type]");if(t){$("#financeType").value=t.dataset.financeType;$$('[data-finance-type]').forEach(x=>x.classList.toggle("is-active",x===t));}});
document.addEventListener("submit",async(event)=>{if(event.target.id==="financeTransactionForm"){await saveFinanceTransaction(event);}else if(event.target.id==="financeWalletForm"){await saveFinanceWallet(event);}else if(event.target.id==="financeBudgetForm"){await saveFinanceBudget(event);}else if(event.target.id==="financeTransferForm"){await saveFinanceTransfer(event);}else if(event.target.id==="financeAdjustForm"){await saveFinanceAdjustment(event);}else if(event.target.id==="assistantForm"){event.preventDefault();const input=$("#assistantInput");const prompt=input.value;input.value="";await askAssistant(prompt);}},true);
