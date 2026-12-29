/**
 * 見本を置く表示領域。
 *
 * @responsibility 拡縮・移動・大きさだけを扱い、中の画面の内容は読まない。
 * @trace ARCH-000003
 */
import type { Viewport } from "./viewport.ts";
export const zooms = {
  fit: "Fit",
  "0.25": "25%",
  "0.5": "50%",
  "0.75": "75%",
  "1": "100%",
  "1.5": "150%",
  "2": "200%",
};
const steps: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-64, 0],
  ArrowRight: [64, 0],
  ArrowUp: [0, -64],
  ArrowDown: [0, 64],
};
export function bindPan(area: HTMLElement, pan: HTMLElement): void {
  function toggle(active: boolean) {
    area.classList.toggle("pan", active);
    pan.setAttribute("aria-pressed", String(active));
    if (active) area.focus({ preventScroll: true });
  }
  pan.setAttribute("aria-pressed", "false");
  pan.onclick = () => toggle(!area.classList.contains("pan"));
  area.onkeydown = (e) => {
    if (e.target !== area || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape" && area.classList.contains("pan")) {
      toggle(false);
      pan.focus();
      return;
    }
    const by = steps[e.key];
    if (by) {
      e.preventDefault();
      area.scrollBy(...by);
    }
  };
  let drag: [number, number] | null = null;
  area.onpointerdown = (e) => {
    if (!area.classList.contains("pan") || e.button !== 0) return;
    drag = [e.clientX + area.scrollLeft, e.clientY + area.scrollTop];
    area.setPointerCapture(e.pointerId);
  };
  area.onpointermove = (e) => {
    if (drag) {
      area.scrollLeft = drag[0] - e.clientX;
      area.scrollTop = drag[1] - e.clientY;
    }
  };
  area.onlostpointercapture = () => {
    drag = null;
  };
}
export function fitFrame(
  area: HTMLElement,
  paper: HTMLElement,
  frame: HTMLElement,
  readout: HTMLElement,
  size: Viewport,
  zoom: string | number,
): void {
  const { w, h } = size,
    z =
      zoom === "fit"
        ? Math.min(1, area.clientWidth / w, area.clientHeight / h)
        : Number(zoom);
  Object.assign(frame.style, {
    width: `${w}px`,
    height: `${h}px`,
    transform: `scale(${z})`,
  });
  Object.assign(paper.style, {
    width: `${Math.floor(w * z)}px`,
    height: `${Math.floor(h * z)}px`,
  });
  readout.textContent = `${size.name} ${w} × ${h} · ${Math.round(z * 100)}%`;
}
