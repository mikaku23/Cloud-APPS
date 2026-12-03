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
  const config = await window.AURA_CONFIG.load();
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
    button.querySelector("span:first-child").textContent = "Masuk ke AURA";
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
      notes: ["✧", "Mulai dari satu catatan.", "Tulis ide, simpan informasi, atau lampirkan gambar yang ingin kamu ingat.", `<button class="primary-button liquid" data-action="new-note">＋ Catatan baru</button>`],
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
  const pin = note.is_pinned && !note.deleted_at ? `<span class="pin-mark" title="Disematkan">✧</span>` : "";
  return `<article class="note-card liquid" data-action="open-note" data-id="${escapeHTML(note.id)}" tabindex="0" role="button" aria-label="Buka catatan ${escapeHTML(note.title || "Tanpa judul")}">
    <div class="note-card-head"><h3>${escapeHTML(note.title || "Catatan tanpa judul")}</h3>${pin}</div>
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
      <div class="editor-toolbar" role="toolbar" aria-label="Format teks"><button type="button" data-command="bold" title="Tebal"><b>B</b></button><button type="button" data-command="italic" title="Miring"><i>I</i></button><button type="button" data-command="underline" title="Garis bawah"><u>U</u></button><span class="toolbar-separator"></span><button type="button" data-command="insertUnorderedList" title="Daftar">☷</button><button type="button" data-command="formatBlock" data-value="blockquote" title="Kutipan">❝</button><button type="button" data-action="attach-note" title="Lampirkan file">⌁</button><input id="noteAttachmentInput" class="visually-hidden" type="file" accept="image/*,.pdf,.txt,.doc,.docx" multiple></div>
      <div id="editorContent" class="editor-content" contenteditable="true" spellcheck="true" data-placeholder="Mulai menulis sesuatu yang penting...">${sanitizeHTML(note.body_html || "")}</div>
      <div id="editorAttachments" class="editor-attachments">${renderEditorAttachments()}</div>
    </div>
    <div class="modal-foot"><div class="editor-actions"><button class="editor-action ${note.is_pinned ? "is-on" : ""}" data-action="toggle-note-pin" title="Sematkan">✧ <span>Pin</span></button>${note.deleted_at ? `<button class="editor-action" data-action="restore-note">↶ <span>Pulihkan</span></button>` : note.is_archived ? `<button class="editor-action" data-action="unarchive-note">↶ <span>Kembalikan</span></button>` : `<button class="editor-action" data-action="archive-note">▣ <span>Arsip</span></button>`}<button class="editor-action" data-action="trash-note">⌫ <span>${note.deleted_at ? "Hapus" : "Sampah"}</span></button></div><div><button class="secondary-button liquid" data-action="save-draft">Tutup</button><button class="primary-button liquid" data-action="save-note">Simpan catatan <span>✓</span></button></div></div>`, "note-editor");
  bindEditorEvents();
}
function renderEditorAttachments() {
  return state.editorAttachments.map((file) => {
    const visual = file.mime_type?.startsWith("image/") && file.signedUrl ? `<img src="${escapeHTML(file.signedUrl)}" alt="${escapeHTML(file.file_name)}">` : `<span class="file-attachment">⌁</span>`;
    return `<div class="editor-attachment" title="${escapeHTML(file.file_name)}">${visual}<button type="button" class="attachment-download" data-action="download-note-attachment" data-id="${escapeHTML(file.id)}" aria-label="Unduh ${escapeHTML(file.file_name)}">↓</button><button type="button" data-action="remove-note-attachment" data-id="${escapeHTML(file.id)}" aria-label="Hapus lampiran">×</button></div>`;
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
      container.innerHTML = emptyState("▧", "Galeri masih kosong.", "Unggah foto satu per satu atau pilih beberapa foto sekaligus. Foto akan dikelompokkan otomatis berdasarkan tanggal.", `<button class="primary-button liquid" data-action="upload-photos">＋ Tambah foto</button>`);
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
          const folder = zip.folder(record.day_key ? dateShort(record.day_key) : "AURA Photos");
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
    const name = `AURA-Photos_${selectedDays?.[0] || dateKeyFromDate(new Date())}.zip`;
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
  setModal(`<div class="progress-dialog"><div class="progress-icon" id="progressIcon">↓</div><h2 id="progressTitle">${escapeHTML(title)}</h2><p id="progressSubtitle">${escapeHTML(subtitle)}</p><div class="progress-track"><span id="progressBar" style="width:0%"></span></div><div class="progress-caption"><span id="progressDetail">${escapeHTML(detail)}</span><b id="progressPercent">0%</b></div><div id="progressClose" class="is-hidden" style="margin-top:17px"><button class="secondary-button liquid" data-action="close-modal">Tutup</button></div></div>`, "progress-dialog-shell");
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
  menu.innerHTML = `<button data-view="archive"><span>▣</span> Arsip</button><button data-view="trash"><span>⌫</span> Sampah</button><button data-action="logout"><span>↗</span> Keluar dari AURA</button>`;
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
    toast("AURA Cloud berhasil dipasang.");
  });
}
async function installApp() {
  if (!state.installPrompt) return toast("Gunakan menu browser lalu pilih Install app atau Tambahkan ke layar utama.");
  state.installPrompt.prompt();
  await state.installPrompt.userChoice;
  state.installPrompt = null;
}

/* ------------------------------ UI event delegation ------------------------------ */
document.addEventListener("submit", (event) => {
  if (event.target.id === "loginForm") login(event);
});
document.addEventListener("input", (event) => {
  if (event.target.id === "notesSearch") { state.noteSearch = event.target.value; renderNotes(); }
  if (event.target.id === "galleryDateFilter") { state.galleryDateFilter = event.target.value; renderGallery(); }
});
document.addEventListener("change", (event) => {
  if (event.target.id === "photoInput") {
    const files = [...event.target.files];
    if (files.length) uploadPhotos(files);
    event.target.value = "";
  }
  if (event.target.id === "noteAttachmentInput") { uploadNoteFiles([...event.target.files]); event.target.value = ""; }
});
document.addEventListener("click", async (event) => {
  if (window.matchMedia("(max-width: 820px)").matches && !event.target.closest("#sidebar, [data-action='toggle-sidebar']")) {
    $("#sidebar")?.classList.remove("is-open");
  }
  const layoutButton = event.target.closest("[data-note-layout]");
  if (layoutButton) {
    state.noteLayout = layoutButton.dataset.noteLayout === "list" ? "list" : "grid";
    $$("[data-note-layout]").forEach((button) => button.classList.toggle("is-selected", button.dataset.noteLayout === state.noteLayout));
    renderNotes();
    return;
  }
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) { event.preventDefault(); switchView(viewButton.dataset.view); return; }
  const commandButton = event.target.closest("[data-command]");
  if (commandButton) {
    event.preventDefault();
    $("#editorContent")?.focus();
    const command = commandButton.dataset.command;
    document.execCommand(command, false, commandButton.dataset.value || null);
    return;
  }
  const actionElement = event.target.closest("[data-action]");
  if (!actionElement) {
    if (state.moreMenuOpen && !event.target.closest("#moreMenu")) cancelMoreMenu();
    if (event.target.matches(".modal-backdrop")) {
      if ($(".confirm-dialog")) return;
      if ($(".note-editor")) closeEditorSafely();
      else clearModal();
    }
    return;
  }
  const action = actionElement.dataset.action;
  const id = actionElement.dataset.id;
  switch (action) {
    case "toggle-theme": toggleTheme(); break;
    case "toggle-password": {
      const input = $("#loginPassword"); input.type = input.type === "password" ? "text" : "password"; break;
    }
    case "forgot-password": forgotPassword(); break;
    case "save-new-password": saveNewPassword(); break;
    case "logout": cancelMoreMenu(); logout(); break;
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
    case "sort-notes": state.notesSort = state.notesSort === "newest" ? "oldest" : "newest"; actionElement.innerHTML = `${state.notesSort === "newest" ? "↕" : "↟"} <span>${state.notesSort === "newest" ? "Terbaru" : "Terlama"}</span>`; renderNotes(); break;
    case "upload-photos": openUploadDialog(); break;
    case "choose-photos": $("#uploadDialogInput")?.click(); break;
    case "upload-selected": { const files = [...($("#uploadDialogInput")?.files || [])]; if (files.length) uploadPhotos(files); break; }
    case "download-start": startSelection(); break;
    case "toggle-gallery-sort": state.gallerySort = state.gallerySort === "newest" ? "oldest" : "newest"; $("#gallerySortButton").textContent = state.gallerySort === "newest" ? "↓" : "↑"; renderGallery(); break;
    case "clear-date": state.galleryDateFilter = ""; renderGallery(); break;
    case "open-day": {
      const day = actionElement.dataset.day;
      if (state.selectionMode) toggleDaySelection(day); else await openGalleryDay(day);
      break;
    }
    case "toggle-day": event.stopPropagation(); toggleDaySelection(actionElement.dataset.day); break;
    case "gallery-back": state.galleryDay = null; state.selectionMode = false; state.selectedPhotos.clear(); document.body.classList.remove("selection-mode"); renderGallery(); break;
    case "open-photo":
      if (state.selectionMode) togglePhotoSelection(id); else await openLightbox(id);
      break;
    case "toggle-photo": event.stopPropagation(); togglePhotoSelection(id); break;
    case "selection-cancel": cancelSelection(); break;
    case "selection-confirm": confirmDownloadSelection(); break;
    case "load-more-photos": loadDayPhotos(false); break;
    case "close-modal": clearModal(); break;
    case "confirm-ok": break;
    case "confirm-cancel": break;
    case "lightbox-prev": navigateLightbox(-1); break;
    case "lightbox-next": navigateLightbox(1); break;
    case "download-one": downloadOnePhoto(id); break;
    case "delete-photo": deletePhoto(id); break;
    case "toggle-more": toggleMoreMenu(); break;
    case "install-app": installApp(); break;
  }
});
function navigateLightbox(direction) {
  const index = state.dayPhotos.findIndex((photo) => photo.id === state.lightboxId);
  if (index < 0) return;
  const next = Math.max(0, Math.min(state.dayPhotos.length - 1, index + direction));
  state.lightboxId = state.dayPhotos[next].id;
  renderLightbox();
}

document.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches("[role='button'][data-action]")) {
    event.preventDefault();
    event.target.click();
  }
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (state.activeView !== "gallery") $("#notesSearch")?.focus();
  }
  if (event.key === "Escape") {
    if (state.moreMenuOpen) cancelMoreMenu();
    else if ($("#modalRoot").children.length) {
      if ($(".note-editor")) closeEditorSafely();
      else clearModal();
    }
    else if (state.selectionMode) cancelSelection();
    else $("#sidebar").classList.remove("is-open");
  }
  if (event.key === "ArrowLeft" && $(".lightbox-card")) navigateLightbox(-1);
  if (event.key === "ArrowRight" && $(".lightbox-card")) navigateLightbox(1);
});

/* Press/drag glass feedback; navigation can be switched by dragging across the dock. */
let activeLiquid = null;
let liquidStart = null;
document.addEventListener("pointerdown", (event) => {
  const target = event.target.closest(".liquid");
  if (!target) return;
  activeLiquid = target;
  liquidStart = { x: event.clientX, y: event.clientY, time: performance.now(), nav: target.matches(".dock-btn, .nav-link") };
  const rect = target.getBoundingClientRect();
  target.style.setProperty("--press-x", `${event.clientX - rect.left}px`);
  target.style.setProperty("--press-y", `${event.clientY - rect.top}px`);
  target.classList.add("is-pressed");
});
document.addEventListener("pointermove", (event) => {
  if (!activeLiquid || !liquidStart) return;
  if (liquidStart.nav && performance.now() - liquidStart.time > 170) {
    const hovered = document.elementFromPoint(event.clientX, event.clientY)?.closest(".dock-btn[data-view], .nav-link[data-view]");
    if (hovered?.dataset.view) switchView(hovered.dataset.view);
  } else if (performance.now() - liquidStart.time > 260) {
    const dx = Math.max(-4, Math.min(4, (event.clientX - liquidStart.x) / 9));
    const dy = Math.max(-4, Math.min(4, (event.clientY - liquidStart.y) / 9));
    activeLiquid.style.transform = `translate3d(${dx}px,${dy}px,0) scale(.99)`;
  }
});
function releaseLiquid() {
  if (!activeLiquid) return;
  const element = activeLiquid;
  activeLiquid = null;
  liquidStart = null;
  element.classList.remove("is-pressed");
  element.style.transform = "";
}
document.addEventListener("pointerup", releaseLiquid);
document.addEventListener("pointercancel", releaseLiquid);

boot();
