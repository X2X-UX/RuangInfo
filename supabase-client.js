(function () {
  const config = window.RUANGINFO_SUPABASE || {};
  let projectUrlIsValid = false;
  try {
    const projectUrl = new URL(config.url);
    projectUrlIsValid = projectUrl.protocol === "https:" && Boolean(projectUrl.host);
  } catch {}
  const configured = Boolean(window.supabase?.createClient && projectUrlIsValid && typeof config.publishableKey === "string" && config.publishableKey.trim() && !config.publishableKey.includes("YOUR_"));
  const client = configured ? window.supabase.createClient(config.url, config.publishableKey) : null;

  function isSafeCoverUrl(value) {
    if (!projectUrlIsValid || typeof value !== "string") return false;
    try {
      const url = new URL(value);
      const projectUrl = new URL(config.url);
      const queryIsSafe = [...url.searchParams.entries()].every(([key, parameter]) => key === "v" && /^\d{1,16}$/.test(parameter));
      return url.protocol === "https:" && url.origin === projectUrl.origin && !url.username && !url.password
        && value.length <= 2048 && !url.hash && queryIsSafe
        && /^\/storage\/v1\/object\/public\/ruanginfo-covers\/[a-z0-9]+(?:-[a-z0-9]+)*\/cover$/.test(url.pathname);
    } catch { return false; }
  }

  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(date);
  }

  function mapArticle(row) {
    const categoryRecord = Array.isArray(row.categories) ? row.categories[0] : row.categories;
    const categoryNames = { teknologi: "Teknologi", bisnis: "Bisnis", pendidikan: "Pendidikan", sains: "Sains", "gaya-hidup": "Gaya Hidup" };
    const sources = Array.isArray(row.article_sources) ? [...row.article_sources].sort((a, b) => a.position - b.position) : [];
    const dateValue = (row.published_at || row.created_at || "").slice(0, 10);
    return {
      id: row.id,
      title: row.title,
      coverUrl: row.cover_url || "",
      excerpt: row.excerpt || "",
      deck: row.deck || "",
      body: Array.isArray(row.body) ? row.body : [],
      category: categoryRecord?.name || categoryNames[row.category_slug] || "Teknologi",
      cover: row.cover || "tech",
      date: formatDate(row.published_at || row.created_at),
      dateValue,
      minutes: row.reading_minutes || 5,
      reads: Number(row.read_count) || 0,
      author: row.author || "Tim RuangInfo",
      initials: row.author_initials || "RI",
      avatar: row.author_color || "#dcebcf",
      sources,
      is_published: Boolean(row.is_published),
      published_at: row.published_at || null
    };
  }

  async function getUser() {
    if (!client) return null;
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) return null;
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    return data.user;
  }

  async function listArticles({ includeDrafts = false } = {}) {
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    let query = client.from("articles")
      .select("id,title,excerpt,deck,body,category_slug,cover,cover_url,author,author_initials,author_color,reading_minutes,published_at,created_at,read_count,is_published,categories(name),article_sources(title,url,position)")
      .order("published_at", { ascending: false, nullsFirst: false });
    if (!includeDrafts) query = query.eq("is_published", true);
    const { data, error } = await query;
    if (error) throw error;
    return (data || []).map(mapArticle);
  }

  async function getSavedArticleIds() {
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    const user = await getUser();
    if (!user) return [];
    const { data, error } = await client.from("saved_articles").select("article_id");
    if (error) throw error;
    return (data || []).map(row => row.article_id);
  }

  async function setSavedArticle(articleId, saved) {
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    const user = await getUser();
    if (!user) throw new Error("Masuk untuk menyinkronkan bacaan tersimpan.");
    const query = client.from("saved_articles");
    const result = saved
      ? await query.upsert({ user_id: user.id, article_id: articleId }, { onConflict: "user_id,article_id", ignoreDuplicates: true })
      : await query.delete().eq("user_id", user.id).eq("article_id", articleId);
    if (result.error) throw result.error;
  }

  async function isAdmin() {
    const user = await getUser();
    return user?.app_metadata?.role === "admin";
  }

  async function saveArticle(article) {
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    if (!(await isAdmin())) throw new Error("Akun ini belum memiliki hak editor.");
    const categorySlug = article.category.toLocaleLowerCase("id").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const fallbackPublishedAt = /^\d{4}-\d{2}-\d{2}$/.test(article.dateValue || "") ? `${article.dateValue}T12:00:00+07:00` : new Date().toISOString();
    const publishedAt = article.is_published ? (article.published_at || fallbackPublishedAt) : null;
    const record = {
      id: article.id,
      title: article.title,
      excerpt: article.excerpt,
      deck: article.deck,
      body: article.body,
      category_slug: categorySlug,
      cover: article.cover,
      cover_url: article.coverUrl || null,
      author: article.author,
      author_initials: article.initials,
      author_color: article.avatar,
      reading_minutes: article.minutes,
      is_published: Boolean(article.is_published),
      published_at: publishedAt
    };
    const { error: articleError } = await client.from("articles").upsert(record, { onConflict: "id" });
    if (articleError) throw articleError;

    const references = (article.sources || []).map((source, index) => ({ article_id: article.id, title: source.title, url: source.url, position: index + 1 }));
    if (references.length) {
      const { error: sourceError } = await client.from("article_sources").upsert(references, { onConflict: "article_id,position" });
      if (sourceError) throw sourceError;
      const { error: staleError } = await client.from("article_sources").delete().eq("article_id", article.id).gt("position", references.length);
      if (staleError) throw staleError;
    } else {
      const { error: sourceError } = await client.from("article_sources").delete().eq("article_id", article.id);
      if (sourceError) throw sourceError;
    }
    return mapArticle({ ...record, categories: { name: article.category }, article_sources: references, created_at: article.published_at });
  }

  async function uploadCover(articleId, file) {
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    if (!(await isAdmin())) throw new Error("Masuk dengan akun admin untuk mengunggah sampul.");
    if (typeof articleId !== "string" || articleId.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(articleId)) throw new Error("ID artikel tidak valid untuk nama berkas sampul.");
    if (!file || typeof file.slice !== "function") throw new Error("Pilih berkas gambar terlebih dahulu.");
    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
    if (!allowedTypes.has(file.type)) throw new Error("Format sampul harus JPEG, PNG, WebP, atau AVIF.");
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error("Ukuran sampul harus lebih dari 0 dan maksimal 5 MB.");
    const signature = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const avifBrands = [String.fromCharCode(...signature.slice(8, 12)), String.fromCharCode(...signature.slice(16, 20))];
    const matchesType = file.type === "image/jpeg"
      ? signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
      : file.type === "image/png"
        ? [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => signature[index] === byte)
        : file.type === "image/webp"
          ? String.fromCharCode(...signature.slice(0, 4)) === "RIFF" && String.fromCharCode(...signature.slice(8, 12)) === "WEBP"
          : signature.length >= 12 && String.fromCharCode(...signature.slice(4, 8)) === "ftyp"
            && avifBrands.some(brand => ["avif", "avis"].includes(brand));
    if (!matchesType) throw new Error("Isi berkas tidak cocok dengan format gambar yang dipilih.");
    const path = `${articleId}/cover`;
    const { error } = await client.storage.from("ruanginfo-covers").upload(path, file, {
      cacheControl: "60",
      contentType: file.type,
      upsert: true
    });
    if (error) throw error;
    const { data } = client.storage.from("ruanginfo-covers").getPublicUrl(path);
    return `${data.publicUrl}?v=${Date.now()}`;
  }

  async function deleteArticle(articleId) {
    if (!client) throw new Error("Supabase belum dikonfigurasi.");
    if (!(await isAdmin())) throw new Error("Akun ini belum memiliki hak editor.");
    const { error } = await client.from("articles").delete().eq("id", articleId);
    if (error) throw error;
  }

  if (client) {
    client.auth.onAuthStateChange((event, session) => {
      window.dispatchEvent(new CustomEvent("ruanginfo:auth-changed", { detail: { event, session } }));
    });
  }

  window.RuangInfoCloud = {
    configured,
    client,
    isSafeCoverUrl,
    getUser,
    listArticles,
    getSavedArticleIds,
    setSavedArticle,
    isAdmin,
    saveArticle,
    uploadCover,
    deleteArticle,
    signIn: (email, password) => client.auth.signInWithPassword({ email, password }),
    signUp: (email, password, displayName) => client.auth.signUp({ email, password, options: { data: { display_name: displayName } } }),
    signOut: () => client.auth.signOut(),
    onAuthStateChange: callback => client.auth.onAuthStateChange(callback)
  };
})();
