let installPromptEvent;
const installButton = document.querySelector("#installButton");
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPromptEvent = event;
  if (installButton) installButton.hidden = false;
});
installButton?.addEventListener("click", async () => {
  if (!installPromptEvent) return;
  try {
    installPromptEvent.prompt();
    await installPromptEvent.userChoice;
  } catch {
    // The browser can dismiss or reject the install prompt.
  } finally {
    installPromptEvent = null;
    installButton.hidden = true;
  }
});
window.addEventListener("appinstalled", () => { if (installButton) installButton.hidden = true; });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
