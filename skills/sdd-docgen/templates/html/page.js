const KEY = "{{storage_key}}";
const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
for (const box of document.querySelectorAll("input[data-k]")) {
  box.checked = !!saved[box.dataset.k];
  box.addEventListener("change", () => { saved[box.dataset.k] = box.checked; localStorage.setItem(KEY, JSON.stringify(saved)); });
}

const links = [...document.querySelectorAll("aside a")];
const heads = links.map((a) => document.getElementById(a.getAttribute("href").slice(1)));
const spy = () => {
  let i = 0;
  heads.forEach((h, n) => { if (h && h.getBoundingClientRect().top < 120) i = n; });
  links.forEach((a, n) => a.classList.toggle("on", n === i));
};
addEventListener("scroll", spy, { passive: true }); spy();

const ov = document.getElementById("overlay"), stage = ov.querySelector(".stage");
let svg, scale = 1, base = 1;
const apply = () => { svg.style.width = base * scale + "px"; svg.style.maxWidth = "none"; svg.style.height = "auto"; };
const fit = () => { scale = Math.max(0.1, (stage.clientWidth - 32) / base); apply(); };
document.addEventListener("click", (e) => {
  const z = e.target.closest(".zoom");
  if (z) {
    svg = z.parentElement.querySelector("svg").cloneNode(true);
    const vb = svg.viewBox.baseVal;
    base = vb && vb.width ? vb.width : parseFloat(svg.getAttribute("width")) || 1000;
    stage.replaceChildren(svg); ov.classList.add("open"); scale = 1; apply();
    return;
  }
  const b = e.target.closest("#overlay [data-z]");
  if (!b) return;
  const k = b.dataset.z;
  if (k === "close") ov.classList.remove("open");
  else if (k === "in") { scale *= 1.25; apply(); }
  else if (k === "out") { scale /= 1.25; apply(); }
  else if (k === "100") { scale = 1; apply(); }
  else if (k === "fit") fit();
});
addEventListener("keydown", (e) => { if (e.key === "Escape") ov.classList.remove("open"); });
document.body.dataset.rendered = "true";
