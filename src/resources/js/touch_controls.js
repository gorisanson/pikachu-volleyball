/**
 * On-screen controls for touch devices: a hit button and an eight-way direction pad.
 *
 * They press the same keys which a keyboard does (by dispatching keydown and keyup events
 * which {@link PikaKeyboard} listens for), so the other parts of the game need not know about them.
 *
 * They are shown on touch devices. "?touch=1" in the URL shows them on the other devices too, and
 * "?touch=0" hides them.
 */
'use strict';
import { localStorageWrapper } from './utils/local_storage_wrapper.js';

/** Same as the keys for the players in "pikavolley.js" */
const KEYS = {
  '1P': { left: 'KeyD', right: 'KeyG', up: 'KeyR', down: 'KeyV', hit: 'KeyZ' },
  '2P': {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    up: 'ArrowUp',
    down: 'ArrowDown',
    hit: 'Enter',
  },
};
const HIT_KEY_NAMES = { '1P': 'Z', '2P': 'Enter' };

/**
 * Rows of the direction pad: [xDirection, yDirection, arrow].
 * There is no cell for "no direction". Left and right share the middle row instead.
 * @type {[number, number, string][][]}
 */
const PAD_ROWS = [
  [
    [-1, -1, '↖'],
    [0, -1, '↑'],
    [1, -1, '↗'],
  ],
  [
    [-1, 0, '←'],
    [1, 0, '→'],
  ],
  [
    [-1, 1, '↙'],
    [0, 1, '↓'],
    [1, 1, '↘'],
  ],
];

/** @return {boolean} */
function isTouchControlsNeeded() {
  const touch = new URLSearchParams(window.location.search).get('touch');
  if (touch !== null) {
    return touch === '1';
  }
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Show the touch controls if the device needs them
 */
export function setUpTouchControls() {
  if (!isTouchControlsNeeded()) {
    return;
  }
  document.documentElement.classList.add('touch');

  const controls = document.createElement('div');
  controls.id = 'touch-controls';
  controls.innerHTML = `
    <div>
      <button type="button" id="touch-player-btn"></button>
      <button type="button" id="touch-hit-btn"></button>
    </div>
    <div id="touch-pad">${PAD_ROWS.flat()
      .map(([, , arrow]) => `<div>${arrow}</div>`)
      .join('')}</div>`;
  document.body.appendChild(controls);
  const playerBtn = document.getElementById('touch-player-btn');
  const hitBtn = document.getElementById('touch-hit-btn');
  const pad = document.getElementById('touch-pad');

  let player =
    localStorageWrapper.get('pv-offline-touchPlayer') === '2P' ? '2P' : '1P';
  /** @type {Set<string>} KeyboardEvent.code values of the keys being pressed */
  const pressedKeys = new Set();

  /**
   * @param {string} keyName
   * @param {boolean} isDown
   */
  const setKey = (keyName, isDown) => {
    const code = KEYS[player][keyName];
    if (pressedKeys.has(code) === isDown) {
      return;
    }
    if (isDown) {
      pressedKeys.add(code);
    } else {
      pressedKeys.delete(code);
    }
    window.dispatchEvent(
      new KeyboardEvent(isDown ? 'keydown' : 'keyup', { code })
    );
  };

  /**
   * @param {boolean} isDown
   */
  const setHit = (isDown) => {
    setKey('hit', isDown);
    hitBtn.classList.toggle('pressed', isDown);
  };

  /**
   * @param {[number, number, string]} cell cell in PAD_ROWS, or null for no direction
   */
  const setDirection = (cell) => {
    const [xDirection, yDirection] = cell || [0, 0];
    setKey('left', xDirection === -1);
    setKey('right', xDirection === 1);
    setKey('up', yDirection === -1);
    setKey('down', yDirection === 1);
    PAD_ROWS.flat().forEach((padCell, i) => {
      pad.children[i].classList.toggle('pressed', padCell === cell);
    });
  };

  /**
   * Set the direction to the cell under the finger, or to the nearest one if the finger is out of the pad
   * @param {PointerEvent} event
   */
  const followFinger = (event) => {
    const rect = pad.getBoundingClientRect();
    const indexOf = (ratio, length) =>
      Math.min(Math.max(Math.floor(ratio * length), 0), length - 1);
    const row = PAD_ROWS[indexOf((event.clientY - rect.top) / rect.height, 3)];
    setDirection(
      row[indexOf((event.clientX - rect.left) / rect.width, row.length)]
    );
  };

  trackFinger(
    hitBtn,
    () => setHit(true),
    () => setHit(false)
  );
  trackFinger(pad, followFinger, () => setDirection(null));

  const releaseAll = () => {
    setHit(false);
    setDirection(null);
  };
  window.addEventListener('blur', releaseAll);

  const showPlayer = () => {
    playerBtn.textContent = player;
    hitBtn.textContent = HIT_KEY_NAMES[player];
  };
  showPlayer();
  playerBtn.addEventListener('click', () => {
    releaseAll();
    player = player === '1P' ? '2P' : '1P';
    localStorageWrapper.set('pv-offline-touchPlayer', player);
    showPlayer();
  });
}

/**
 * Track the last finger which touched the element, until it is lifted
 * @param {HTMLElement} element
 * @param {(event: PointerEvent) => void} onTouch called when the finger touches or moves
 * @param {() => void} onLift
 */
function trackFinger(element, onTouch, onLift) {
  let pointerId = null;
  element.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    pointerId = event.pointerId;
    element.setPointerCapture(pointerId);
    onTouch(event);
  });
  element.addEventListener('pointermove', (event) => {
    if (event.pointerId === pointerId) {
      onTouch(event);
    }
  });
  // This is also dispatched after pointerup and pointercancel.
  element.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === pointerId) {
      pointerId = null;
      onLift();
    }
  });
}
