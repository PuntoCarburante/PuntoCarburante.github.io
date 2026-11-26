const menu = document.querySelector("#menu-laterale");
const apri = document.querySelector(".menu-apri");

apri.addEventListener("click", () => {
  menu.showModal();
  apri.setAttribute("aria-expanded", "true");
});

menu.addEventListener("close", () => {
  apri.setAttribute("aria-expanded", "false");
});

menu.addEventListener("click", (evento) => {
  if (evento.target.closest("nav a")) {
    menu.close();
    return;
  }
  if (evento.target !== menu) return;
  const riquadro = menu.getBoundingClientRect();
  if (evento.clientX < riquadro.left || evento.clientX > riquadro.right ||
      evento.clientY < riquadro.top || evento.clientY > riquadro.bottom) {
    menu.close();
  }
});
