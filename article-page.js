const articleStorageKey = "ruanginfo-articles";
const detailSources = window.RUANGINFO_SOURCES || {};
const detailCloud = window.RuangInfoCloud;
const validDetailAvatarColors = new Set(["dcebcf", "f4dfc5", "d6e5f0", "e5ddf1", "f5ded4", "d5ead7", "f1ddca"]);
let detailArticles = [];
let activeArticle = null;

function detailAvatarColorClass(value) {
  const color = String(value || "").replace(/^#/, "").toLowerCase();
  return `avatar-color-${validDetailAvatarColors.has(color) ? color : "dcebcf"}`;
}

function loadDetailArticles() {
  try {
    const stored = localStorage.getItem(articleStorageKey);
    const items = stored ? JSON.parse(stored) : window.RUANGINFO_ARTICLES;
    return (Array.isArray(items) ? items : window.RUANGINFO_ARTICLES).filter(item => item.is_published !== false).map(item => ({ ...item, sources: item.sources || detailSources[item.id] || [] }));
  } catch { return window.RUANGINFO_ARTICLES.filter(item => item.is_published !== false).map(item => ({ ...item, sources: detailSources[item.id] || [] })); }
}
function detailEscape(value) { return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]); }
function detailSlug(value) { return value.toLocaleLowerCase("id").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function detailCover(type) {
  const art = { tech: '<div class="art-device"><span></span></div>', business: '<div class="art-chart"><i></i><i></i><i></i><i></i><b>↗</b></div>', education: '<div class="art-book"><i></i><i></i></div>', science: '<div class="art-planet"></div>', lifestyle: '<div class="art-sun"></div>', environment: '<div class="art-leaf"></div>', culture: '<div class="art-arch"></div>' };
  const safeType = Object.hasOwn(art, type) ? type : "tech";
  return `<div class="cover-art cover-${safeType}" aria-hidden="true">${art[safeType]}</div>`;
}
function detailCoverMarkup(article) {
  try {
    const url = new URL(article.coverUrl);
    if (detailCloud?.isSafeCoverUrl(url.href)) return `<img class="cover-image" src="${detailEscape(url.href)}" alt="${detailEscape(article.title)}" />`;
  } catch {}
  return detailCover(article.cover);
}
function detailShowToast(message) {
  const toast = document.querySelector("#detailToast");
  toast.textContent = message;
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 2300);
}
function getLocalSaved() { try { const saved = JSON.parse(localStorage.getItem("ruanginfo-saved") || "[]"); return Array.isArray(saved) ? saved : []; } catch { return []; } }
function storeLocalSaved(ids) { try { localStorage.setItem("ruanginfo-saved", JSON.stringify(ids)); } catch {} }
function updateDetailSaveButton(saved) { document.querySelector("#detailSave").textContent = saved ? "Tersimpan ✓" : "Simpan artikel"; }

function renderDetail(article) {
  activeArticle = article;
  document.title = `${article.title} — RuangInfo`;
  document.querySelector("meta[name='description']").content = article.deck || article.excerpt;
  document.querySelector("#breadcrumbTitle").textContent = article.title;
  document.querySelector("#detailArticle").hidden = false;
  document.querySelector("#detailMeta").textContent = `${article.category} · ${article.minutes} menit baca · ${article.date}`;
  document.querySelector("#detailTitle").textContent = article.title;
  document.querySelector("#detailDeck").textContent = article.deck || article.excerpt;
  document.querySelector("#detailByline").innerHTML = `<span class="author-avatar ${detailAvatarColorClass(article.avatar)}">${detailEscape(article.initials || "RI")}</span><span>${detailEscape(article.author || "Tim RuangInfo")}</span>`;
  document.querySelector("#detailCover").className = "detail-cover";
  document.querySelector("#detailCover").innerHTML = detailCoverMarkup(article);

  const toc = [];
  const body = (Array.isArray(article.body) ? article.body : String(article.body || "").split(/\n\s*\n/)).map((paragraph, index) => {
    const heading = String(paragraph).match(/^<h3>([\s\S]*?)<\/h3>$/i);
    if (heading) {
      const title = heading[1].replace(/<[^>]*>/g, "");
      const id = `bagian-${index}-${detailSlug(title)}`;
      toc.push({ title, id });
      return `<h2 id="${id}">${detailEscape(title)}</h2>`;
    }
    return `<p>${detailEscape(paragraph).replace(/\n/g, "<br>")}</p>`;
  }).join("");
  document.querySelector("#detailBody").innerHTML = body;
  document.querySelector("#tableOfContents").innerHTML = toc.length ? toc.map(item => `<a href="#${item.id}">${detailEscape(item.title)}</a>`).join("") : '<span class="toc-empty">Bacaan singkat tanpa subbagian.</span>';

  const sourceList = document.querySelector("#sourceList");
  const validSources = (Array.isArray(article.sources) ? article.sources : []).filter(source => { try { const url = new URL(source.url); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; } });
  document.querySelector("#sourcesSection").hidden = !validSources.length;
  sourceList.innerHTML = validSources.map(source => `<li><a href="${detailEscape(source.url)}" target="_blank" rel="noopener noreferrer">${detailEscape(source.title || source.url)} ↗</a></li>`).join("");

  const related = detailArticles.filter(item => item.id !== article.id && item.category === article.category).slice(0, 2);
  const relatedItems = related.length ? related : detailArticles.filter(item => item.id !== article.id).slice(0, 2);
  document.querySelector("#relatedGrid").innerHTML = relatedItems.map(item => `<a href="article.html?id=${encodeURIComponent(item.id)}" class="article-card related-card"><div class="article-cover">${detailCoverMarkup(item)}<span class="cover-tag">${detailEscape(item.category)}</span></div><div class="article-info"><div class="article-meta"><span class="meta-category">${detailEscape(item.category)}</span><span class="meta-separator"></span><span>${Number(item.minutes) || 5} menit baca</span></div><h3>${detailEscape(item.title)}</h3></div></a>`).join("");

  updateDetailSaveButton(getLocalSaved().includes(article.id));
  const structuredData = { "@context": "https://schema.org", "@type": "Article", headline: article.title, description: article.deck || article.excerpt, author: { "@type": "Person", name: article.author || "Tim RuangInfo" }, datePublished: article.dateValue || undefined, publisher: { "@type": "Organization", name: "RuangInfo" }, mainEntityOfPage: location.href };
  const jsonLd = document.createElement("script");
  jsonLd.type = "application/ld+json";
  jsonLd.textContent = JSON.stringify(structuredData);
  document.head.appendChild(jsonLd);
}

async function refreshDetailBookmarks() {
  if (!detailCloud?.configured || !activeArticle) return;
  try {
    const user = await detailCloud.getUser();
    if (!user) { updateDetailSaveButton(getLocalSaved().includes(activeArticle.id)); return; }
    const ids = await detailCloud.getSavedArticleIds();
    const saved = ids.includes(activeArticle.id);
    updateDetailSaveButton(saved);
    const local = getLocalSaved().filter(id => detailArticles.some(item => item.id === id));
    if (local.includes(activeArticle.id) && !saved) await detailCloud.setSavedArticle(activeArticle.id, true);
    storeLocalSaved([...new Set([...ids, ...local])]);
  } catch { detailShowToast("Bookmark akun belum dapat disinkronkan."); }
}

document.querySelector("#detailYear").textContent = new Date().getFullYear();
document.querySelector("#detailThemeToggle").addEventListener("click", () => {
  const dark = document.body.classList.toggle("dark");
  try { localStorage.setItem("ruanginfo-theme", dark ? "dark" : "light"); } catch {}
  document.querySelector("meta[name='theme-color']").content = dark ? "#141b19" : "#f7f7f3";
});
try { if (localStorage.getItem("ruanginfo-theme") === "dark") document.body.classList.add("dark"); } catch {}

document.querySelector("#detailSave").addEventListener("click", async () => {
  if (!activeArticle) return;
  const previous = getLocalSaved();
  const saved = previous.includes(activeArticle.id);
  if (detailCloud?.configured) {
    try {
      const user = await detailCloud.getUser();
      if (user) await detailCloud.setSavedArticle(activeArticle.id, !saved);
    } catch (error) { detailShowToast(error.message || "Bookmark belum dapat disinkronkan."); return; }
  }
  const next = saved ? previous.filter(id => id !== activeArticle.id) : [...previous, activeArticle.id];
  storeLocalSaved(next);
  updateDetailSaveButton(!saved);
  detailShowToast(!saved ? "Artikel disimpan untuk dibaca nanti" : "Artikel dihapus dari bacaan tersimpan");
});
document.querySelector("#detailShare").addEventListener("click", async () => {
  if (!activeArticle) return;
  const data = { title: activeArticle.title, text: activeArticle.deck || activeArticle.excerpt, url: location.href };
  try {
    if (navigator.share) await navigator.share(data);
    else if (navigator.clipboard) { await navigator.clipboard.writeText(data.url); detailShowToast("Tautan artikel disalin"); }
    else detailShowToast("Salin alamat halaman ini untuk membagikannya");
  } catch (error) { if (error.name !== "AbortError") detailShowToast("Artikel siap dibagikan"); }
});

async function initializeArticlePage() {
  document.querySelector("#detailNotFound").hidden = true;
  const detailId = new URL(location.href).searchParams.get("id") || new URL(location.href).searchParams.get("article");
  detailArticles = loadDetailArticles();
  if (detailCloud?.configured) {
    try { detailArticles = await detailCloud.listArticles(); }
    catch { detailShowToast("Database tidak dapat dihubungi; konten lokal yang sudah terbit ditampilkan."); }
  }
  const article = detailArticles.find(item => item.id === detailId);
  if (article) renderDetail(article);
  else {
    document.querySelector("#detailNotFound").hidden = false;
    document.querySelector("#breadcrumbTitle").textContent = "Tidak ditemukan";
  }
  await refreshDetailBookmarks();
}
window.addEventListener("ruanginfo:auth-changed", refreshDetailBookmarks);
initializeArticlePage();
