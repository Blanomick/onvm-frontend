// Fait grandir une zone de texte avec son contenu SANS la replier d'abord
// (le « height = auto » faisait sauter toute la discussion à chaque lettre).
let mirror = null;
const COPY = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "paddingTop", "paddingBottom", "paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth", "boxSizing", "whiteSpace", "wordBreak", "overflowWrap", "textIndent"];

export function autoGrow(ta, { min = 42, max = 120 } = {}) {
  if (!ta || typeof document === "undefined") return;
  if (!mirror) {
    mirror = document.createElement("textarea");
    mirror.setAttribute("aria-hidden", "true");
    mirror.tabIndex = -1;
    Object.assign(mirror.style, { position: "absolute", top: "-10000px", left: "-10000px", height: "0", minHeight: "0", maxHeight: "none", overflow: "hidden", visibility: "hidden", pointerEvents: "none" });
    document.body.appendChild(mirror);
  }
  const cs = window.getComputedStyle(ta);
  COPY.forEach((k) => { mirror.style[k] = cs[k]; });
  mirror.style.width = `${ta.getBoundingClientRect().width}px`;
  mirror.value = ta.value || " ";
  let h = mirror.scrollHeight;
  if (cs.boxSizing !== "border-box") h -= parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const next = Math.max(min, Math.min(h, max));
  if (ta.style.height !== `${next}px`) ta.style.height = `${next}px`;
  const over = h > max;
  ta.style.overflowY = over ? "auto" : "hidden";
  if (over && ta.selectionStart === ta.value.length) ta.scrollTop = ta.scrollHeight; // on écrit à la fin : on suit le curseur
}
