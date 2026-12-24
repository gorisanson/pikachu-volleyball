/**
 * The layout editor of the on-screen controls (touch_controls.js): drag a control to move it,
 * pinch or use the buttons to resize it. The controls never overlap one another.
 * A layout is remembered for each orientation and set of controls.
 */
'use strict';
import { localStorageWrapper } from './utils/local_storage_wrapper.js';

const text = {
  zh: [
    '調整按鍵配置',
    '取消',
    '重設',
    '試按',
    '編輯',
    '完成',
    '拖曳移動 · 雙指縮放',
    '試按中，遊戲已暫停',
  ],
  en: [
    'Customize layout',
    'Cancel',
    'Reset',
    'Test',
    'Edit',
    'Done',
    'Drag to move · Pinch to resize',
    'Test controls · Game paused',
  ],
  ko: [
    '버튼 배치 조정',
    '취소',
    '초기화',
    '테스트',
    '편집',
    '완료',
    '드래그로 이동 · 두 손가락으로 크기 조절',
    '버튼 테스트 · 일시 정지',
  ],
};
const gap = 6;
const clamp = (n, max) => Math.max(0, Math.min(n, max));

// All coordinates are relative to the usable area below the toolbar.
export function place(box, area, others) {
  const maxX = area.width - box.width;
  const maxY = area.height - box.height;
  if (maxX < 0 || maxY < 0) return null;
  const xs = [clamp(box.x, maxX)],
    ys = [clamp(box.y, maxY)];
  for (const r of others) {
    xs.push(r.x - box.width - gap, r.x + r.width + gap);
    ys.push(r.y - box.height - gap, r.y + r.height + gap);
  }
  let best = null;
  let distance = Infinity;
  for (const x of xs)
    for (const y of ys) {
      if (x < 0 || y < 0 || x > maxX || y > maxY) continue;
      if (
        others.some(
          (r) =>
            x < r.x + r.width + gap &&
            x + box.width + gap > r.x &&
            y < r.y + r.height + gap &&
            y + box.height + gap > r.y
        )
      )
        continue;
      const d = Math.hypot(x - box.x, y - box.y);
      if (d < distance) {
        best = { ...box, x, y };
        distance = d;
      }
    }
  return best;
}

export function setUpLayout(root, panel, settings, release, close) {
  const [customize, cancel, reset, test, edit, done, hint, testing] =
    text[document.documentElement.lang] || text.en;
  const start = panel.querySelector('.touch-customize');
  start.textContent = customize;
  const editor = document.createElement('div');
  editor.id = 'touch-layout';
  editor.innerHTML = `
    <div class="layout-tools">
      <button type="button" data-action="cancel">${cancel}</button>
      <button type="button" data-action="reset">${reset}</button>
      <div class="layout-size">
        <button type="button" data-action="minus">−</button>
        <output></output>
        <button type="button" data-action="plus">+</button>
      </div>
      <button type="button" data-action="test">${test}</button>
      <button type="button" data-action="done">${done}</button>
    </div>
    <div class="layout-area"><span></span></div>`;
  document.body.appendChild(editor);
  const field = editor.querySelector('.layout-area');
  const caption = field.querySelector('span');
  const output = editor.querySelector('output');
  const toggle = editor.querySelector('[data-action="test"]');
  const controls = ['.touch-hit', '.touch-extra', '.touch-direction'].map((s) =>
    root.querySelector(s)
  );
  const drafts = new Map();
  let key,
    area,
    bases,
    boxes,
    selected = 0;
  const fingers = new Map();
  let gesture;

  function draw() {
    if (!boxes[selected]) selected = 0;
    controls.forEach((el, i) => {
      const box = boxes[i];
      el.classList.toggle(
        'layout-selected',
        i === selected && editor.dataset.mode === 'edit'
      );
      if (!box) return;
      const dx = area.x + box.x - bases[i].x,
        dy = area.y + box.y - bases[i].y;
      el.style.transform =
        !dx && !dy && box.scale === 1
          ? ''
          : `translate(${dx}px,${dy}px) scale(${box.scale})`;
    });
    output.textContent = Math.round(boxes[selected].scale * 100) + '%';
  }
  function remember() {
    // Store fractions of each button's travel so edge alignment survives a resize.
    drafts.set(
      key,
      boxes.map(
        (b) =>
          b && [
            b.x / (area.width - b.width || 1),
            b.y / (area.height - b.height || 1),
            b.scale,
          ]
      )
    );
    draw();
  }
  function refresh() {
    fingers.clear();
    release();
    key = [
      'pv-layout-v1',
      innerWidth > innerHeight ? 'wide' : 'tall',
      settings.directionSide,
      settings.direction,
      settings.extra === 'none' ? 'one' : 'two',
    ].join('-');
    controls.forEach((el) => (el.style.transform = ''));
    area = field.getBoundingClientRect();
    bases = controls.map((el) => el.getBoundingClientRect());
    boxes = bases.map((b) =>
      b.width
        ? {
            x: b.x - area.x,
            y: b.y - area.y,
            width: b.width,
            height: b.height,
            scale: 1,
          }
        : null
    );
    let saved = drafts.get(key);
    if (!drafts.has(key)) {
      try {
        saved = JSON.parse(localStorageWrapper.get(key));
      } catch {
        saved = null;
      }
    }
    if (Array.isArray(saved)) {
      const placed = [];
      for (const i of [2, 0, 1]) {
        const b = bases[i],
          values = saved[i];
        if (!boxes[i]) continue;
        if (
          !Array.isArray(values) ||
          values.length !== 3 ||
          !values.every(Number.isFinite)
        )
          return draw();
        const [x, y, size] = values;
        let fit;
        for (
          let scale = Math.min(
            size,
            1.5,
            area.width / b.width,
            area.height / b.height
          );
          scale >= 0.599;
          scale -= 0.05
        ) {
          const width = b.width * scale,
            height = b.height * scale;
          fit = place(
            {
              width,
              height,
              x: x * (area.width - width),
              y: y * (area.height - height),
              scale,
            },
            area,
            placed.filter(Boolean)
          );
          if (fit) break;
        }
        if (!fit) return draw();
        placed[i] = fit;
      }
      boxes = placed;
    }
    draw();
  }
  function resize(size) {
    const i = selected,
      b = bases[i],
      old = boxes[i];
    const scale = Math.min(
      1.5,
      Math.max(0.6, size),
      area.width / b.width,
      area.height / b.height
    );
    if (scale < 0.6) return;
    const width = b.width * scale,
      height = b.height * scale;
    const next = place(
      {
        width,
        height,
        x: old.x + (old.width - width) / 2,
        y: old.y + (old.height - height) / 2,
        scale,
      },
      area,
      []
    );
    if (!next) return;
    const packed = [next],
      updated = boxes.slice();
    updated[i] = next;
    for (const j of [2, 0, 1]) {
      if (j === i || !boxes[j]) continue;
      const fit = place(boxes[j], area, packed);
      if (!fit) return;
      updated[j] = fit;
      packed.push(fit);
    }
    boxes = updated;
    remember();
  }
  function mode(value) {
    editor.dataset.mode = value;
    panel.classList.toggle('layout-active', !!value);
    root.classList.toggle('layout-active', !!value);
    toggle.textContent = value === 'test' ? edit : test;
    caption.hidden = false;
    caption.textContent = value === 'test' ? testing : hint;
    refresh();
  }
  function finish(save) {
    if (save)
      for (const [name, value] of drafts)
        localStorageWrapper.set(name, JSON.stringify(value));
    drafts.clear();
    mode('');
    if (save) close();
  }
  start.addEventListener('click', () => mode('edit'));
  // A fast drag can suppress the next synthesized click on mobile.
  const tools = editor.querySelector('.layout-tools');
  tools.addEventListener('touchstart', (e) => e.preventDefault(), {
    passive: false,
  });
  tools.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    if (document.elementFromPoint(e.clientX, e.clientY) === e.target) {
      action(e.target.dataset.action);
    }
  });
  tools.addEventListener('click', (e) => {
    if (e.pointerType !== 'touch') action(e.target.dataset.action);
  });
  function action(name) {
    if (!editor.dataset.mode) return;
    switch (name) {
      case 'cancel':
        finish(false);
        break;
      case 'done':
        finish(true);
        break;
      case 'test':
        mode(editor.dataset.mode === 'test' ? 'edit' : 'test');
        break;
      case 'reset':
        drafts.set(key, null);
        refresh();
        break;
      case 'minus':
        resize(boxes[selected].scale - 0.05);
        break;
      case 'plus':
        resize(boxes[selected].scale + 0.05);
        break;
    }
  }
  function begin() {
    const [a, b] = fingers.values();
    if (!a) return;
    gesture = {
      box: boxes[selected],
      x: a.clientX,
      y: a.clientY,
      distance: b
        ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
        : 0,
    };
  }
  function down(e) {
    if (editor.dataset.mode !== 'edit') return;
    if (!fingers.size) {
      const i = controls.findIndex((el) => el.contains(e.target));
      if (i < 0) return;
      caption.hidden = true;
      selected = i;
      draw();
    }
    e.stopPropagation();
    if (fingers.size === 2) return;
    editor.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, e);
    begin();
  }
  root.addEventListener('pointerdown', down, true);
  field.addEventListener('pointerdown', down);
  editor.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, e);
    const [a, b] = fingers.values();
    const { box, x, y, distance } = gesture;
    if (b) {
      if (distance)
        resize(
          (box.scale *
            Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) /
            distance
        );
      return;
    }
    const next = place(
      { ...box, x: box.x + e.clientX - x, y: box.y + e.clientY - y },
      area,
      boxes.filter((r, i) => r && i !== selected)
    );
    if (next) {
      boxes[selected] = next;
      remember();
    }
  });
  editor.addEventListener('lostpointercapture', (e) => {
    if (fingers.delete(e.pointerId)) begin();
  });
  window.addEventListener('resize', refresh);
  window.addEventListener('blur', () => fingers.clear());
  return { refresh, cancel: () => finish(false) };
}
