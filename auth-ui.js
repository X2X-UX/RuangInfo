const accountToggle = document.querySelector("#accountToggle");
if (accountToggle) {
  document.body.insertAdjacentHTML("beforeend", `
    <div class="modal-backdrop account-backdrop" id="accountModal" hidden>
      <section class="account-dialog" role="dialog" aria-modal="true" aria-labelledby="accountTitle" aria-describedby="accountStatus">
        <button class="icon-button account-close" id="accountClose" aria-label="Tutup">×</button>
        <span class="section-kicker">AKUN PEMBACA</span>
        <h2 id="accountTitle">Simpan bacaanmu.</h2>
        <p class="account-intro">Masuk untuk menyinkronkan artikel tersimpan di perangkatmu.</p>
        <p class="account-status" id="accountStatus" role="status" aria-live="polite">Memeriksa koneksi…</p>
        <form class="account-form" id="accountForm">
          <label>Email<input id="accountEmail" type="email" autocomplete="email" required /></label>
          <label>Kata sandi<input id="accountPassword" type="password" autocomplete="current-password" minlength="8" required /></label>
          <div class="account-form-actions"><button class="button button-primary" type="submit" data-auth-mode="signin">Masuk</button><button class="button button-secondary" type="submit" data-auth-mode="signup">Buat akun</button></div>
        </form>
        <button class="button button-secondary account-signout" id="accountSignOut" hidden>Keluar</button>
      </section>
    </div>`);

  const modal = document.querySelector("#accountModal");
  const status = document.querySelector("#accountStatus");
  const form = document.querySelector("#accountForm");
  const signOutButton = document.querySelector("#accountSignOut");
  const cloud = window.RuangInfoCloud;

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("error", isError);
  }
  async function refreshAccount(user) {
    if (!cloud?.configured) {
      form.hidden = true;
      signOutButton.hidden = true;
      setStatus("Database belum terhubung. Isi URL dan publishable key di supabase-config.js.", true);
      return;
    }
    form.hidden = Boolean(user);
    signOutButton.hidden = !user;
    if (user) {
      document.querySelector("#accountTitle").textContent = "Akun terhubung.";
      setStatus(`${user.email} — bacaan tersimpan akan disinkronkan.`);
      accountToggle.title = user.email;
    } else {
      document.querySelector("#accountTitle").textContent = "Simpan bacaanmu.";
      setStatus("Masuk atau buat akun untuk menyinkronkan bacaan.");
      accountToggle.title = "Akun";
    }
  }

  accountToggle.addEventListener("click", async () => {
    modal.hidden = false;
    document.querySelector("#accountClose").focus();
    if (cloud?.configured) {
      try { await refreshAccount(await cloud.getUser()); }
      catch { setStatus("Tidak dapat memeriksa sesi akun. Coba lagi.", true); }
    } else await refreshAccount(null);
  });
  document.querySelector("#accountClose").addEventListener("click", () => { modal.hidden = true; });
  modal.addEventListener("click", event => { if (event.target === modal) modal.hidden = true; });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !modal.hidden) modal.hidden = true; });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!cloud?.configured) return refreshAccount(null);
    const submitter = event.submitter;
    const mode = submitter?.dataset.authMode || "signin";
    const email = document.querySelector("#accountEmail").value.trim();
    const password = document.querySelector("#accountPassword").value;
    submitter.disabled = true;
    setStatus(mode === "signup" ? "Membuat akun…" : "Masuk…");
    try {
      const result = mode === "signup" ? await cloud.signUp(email, password, email.split("@")[0]) : await cloud.signIn(email, password);
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) setStatus("Akun dibuat. Periksa email untuk konfirmasi sebelum masuk.");
      else {
        await refreshAccount(result.data.user || (await cloud.getUser()));
      }
    } catch (error) {
      setStatus(error.message || "Proses akun gagal. Periksa koneksi dan coba lagi.", true);
    } finally { submitter.disabled = false; }
  });
  signOutButton.addEventListener("click", async () => {
    try {
      const result = await cloud.signOut();
      if (result.error) throw result.error;
      await refreshAccount(null);
    } catch (error) { setStatus(error.message || "Tidak dapat keluar dari akun.", true); }
  });

  window.addEventListener("ruanginfo:auth-changed", async event => {
    try { await refreshAccount(event.detail?.session?.user || await cloud?.getUser()); }
    catch { setStatus("Tidak dapat memeriksa sesi akun.", true); }
  });
  cloud?.configured && cloud.getUser().then(refreshAccount).catch(() => setStatus("Tidak dapat memeriksa sesi akun.", true));
}
