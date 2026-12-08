/** Krok kadrowania zdjęcia składu: przeciągany prostokąt z uchwytami dostosowanymi do dotyku. */
import type { LoadedImage, Rect } from './ocr';

export interface CropControl {
  /** prostokąt w pikselach zdjęcia źródłowego */
  getCrop(): Rect;
  setFull(): void;
  destroy(): void;
}

type Handle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export function mountCrop(container: HTMLElement, img: LoadedImage): CropControl {
  container.innerHTML = '';
  container.classList.add('crop-wrap');
  const canvas = document.createElement('canvas');
  const k = Math.min(1, 1200 / img.width);
  canvas.width = Math.round(img.width * k);
  canvas.height = Math.round(img.height * k);
  canvas.getContext('2d')!.drawImage(img.source, 0, 0, canvas.width, canvas.height);
  canvas.className = 'crop-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const box = document.createElement('div');
  box.className = 'crop-box';
  box.setAttribute('role', 'group');
  const handles: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  for (const h of handles) {
    const el = document.createElement('div');
    el.className = `crop-h ${h}`;
    el.dataset.h = h;
    box.appendChild(el);
  }
  const stage = document.createElement('div');
  stage.className = 'crop-stage';
  stage.append(canvas, box);
  container.appendChild(stage);

  // prostokąt w ułamkach (0–1) wyświetlanego obrazu
  let r = { x: 0.04, y: 0.04, w: 0.92, h: 0.92 };
  const MIN = 0.06;
  const apply = () => {
    box.style.left = `${r.x * 100}%`;
    box.style.top = `${r.y * 100}%`;
    box.style.width = `${r.w * 100}%`;
    box.style.height = `${r.h * 100}%`;
    // przy bardzo wąskiej ramce chowamy uchwyty boczne (zostają narożniki) – inaczej zlewają się w jedną kupkę
    const sw = stage.clientWidth || 1;
    const sh = stage.clientHeight || 1;
    box.classList.toggle('thin', r.h * sh < 110);
    box.classList.toggle('narrow', r.w * sw < 110);
  };
  apply();

  let drag: { h: Handle; px: number; py: number; start: typeof r } | null = null;
  const onDown = (e: PointerEvent) => {
    const target = e.target as HTMLElement;
    const h = (target.dataset.h as Handle) ?? 'move';
    if (!box.contains(target)) return;
    e.preventDefault();
    stage.setPointerCapture(e.pointerId);
    drag = { h, px: e.clientX, py: e.clientY, start: { ...r } };
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const rect = stage.getBoundingClientRect();
    const dx = (e.clientX - drag.px) / rect.width;
    const dy = (e.clientY - drag.py) / rect.height;
    const s = drag.start;
    let { x, y, w, h } = s;
    const hd = drag.h;
    if (hd === 'move') {
      x = Math.min(1 - w, Math.max(0, s.x + dx));
      y = Math.min(1 - h, Math.max(0, s.y + dy));
    } else {
      if (hd.includes('w')) {
        const nx = Math.min(s.x + s.w - MIN, Math.max(0, s.x + dx));
        w = s.x + s.w - nx;
        x = nx;
      }
      if (hd.includes('e')) w = Math.min(1 - s.x, Math.max(MIN, s.w + dx));
      if (hd.includes('n')) {
        const ny = Math.min(s.y + s.h - MIN, Math.max(0, s.y + dy));
        h = s.y + s.h - ny;
        y = ny;
      }
      if (hd.includes('s')) h = Math.min(1 - s.y, Math.max(MIN, s.h + dy));
    }
    r = { x, y, w, h };
    apply();
  };
  const onUp = (e: PointerEvent) => {
    if (drag) stage.releasePointerCapture?.(e.pointerId);
    drag = null;
  };
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);

  return {
    getCrop() {
      return {
        x: Math.round(r.x * img.width),
        y: Math.round(r.y * img.height),
        w: Math.max(16, Math.round(r.w * img.width)),
        h: Math.max(16, Math.round(r.h * img.height)),
      };
    },
    setFull() {
      r = { x: 0, y: 0, w: 1, h: 1 };
      apply();
    },
    destroy() {
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      container.innerHTML = '';
    },
  };
}
