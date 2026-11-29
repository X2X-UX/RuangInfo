const storage = { saved: "ruanginfo-saved", theme: "ruanginfo-theme", newsletter: "ruanginfo-newsletter", articles: "ruanginfo-articles" };
const builtInArticles = window.RUANGINFO_ARTICLES || [];
const sourceMap = window.RUANGINFO_SOURCES || {};
const validCategories = new Set(["Teknologi", "Bisnis", "Pendidikan", "Sains", "Gaya Hidup"]);
const validCovers = new Set(["tech", "business", "education", "science", "lifestyle", "environment", "culture"]);
const validAvatarColors = new Set(["dcebcf", "f4dfc5", "d6e5f0", "e5ddf1", "f5ded4", "d5ead7", "f1ddca"]);
function avatarColorClass(value) {
  const color = String(value || "").replace(/^#/, "").toLowerCase();
  return `avatar-color-${validAvatarColors.has(color) ? color : "dcebcf"}`;
}
function normalizeArticle(article) {
  if (!article || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(article.id || "")) || !validCategories.has(article.category)) return null;
  const avatar = /^#[\da-f]{6}$/i.test(String(article.avatar || "")) ? article.avatar : "#dcebcf";
  return { ...article, id: String(article.id), cover: validCovers.has(article.cover) ? article.cover : "tech", coverUrl: typeof article.coverUrl === "string" ? article.coverUrl : "", title: String(article.title || "Tanpa judul"), category: String(article.category), date: String(article.date || ""), dateValue: /^\d{4}-\d{2}-\d{2}$/.test(String(article.dateValue || "")) ? article.dateValue : "1970-01-01", minutes: Math.max(1, Number(article.minutes) || 1), reads: Math.max(0, Number(article.reads) || 0), author: String(article.author || "Tim RuangInfo"), initials: String(article.initials || "RI"), avatar, excerpt: String(article.excerpt || ""), deck: String(article.deck || ""), body: Array.isArray(article.body) ? article.body.filter(part => typeof part === "string") : [], sources: Array.isArray(article.sources) ? article.sources : sourceMap[article.id] || [] };
}
function readArticles() { try { const saved = localStorage.getItem(storage.articles); const parsed = saved ? JSON.parse(saved) : builtInArticles; return (Array.isArray(parsed) ? parsed : builtInArticles).map(normalizeArticle).filter(Boolean); } catch { return builtInArticles.map(normalizeArticle).filter(Boolean); } }
let articles = readArticles().filter(article => article.is_published !== false);
const state = { category: "Semua", query: "", savedOnly: false, visibleCount: 6, sort: "latest", activeArticle: null };
const grid = document.querySelector("#articleGrid");
const emptyState = document.querySelector("#emptyState");
const loadMoreButton = document.querySelector("#loadMore");
const searchPanel = document.querySelector("#searchPanel");
const searchInput = document.querySelector("#searchInput");
const toast = document.querySelector("#toast");
let savedIds = readSaved();
let toastTimer;

function readSaved() {
  try {
    const data = JSON.parse(localStorage.getItem(storage.saved) || "[]");
    if (!Array.isArray(data)) return [];
    const valid = data.filter(id => typeof id === "string" && articles.some(article => article.id === id));
    if (valid.length !== data.length) localStorage.setItem(storage.saved, JSON.stringify(valid));
    return valid;
  } catch { return []; }
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function coverArt(type) {
  const art = { tech: '<div class="art-device"><span></span></div>', business: '<div class="art-chart"><i></i><i></i><i></i><i></i><b>↗</b></div>', education: '<div class="art-book"><i></i><i></i></div>', science: '<div class="art-planet"></div>', lifestyle: '<div class="art-sun"></div>', environment: '<div class="art-leaf"></div>', culture: '<div class="art-arch"></div>' };
  const safeType = Object.hasOwn(art, type) ? type : "tech";
  return `<div class="cover-art cover-${safeType}" aria-hidden="true">${art[safeType]}</div>`;
}
function articleCoverMarkup(article) {
  try {
    const url = new URL(article.coverUrl);
    if (window.RuangInfoCloud?.isSafeCoverUrl(url.href)) return `<img class="cover-image" src="${escapeHtml(url.href)}" alt="${escapeHtml(article.title)}" loading="lazy" />`;
  } catch {}
  return coverArt(article.cover);
}
function getFilteredArticles() {
  const normalizedQuery = state.query.trim().toLocaleLowerCase("id");
  let result = articles.filter(article => {
    const matchesCategory = state.category === "Semua" || article.category === state.category;
    const matchesSaved = !state.savedOnly || savedIds.includes(article.id);
    const searchable = `${article.title} ${article.excerpt} ${article.category} ${article.author}`.toLocaleLowerCase("id");
    return matchesCategory && matchesSaved && (!normalizedQuery || searchable.includes(normalizedQuery));
  });
  if (state.sort === "popular") result.sort((a, b) => b.reads - a.reads);
  else if (state.sort === "az") result.sort((a, b) => a.title.localeCompare(b.title, "id"));
  else result.sort((a, b) => b.dateValue.localeCompare(a.dateValue));
  return result;
}
function updateSavedControls() {
  const count = document.querySelector("#savedCount");
  count.textContent = savedIds.length;
  count.hidden = savedIds.length === 0;
  const toggle = document.querySelector("#savedToggle");
  toggle.classList.toggle("active", state.savedOnly);
  toggle.setAttribute("aria-label", state.savedOnly ? "Lihat semua artikel" : "Lihat bacaan tersimpan");
  toggle.title = state.savedOnly ? "Tampilkan semua artikel" : "Bacaan tersimpan";
}
function articleMarkup(article) {
  const isSaved = savedIds.includes(article.id);
  return `<article class="article-card" tabindex="0" role="button" data-article="${escapeHtml(article.id)}" aria-label="Baca ${escapeHtml(article.title)}">
    <div class="article-cover">${articleCoverMarkup(article)}<span class="cover-tag">${escapeHtml(article.category)}</span><button class="bookmark-button${isSaved ? " is-saved" : ""}" data-save="${escapeHtml(article.id)}" aria-label="${isSaved ? "Hapus dari" : "Simpan ke"} bacaan tersimpan" aria-pressed="${isSaved}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h11v16l-5.5-3.8-5.5 3.8z"></path></svg></button></div>
    <div class="article-info"><div class="article-meta"><span class="meta-category">${escapeHtml(article.category)}</span><span class="meta-separator"></span><span>${article.minutes} menit baca</span><span class="meta-separator"></span><span>${escapeHtml(article.date)}</span></div><h3>${escapeHtml(article.title)}</h3><p class="article-excerpt">${escapeHtml(article.excerpt)}</p><div class="article-footer"><span class="author"><span class="author-avatar ${avatarColorClass(article.avatar)}">${escapeHtml(article.initials)}</span>${escapeHtml(article.author)}</span><span class="article-reads">${article.reads.toLocaleString("id-ID")} dibaca</span></div></div>
  </article>`;
}
function renderTrending() {
  const trending = [...articles].sort((a, b) => b.reads - a.reads).slice(0, 4);
  document.querySelector("#trendingList").innerHTML = trending.map((article, index) => `<li data-article="${escapeHtml(article.id)}" tabindex="0" role="button" aria-label="Baca ${escapeHtml(article.title)}"><span class="trending-number">0${index + 1}</span><span class="trending-copy"><h4>${escapeHtml(article.title)}</h4><span>${escapeHtml(article.category)} · ${article.minutes} menit</span></span></li>`).join("");
}
function renderArticles() {
  const results = getFilteredArticles();
  const totalChip = document.querySelector('.filter-chip[data-category="Semua"] span');
  totalChip.textContent = String(articles.length).padStart(2, "0");
  const visible = results.slice(0, state.visibleCount);
  grid.innerHTML = visible.map(articleMarkup).join("");
  grid.hidden = results.length === 0;
  emptyState.hidden = results.length !== 0;
  loadMoreButton.hidden = results.length <= state.visibleCount;
  const description = document.querySelector("#resultDescription");
  if (state.savedOnly) description.textContent = `${results.length} artikel tersimpan untuk dibaca nanti.`;
  else if (state.query) description.textContent = `${results.length} hasil untuk “${state.query}”.`;
  else description.textContent = "Cerita dan gagasan yang layak mendapat waktumu.";
  updateSavedControls();
}
function syncCategory(category) {
  state.category = category;
  state.visibleCount = 6;
  document.querySelectorAll(".filter-chip").forEach(button => {
    const selected = button.dataset.category === category;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  document.querySelectorAll(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.navCategory === category));
  renderArticles();
}
async function toggleSaved(id) {
  const wasSaved = savedIds.includes(id);
  const cloud = window.RuangInfoCloud;
  if (cloud?.configured) {
    try {
      const user = await cloud.getUser();
      if (user) await cloud.setSavedArticle(id, !wasSaved);
    } catch (error) {
      showToast(error.message || "Bacaan belum dapat disinkronkan.");
      return;
    }
  }
  savedIds = wasSaved ? savedIds.filter(item => item !== id) : [...savedIds, id];
  try { localStorage.setItem(storage.saved, JSON.stringify(savedIds)); } catch {}
  renderArticles();
  if (state.activeArticle?.id === id) updateModalSaveButton();
  showToast(wasSaved ? "Artikel dihapus dari bacaan tersimpan" : "Artikel disimpan untuk dibaca nanti");
}
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2400);
}
function openArticle(id) {
  const article = articles.find(item => item.id === id);
  if (!article) return;
  state.activeArticle = article;
  const modal = document.querySelector("#articleModal");
  const cover = document.querySelector("#modalCover");
  cover.className = `modal-cover cover-${validCovers.has(article.cover) ? article.cover : "tech"}`;
  cover.innerHTML = articleCoverMarkup(article);
  document.querySelector("#modalMeta").textContent = `${article.category.toLocaleUpperCase("id-ID")}  ·  ${article.minutes} MENIT BACA  ·  ${article.date}`;
  document.querySelector("#modalTitle").textContent = article.title;
  document.querySelector("#modalDeck").textContent = article.deck;
  document.querySelector("#modalByline").innerHTML = `<span class="author-avatar ${avatarColorClass(article.avatar)}">${escapeHtml(article.initials)}</span><span>${escapeHtml(article.author)} · RuangInfo</span>`;
  document.querySelector("#modalBody").innerHTML = article.body.map(paragraph => {
    const heading = paragraph.match(/^<h3>([\s\S]*?)<\/h3>$/i);
    return heading ? `<h3>${escapeHtml(heading[1])}</h3>` : `<p>${escapeHtml(paragraph)}</p>`;
  }).join("");
  updateModalSaveButton();
  modal.hidden = false;
  document.body.classList.add("modal-open");
  document.querySelector("#closeModal").focus();
}
function closeArticle() {
  document.querySelector("#articleModal").hidden = true;
  document.body.classList.remove("modal-open");
  state.activeArticle = null;
}
function updateModalSaveButton() {
  if (!state.activeArticle) return;
  const saved = savedIds.includes(state.activeArticle.id);
  document.querySelector("#modalSave").textContent = saved ? "Tersimpan ✓" : "Simpan artikel";
}

document.querySelector("#currentYear").textContent = new Date().getFullYear();
document.querySelector("#categoryFilters").addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (button) { state.savedOnly = false; updateSavedControls(); syncCategory(button.dataset.category); }
});
document.querySelectorAll(".nav-link").forEach(link => link.addEventListener("click", event => {
  event.preventDefault();
  state.savedOnly = false;
  updateSavedControls();
  syncCategory(link.dataset.navCategory);
  document.querySelector("#artikel").scrollIntoView({ behavior: "smooth" });
  document.querySelector("#mainNav").classList.remove("open");
  document.querySelector("#menuToggle").setAttribute("aria-expanded", "false");
  document.querySelector("#menuToggle").setAttribute("aria-label", "Buka menu");
}));
document.querySelector("#articleGrid").addEventListener("click", event => {
  const save = event.target.closest("[data-save]");
  if (save) { event.stopPropagation(); toggleSaved(save.dataset.save); return; }
  const card = event.target.closest("[data-article]");
  if (card) location.href = `article.html?id=${encodeURIComponent(card.dataset.article)}`;
});
document.querySelector("#articleGrid").addEventListener("keydown", event => {
  const card = event.target.closest(".article-card");
  if (card && (event.key === "Enter" || event.key === " ") && !event.target.closest("button")) { event.preventDefault(); location.href = `article.html?id=${encodeURIComponent(card.dataset.article)}`; }
});
document.querySelector("#trendingList").addEventListener("click", event => { const item = event.target.closest("[data-article]"); if (item) location.href = `article.html?id=${encodeURIComponent(item.dataset.article)}`; });
document.querySelector("#trendingList").addEventListener("keydown", event => { const item = event.target.closest("[data-article]"); if (item && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); location.href = `article.html?id=${encodeURIComponent(item.dataset.article)}`; } });
document.querySelector("#sortSelect").addEventListener("change", event => { state.sort = event.target.value; renderArticles(); });
document.querySelector("#loadMore").addEventListener("click", () => { state.visibleCount += 3; renderArticles(); });
document.querySelector("#savedToggle").addEventListener("click", () => {
  state.savedOnly = !state.savedOnly;
  state.category = "Semua";
  state.visibleCount = 6;
  state.query = "";
  searchInput.value = "";
  document.querySelector("#clearSearch").hidden = true;
  document.querySelectorAll(".filter-chip").forEach(button => { const selected = button.dataset.category === "Semua"; button.classList.toggle("selected", selected); button.setAttribute("aria-pressed", String(selected)); });
  document.querySelectorAll(".nav-link").forEach(link => link.classList.toggle("active", link.dataset.navCategory === "Semua"));
  renderArticles();
  document.querySelector("#artikel").scrollIntoView({ behavior: "smooth" });
});
document.querySelector("#searchToggle").addEventListener("click", () => {
  const willOpen = searchPanel.hidden;
  searchPanel.hidden = !willOpen;
  document.querySelector("#searchToggle").setAttribute("aria-expanded", String(willOpen));
  if (willOpen) searchInput.focus();
  else { searchInput.value = ""; state.query = ""; state.visibleCount = 6; document.querySelector("#clearSearch").hidden = true; renderArticles(); }
});
searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
  state.visibleCount = 9;
  state.savedOnly = false;
  document.querySelector("#clearSearch").hidden = state.query.length === 0;
  updateSavedControls();
  renderArticles();
});
document.querySelector("#clearSearch").addEventListener("click", () => { searchInput.value = ""; searchInput.dispatchEvent(new Event("input")); searchInput.focus(); });
document.querySelector("#menuToggle").addEventListener("click", event => {
  const nav = document.querySelector("#mainNav");
  const open = nav.classList.toggle("open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
  event.currentTarget.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu");
});
document.querySelector("#themeToggle").addEventListener("click", () => {
  const dark = document.body.classList.toggle("dark");
  try { localStorage.setItem(storage.theme, dark ? "dark" : "light"); } catch {}
  document.querySelector("#themeToggle").setAttribute("aria-label", dark ? "Aktifkan tema terang" : "Aktifkan tema gelap");
  document.querySelector("meta[name='theme-color']").content = dark ? "#141b19" : "#f7f7f3";
});
document.querySelector("#closeModal").addEventListener("click", closeArticle);
document.querySelector("#articleModal").addEventListener("click", event => { if (event.target.id === "articleModal") closeArticle(); });
document.querySelector("#modalSave").addEventListener("click", () => { if (state.activeArticle) toggleSaved(state.activeArticle.id); });
document.querySelector("#shareArticle").addEventListener("click", async () => {
  if (!state.activeArticle) return;
  const shareUrl = new URL(location.href);
  shareUrl.searchParams.set("article", state.activeArticle.id);
  const shareData = { title: state.activeArticle.title, text: state.activeArticle.deck, url: shareUrl.toString() };
  try {
    if (navigator.share) await navigator.share(shareData);
    else if (navigator.clipboard) { await navigator.clipboard.writeText(`${shareData.title} — ${shareData.url}`); showToast("Tautan artikel disalin"); }
    else showToast("Bagikan artikel ini dari alamat halaman");
  } catch (error) { if (error.name !== "AbortError") showToast("Artikel siap dibagikan"); }
});
document.querySelector("#resetFilters").addEventListener("click", () => {
  state.savedOnly = false;
  state.query = "";
  searchInput.value = "";
  document.querySelector("#clearSearch").hidden = true;
  syncCategory("Semua");
  updateSavedControls();
});
document.querySelector("#allTrending").addEventListener("click", event => { event.preventDefault(); state.sort = "popular"; document.querySelector("#sortSelect").value = "popular"; renderArticles(); document.querySelector("#artikel").scrollIntoView({ behavior: "smooth" }); });
window.addEventListener("storage", event => {
  if (event.key === storage.articles && !window.RuangInfoCloud?.configured) {
    articles = readArticles();
    savedIds = readSaved();
    renderTrending();
    renderArticles();
  }
});
document.querySelector("#newsletterForm").addEventListener("submit", event => {
  event.preventDefault();
  const email = document.querySelector("#newsletterEmail").value.trim();
  if (!email) return;
  let emails = [];
  try { emails = JSON.parse(localStorage.getItem(storage.newsletter) || "[]"); } catch {}
  if (!emails.includes(email)) { emails.push(email); try { localStorage.setItem(storage.newsletter, JSON.stringify(emails)); } catch {} }
  document.querySelector("#newsletterStatus").textContent = "Email dicatat di browser ini; newsletter belum dikirim.";
  document.querySelector("#newsletterEmail").value = "";
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (!document.querySelector("#articleModal").hidden) closeArticle();
    else if (!searchPanel.hidden) { searchPanel.hidden = true; document.querySelector("#searchToggle").setAttribute("aria-expanded", "false"); document.querySelector("#searchToggle").focus(); }
    else if (document.querySelector("#mainNav").classList.contains("open")) { document.querySelector("#mainNav").classList.remove("open"); document.querySelector("#menuToggle").setAttribute("aria-expanded", "false"); document.querySelector("#menuToggle").setAttribute("aria-label", "Buka menu"); }
  }
  if (event.key === "Tab" && !document.querySelector("#articleModal").hidden) {
    const modal = document.querySelector("#articleModal");
    const focusable = [...modal.querySelectorAll("button, a, input, [tabindex]:not([tabindex='-1'])")].filter(node => !node.disabled);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
});

try {
  if (localStorage.getItem(storage.theme) === "dark") { document.body.classList.add("dark"); document.querySelector("#themeToggle").setAttribute("aria-label", "Aktifkan tema terang"); document.querySelector("meta[name='theme-color']").content = "#141b19"; }
} catch {}
renderTrending();
renderArticles();
const sharedArticleId = new URL(location.href).searchParams.get("article");
if (sharedArticleId) openArticle(sharedArticleId);

async function loadCloudArticles() {
  const cloud = window.RuangInfoCloud;
  if (!cloud?.configured) return;
  try {
    articles = await cloud.listArticles();
    savedIds = readSaved();
    renderTrending();
    renderArticles();
  } catch (error) { showToast(error.message || "Database tidak dapat dihubungi; artikel lokal tetap ditampilkan."); }
  await syncCloudBookmarks();
}
async function syncCloudBookmarks() {
  const cloud = window.RuangInfoCloud;
  if (!cloud?.configured) return;
  try {
    const user = await cloud.getUser();
    if (!user) return;
    const remoteIds = await cloud.getSavedArticleIds();
    const validLocalIds = readSaved().filter(id => articles.some(article => article.id === id));
    const validRemoteIds = remoteIds.filter(id => articles.some(article => article.id === id));
    for (const id of validLocalIds) if (!validRemoteIds.includes(id)) await cloud.setSavedArticle(id, true);
    savedIds = [...new Set([...validRemoteIds, ...validLocalIds])];
    try { localStorage.setItem(storage.saved, JSON.stringify(savedIds)); } catch {}
    renderArticles();
  } catch (error) { showToast(error.message || "Bookmark belum dapat disinkronkan."); }
}
loadCloudArticles();
window.addEventListener("ruanginfo:auth-changed", syncCloudBookmarks);

