// Mobile menu: the only script the shell needs.
(function () {
  const sidebar = document.getElementById("sidebar");
  const scrim = document.getElementById("scrim");
  const button = document.getElementById("menu-button");
  if (!sidebar || !button) return;
  function set(open) {
    sidebar.dataset.open = String(open);
    scrim.classList.toggle("hidden", !open);
    button.setAttribute("aria-expanded", String(open));
  }
  button.addEventListener("click", () => set(sidebar.dataset.open !== "true"));
  scrim.addEventListener("click", () => set(false));
  document.addEventListener("keydown", (e) => e.key === "Escape" && set(false));
})();

// Fill the login form from the demo accounts list.
document.addEventListener("click", function (e) {
  const pick = e.target.closest("[data-fill-login]");
  if (!pick) return;
  const user = document.getElementById("id_username");
  const pass = document.getElementById("id_password");
  if (user) user.value = pick.dataset.fillLogin;
  if (pass) { pass.value = pick.dataset.password; pass.focus(); }
});
