const adminKeys = { articles: "ruanginfo-articles", saved: "ruanginfo-saved" };
const baseArticles = window.RUANGINFO_ARTICLES || [];
const referenceMap = window.RUANGINFO_SOURCES || {};
const validCategories = new Set(["Teknologi", "Bisnis", "Pendidikan", "Sains", "Gaya Hidup"]);
const validCovers = new Set(["tech", "business", "education", "science", "lifestyle", "environment", "culture"]);
let managedArticles = readManagedArticles();
let editingId = null;
let cloudAdminMode = false;
let selectedCoverFile = null;
let selectedCoverUrl = "";
let coverPreviewObjectUrl = "";
let toastHandle;

function validArticleRecord(item) {
  if (!item || typeof item.id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || item.id.length > 80) return false;
  if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 120 || !validCategories.has(item.category) || !validCovers.has(item.cover)) return false;
  if (item.coverUrl && !window.RuangInfoCloud?.isSafeCoverUrl(item.coverUrl)) return false;
  if (typeof item.author !== "string" || item.author.length > 100 || typeof item.initials !== "string" || item.initials.length > 8) return false;
  if (typeof item.excerpt !== "string" || item.excerpt.length > 220 || typeof item.deck !== "string" || item.deck.length > 1000) return false;
  if (item.avatar && !/^#[\da-f]{6}$/i.test(item.avatar)) return false;
  if (!Number.isInteger(Number(item.minutes)) || Number(item.minutes) < 1 || Number(item.minutes) > 60 || !Array.isArray(item.body) || item.body.length > 100) return false;
  if (item.body.some(part => typeof part !== "string" || part.length > 10000) || item.body.reduce((total, part) => total + part.length, 0) > 100000) return false;
  if (!Array.isArray(item.sources || []) || (item.sources || []).length > 25) return false;
  if (item.is_published !== undefined && typeof item.is_published !== "boolean") return false;
  return (item.sources || []).every(source => {
    try {
      const url = new URL(source.url);
      return typeof source.title === "string" && source.title.length <= 300 && source.url.length <= 2048
        && url.protocol === "https:" && !url.username && !url.password;
    } catch { return false; }
  });
}
function readManagedArticles() {
  try {
    const saved = localStorage.getItem(adminKeys.articles);
    const items = saved ? JSON.parse(saved) : baseArticles;
    return (Array.isArray(items) ? items : baseArticles).filter(validArticleRecord).map(item => ({ ...item, sources: item.sources || referenceMap[item.id] || [] }));
  } catch { return baseArticles.filter(validArticleRecord).map(item => ({ ...item, sources: referenceMap[item.id] || [] })); }
}
function slugify(text) { return String(text).toLocaleLowerCase("id").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function escapeAdmin(text) { return String(text ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function showAdminToast(message) {
  const toast = document.querySelector("#adminToast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastHandle);
  toastHandle = setTimeout(() => toast.classList.remove("show"), 2500);
}
function setCoverUploadPreview(url, status = "") {
  const preview = document.querySelector("#coverUploadPreview");
  const image = document.querySelector("#coverUploadImage");
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "blob:") {
        if (!coverPreviewObjectUrl || parsed.href !== coverPreviewObjectUrl) url = "";
      } else if (!window.RuangInfoCloud?.isSafeCoverUrl(parsed.href)) url = "";
    } catch { url = ""; }
  }
  preview.hidden = !url;
  if (url) image.src = url;
  else image.removeAttribute("src");
  document.querySelector("#coverUploadStatus").textContent = status;
}
function releaseCoverPreviewUrl() {
  if (coverPreviewObjectUrl) URL.revokeObjectURL(coverPreviewObjectUrl);
  coverPreviewObjectUrl = "";
}
function editorCoverMarkup(item) {
  const candidate = coverPreviewObjectUrl || item.coverUrl || "";
  try {
    const url = new URL(candidate);
    const safeBlob = url.protocol === "blob:" && Boolean(coverPreviewObjectUrl) && url.href === coverPreviewObjectUrl;
    if (safeBlob || window.RuangInfoCloud?.isSafeCoverUrl(url.href)) return `<img class="cover-image" src="${escapeAdmin(url.href)}" alt="${escapeAdmin(item.title)}" />`;
  } catch {}
  return `<div class="cover-art cover-${escapeAdmin(item.cover)}" aria-hidden="true"></div>`;
}
function writeArticles() {
  try { localStorage.setItem(adminKeys.articles, JSON.stringify(managedArticles)); }
  catch { showAdminToast("Penyimpanan browser penuh. Ekspor artikel sebagai cadangan."); }
}
function pruneSavedArticles() {
  try {
    const saved = JSON.parse(localStorage.getItem(adminKeys.saved) || "[]");
    if (Array.isArray(saved)) localStorage.setItem(adminKeys.saved, JSON.stringify(saved.filter(id => managedArticles.some(article => article.id === id))));
  } catch {}
}
function updateList() {
  const query = document.querySelector("#articleSearch").value.trim().toLocaleLowerCase("id");
  const filtered = managedArticles.filter(item => `${item.title} ${item.category} ${item.author}`.toLocaleLowerCase("id").includes(query));
  document.querySelector("#articleCount").textContent = managedArticles.length;
  const list = document.querySelector("#adminArticleList");
  list.innerHTML = filtered.length ? filtered.map(item => `<button type="button" class="admin-list-item${editingId === item.id ? " active" : ""}" data-edit="${escapeAdmin(item.id)}"><strong>${escapeAdmin(item.title)}</strong><span>${item.is_published === false ? "Draf · " : ""}${escapeAdmin(item.category)} · ${item.minutes} menit</span></button>`).join("") : '<div class="admin-empty-list">Tidak ada artikel yang cocok.</div>';
}
function bodyToEditor(body) {
  const blocks = Array.isArray(body) ? body : String(body || "").split(/\n\s*\n/);
  return blocks.map(block => {
    const heading = String(block).match(/^<h3>([\s\S]*?)<\/h3>$/i);
    return heading ? `## ${heading[1].replace(/<[^>]*>/g, "")}` : block;
  }).join("\n\n");
}
function sourcesToEditor(sources) { return (Array.isArray(sources) ? sources : []).map(source => `${source.title || "Sumber"} | ${source.url || ""}`).join("\n"); }
function editorToBody(value) {
  return value.split(/\n\s*\n/).map(block => {
    const trimmed = block.trim();
    return trimmed.startsWith("## ") ? `<h3>${trimmed.slice(3).trim()}</h3>` : trimmed;
  }).filter(Boolean);
}
function editorToSources(value) {
  const entries = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const separator = line.indexOf("|");
    if (separator < 0) return null;
    const title = line.slice(0, separator).trim();
    const url = line.slice(separator + 1).trim();
    try { if (!title || new URL(url).protocol !== "https:") return null; } catch { return null; }
    return { title, url };
  });
  return entries;
}
function resetForm() {
  editingId = null;
  document.querySelector("#articleForm").reset();
  delete document.querySelector("#fieldId").dataset.touched;
  document.querySelector("#fieldMinutes").value = 5;
  document.querySelector("#fieldPublished").value = "true";
  selectedCoverFile = null;
  selectedCoverUrl = "";
  releaseCoverPreviewUrl();
  document.querySelector("#fieldCoverImage").value = "";
  setCoverUploadPreview("", "");
  document.querySelector("#formMode").textContent = "ARTIKEL BARU";
  document.querySelector("#editorTitle").textContent = "Tulis artikel";
  document.querySelector("#saveArticle").textContent = "Simpan artikel";
  document.querySelector("#deleteArticle").hidden = true;
  updateList();
}
function loadArticle(id) {
  const item = managedArticles.find(article => article.id === id);
  if (!item) return;
  editingId = id;
  document.querySelector("#fieldTitle").value = item.title || "";
  document.querySelector("#fieldId").value = item.id || "";
  document.querySelector("#fieldCategory").value = item.category || "Teknologi";
  document.querySelector("#fieldAuthor").value = item.author || "";
  document.querySelector("#fieldMinutes").value = item.minutes || 5;
  document.querySelector("#fieldCover").value = item.cover || "tech";
  selectedCoverFile = null;
  selectedCoverUrl = item.coverUrl || "";
  releaseCoverPreviewUrl();
  document.querySelector("#fieldCoverImage").value = "";
  setCoverUploadPreview(selectedCoverUrl, selectedCoverUrl ? "Foto sampul sudah tersimpan." : "");
  document.querySelector("#fieldPublished").value = String(item.is_published !== false);
  document.querySelector("#fieldExcerpt").value = item.excerpt || "";
  document.querySelector("#fieldDeck").value = item.deck || "";
  document.querySelector("#fieldBody").value = bodyToEditor(item.body);
  document.querySelector("#fieldSources").value = sourcesToEditor(item.sources);
  document.querySelector("#formMode").textContent = "EDIT ARTIKEL";
  document.querySelector("#editorTitle").textContent = "Perbarui artikel";
  document.querySelector("#saveArticle").textContent = "Simpan perubahan";
  document.querySelector("#deleteArticle").hidden = false;
  updateList();
}
function readForm() {
  const title = document.querySelector("#fieldTitle").value.trim();
  const id = slugify(document.querySelector("#fieldId").value);
  const sourcesText = document.querySelector("#fieldSources").value;
  const sources = editorToSources(sourcesText);
  const requestedSourceCount = sourcesText.split(/\r?\n/).filter(line => line.trim()).length;
  if (requestedSourceCount && sources.length !== requestedSourceCount) throw new Error("Periksa format sumber: judul | https://alamat-sumber.");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error("ID artikel hanya boleh berisi huruf kecil, angka, dan tanda hubung.");
  if (managedArticles.some(item => item.id === id && item.id !== editingId)) throw new Error("ID ini sudah digunakan. Pilih ID lain.");
  const old = managedArticles.find(item => item.id === editingId);
  const now = new Date();
  const dateValue = old?.dateValue || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const date = old?.date || new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(now);
  const isPublished = document.querySelector("#fieldPublished").value === "true";
  const article = { id, title, category: document.querySelector("#fieldCategory").value, cover: document.querySelector("#fieldCover").value, coverUrl: selectedCoverUrl, date, dateValue, minutes: Number(document.querySelector("#fieldMinutes").value), reads: old?.reads || 0, author: document.querySelector("#fieldAuthor").value.trim(), initials: document.querySelector("#fieldAuthor").value.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || "").join(""), avatar: old?.avatar || "#dcebcf", excerpt: document.querySelector("#fieldExcerpt").value.trim(), deck: document.querySelector("#fieldDeck").value.trim(), body: editorToBody(document.querySelector("#fieldBody").value), sources, is_published: isPublished, published_at: isPublished ? (old?.is_published && old.published_at ? old.published_at : now.toISOString()) : null };
  if (!validArticleRecord(article)) throw new Error("Artikel melebihi batas atau memuat data yang tidak valid. Periksa panjang isi, sumber HTTPS, ID, dan foto sampul.");
  return article;
}
async function saveForm(event) {
  event.preventDefault();
  try {
    const item = readForm();
    if (cloudAdminMode) {
      if (selectedCoverFile) {
        item.coverUrl = await window.RuangInfoCloud.uploadCover(item.id, selectedCoverFile);
        selectedCoverUrl = item.coverUrl;
      }
      await window.RuangInfoCloud.saveArticle(item);
      managedArticles = await window.RuangInfoCloud.listArticles({ includeDrafts: true });
      writeArticles();
      editingId = item.id;
      loadArticle(item.id);
      document.querySelector("#formMode").textContent = "TERSIMPAN DI DATABASE";
      showAdminToast(item.is_published ? "Artikel diterbitkan ke database." : "Draf tersimpan di database.");
      return;
    }
    if (selectedCoverFile) throw new Error("Unggah foto sampul memerlukan akun admin dan konfigurasi Supabase Storage.");
    if (editingId) managedArticles = managedArticles.map(article => article.id === editingId ? item : article);
    else managedArticles.unshift(item);
    editingId = item.id;
    writeArticles();
    document.querySelector("#formMode").textContent = "TERSIMPAN DI BROWSER";
    document.querySelector("#editorTitle").textContent = "Artikel siap dibaca";
    document.querySelector("#saveArticle").textContent = "Simpan perubahan";
    document.querySelector("#deleteArticle").hidden = false;
    updateList();
    showAdminToast("Artikel tersimpan di browser ini. Masuk sebagai admin untuk menyimpan ke database.");
  } catch (error) { showAdminToast(error.message); }
}
function formToPreview() {
  if (!document.querySelector("#articleForm").reportValidity()) return;
  let item;
  try { item = readForm(); } catch (error) { showAdminToast(error.message); return; }
  const content = item.body.map(block => block.startsWith("<h3>") ? `<h2>${escapeAdmin(block.slice(4, -5))}</h2>` : `<p>${escapeAdmin(block)}</p>`).join("");
  document.querySelector("#previewContent").innerHTML = `<div class="preview-content"><div class="preview-meta">${escapeAdmin(item.category)} · ${item.minutes} menit baca · ${escapeAdmin(item.date)}</div><div class="preview-cover cover-${escapeAdmin(item.cover)}">${editorCoverMarkup(item)}</div><h1>${escapeAdmin(item.title)}</h1><p class="preview-deck">${escapeAdmin(item.deck)}</p><div class="preview-body">${content}</div></div>`;
  document.querySelector("#previewDialog").showModal();
}

document.querySelector("#articleSearch").addEventListener("input", updateList);
document.querySelector("#adminArticleList").addEventListener("click", event => { const item = event.target.closest("[data-edit]"); if (item) loadArticle(item.dataset.edit); });
document.querySelector("#newArticle").addEventListener("click", resetForm);
document.querySelector("#fieldTitle").addEventListener("input", event => { if (!editingId && !document.querySelector("#fieldId").dataset.touched) document.querySelector("#fieldId").value = slugify(event.target.value); });
document.querySelector("#fieldId").addEventListener("input", event => { event.target.dataset.touched = "true"; event.target.value = slugify(event.target.value); });
document.querySelector("#fieldCoverImage").addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
  if (!allowedTypes.has(file.type)) {
    event.target.value = "";
    showAdminToast("Pilih foto JPEG, PNG, WebP, atau AVIF.");
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    event.target.value = "";
    showAdminToast("Ukuran foto maksimal 5 MB.");
    return;
  }
  releaseCoverPreviewUrl();
  selectedCoverFile = file;
  coverPreviewObjectUrl = URL.createObjectURL(file);
  setCoverUploadPreview(coverPreviewObjectUrl, `Foto dipilih (${(file.size / 1024 / 1024).toFixed(1)} MB). Unggah saat artikel disimpan.`);
});
document.querySelector("#removeCoverImage").addEventListener("click", () => {
  selectedCoverFile = null;
  selectedCoverUrl = "";
  releaseCoverPreviewUrl();
  document.querySelector("#fieldCoverImage").value = "";
  setCoverUploadPreview("", "Foto sampul dihapus dari artikel. Simpan perubahan untuk menerapkan.");
});
document.querySelector("#articleForm").addEventListener("submit", saveForm);
document.querySelector("#deleteArticle").addEventListener("click", async () => {
  if (!editingId || !confirm(cloudAdminMode ? "Hapus artikel ini dari database? Tindakan ini tidak dapat dibatalkan." : "Hapus artikel ini dari penyimpanan browser?")) return;
  if (cloudAdminMode) {
    try {
      await window.RuangInfoCloud.deleteArticle(editingId);
      managedArticles = await window.RuangInfoCloud.listArticles({ includeDrafts: true });
      writeArticles();
      pruneSavedArticles();
      resetForm();
      showAdminToast("Artikel dihapus dari database.");
    } catch (error) { showAdminToast(error.message || "Artikel tidak dapat dihapus."); }
    return;
  }
  managedArticles = managedArticles.filter(article => article.id !== editingId);
  writeArticles();
  pruneSavedArticles();
  resetForm();
  showAdminToast("Artikel dihapus dari browser ini.");
});
document.querySelector("#previewArticle").addEventListener("click", formToPreview);
document.querySelector("#closePreview").addEventListener("click", () => document.querySelector("#previewDialog").close());
document.querySelector("#previewDialog").addEventListener("click", event => { if (event.target.id === "previewDialog") event.currentTarget.close(); });
document.querySelector("#exportArticles").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(managedArticles, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "ruanginfo-artikel.json";
  link.click();
  URL.revokeObjectURL(url);
  showAdminToast("Cadangan artikel diunduh.");
});
document.querySelector("#importFile").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error("Berkas impor maksimal 2 MB.");
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed) || parsed.length > 100 || parsed.some(item => !validArticleRecord({ ...item, sources: item.sources || referenceMap[item.id] || [] }))) throw new Error("Format artikel tidak valid atau melebihi batas 100 artikel. Periksa isi, panjang teks, kategori, URL, dan ukuran berkas.");
    const ids = parsed.map(item => item.id);
    if (new Set(ids).size !== ids.length) throw new Error("Ada ID artikel yang duplikat.");
    managedArticles = parsed.map(item => ({ ...item, is_published: item.is_published !== false, sources: item.sources || referenceMap[item.id] || [] }));
    if (cloudAdminMode) {
      for (const item of managedArticles) await window.RuangInfoCloud.saveArticle(item);
      managedArticles = await window.RuangInfoCloud.listArticles({ includeDrafts: true });
    }
    writeArticles();
    pruneSavedArticles();
    resetForm();
    showAdminToast(`${managedArticles.length} artikel ${cloudAdminMode ? "disimpan ke database" : "diimpor ke browser"}.`);
  } catch (error) { showAdminToast(error.message || "Berkas JSON tidak dapat dibaca."); }
  event.target.value = "";
});
document.querySelector("#resetArticles").addEventListener("click", async () => {
  const message = cloudAdminMode
    ? "Pulihkan artikel contoh ke database? Artikel contoh yang ada akan diperbarui, artikel lain tidak dihapus."
    : "Pulihkan artikel contoh? Artikel yang dibuat di browser ini akan diganti.";
  if (!confirm(message)) return;
  managedArticles = baseArticles.map(item => ({ ...item, is_published: true, sources: referenceMap[item.id] || [] }));
  if (cloudAdminMode) {
    try {
      for (const item of managedArticles) await window.RuangInfoCloud.saveArticle(item);
      managedArticles = await window.RuangInfoCloud.listArticles({ includeDrafts: true });
    } catch (error) { showAdminToast(error.message || "Artikel contoh tidak dapat dipulihkan ke database."); return; }
  } else localStorage.removeItem(adminKeys.articles);
  writeArticles();
  pruneSavedArticles();
  resetForm();
  showAdminToast(cloudAdminMode ? "Artikel contoh dipulihkan di database." : "Artikel contoh dipulihkan.");
});

updateList();

async function initializeEditor() {
  const cloud = window.RuangInfoCloud;
  const note = document.querySelector("#editorScopeNote");
  if (!cloud?.configured) {
    note.textContent = "Editor lokal: perubahan tersimpan di browser ini saja. Hubungkan Supabase dan masuk sebagai admin untuk mengelola konten bersama.";
    return;
  }
  try {
    const user = await cloud.getUser();
    cloudAdminMode = Boolean(user && await cloud.isAdmin());
    if (cloudAdminMode) {
      managedArticles = await cloud.listArticles({ includeDrafts: true });
      writeArticles();
      note.textContent = "Terhubung ke database. Artikel dan draf yang kamu kelola dibagikan melalui website.";
      updateList();
    } else {
      managedArticles = readManagedArticles().filter(item => item.is_published !== false);
      updateList();
      note.textContent = "Database terhubung, tetapi akun ini belum memiliki peran admin. Perubahan editor saat ini hanya disimpan di browser ini.";
    }
  } catch (error) {
    note.textContent = `Database belum dapat dimuat (${error.message}). Editor tetap memakai data browser.`;
  }
}

initializeEditor();
window.addEventListener("ruanginfo:auth-changed", initializeEditor);
