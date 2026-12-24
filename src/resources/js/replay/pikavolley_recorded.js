/**
 * The game which records itself so that the last match can be saved as a replay file
 */
'use strict';
import seedrandom from 'seedrandom';
import { PikachuVolleyball } from '../pikavolley.js';
import { PikaPhysics } from '../physics.js';
import { Cloud, Wave } from '../cloud_and_wave.js';
import { setCustomRng } from '../rand.js';
import { ReplaySaver } from './replay_saver.js';

/** @typedef {import('../pikavolley.js').GameState} GameState */

const SPEED_FOR_FPS = { 20: 'slow', 25: 'medium', 30: 'fast' };

/**
 * After this number of frames from the game end, the game can be finished by power hit key.
 * The input of computer should not be read as that key press in the replay.
 */
const GAME_END_FRAMES_TO_RECORD = 70;

/**
 * Class representing Pikachu Volleyball which records matches
 */
export class PikachuVolleyballRecorded extends PikachuVolleyball {
  /**
   * @param {import('@pixi/display').Container} stage
   * @param {Object.<string,import('@pixi/loaders').LoaderResource>} resources
   */
  constructor(stage, resources) {
    super(stage, resources);
    /** @type {ReplaySaver} record of the last match, null if there is none */
    this.replaySaver = null;
    this.isRecording = false;
  }

  /**
   * Override the "gameLoop" method in the super class.
   */
  gameLoop() {
    if (this.paused === true) {
      return;
    }
    if (this.isRecording) {
      this.recordOptions();
    }
    super.gameLoop();
    if (
      this.state === this.intro ||
      (this.gameEnded === true &&
        this.state === this.round &&
        this.frameCounter >= GAME_END_FRAMES_TO_RECORD)
    ) {
      this.isRecording = false;
    }
    if (this.isRecording) {
      // The inputs which computer decided are also in the keyboardArray.
      this.replaySaver.recordInputs(
        this.keyboardArray[0],
        this.keyboardArray[1]
      );
    }
  }

  /**
   * Override the "afterMenuSelection" method in the super class.
   * @type {GameState}
   */
  afterMenuSelection() {
    if (this.frameCounter === 0) {
      this.startRecording();
    }
    super.afterMenuSelection();
  }

  startRecording() {
    this.replaySaver = null;
    this.isRecording = false;
    // The replay viewer always counts the score.
    if (this.isPracticeMode === true) {
      return;
    }

    const { player1, player2 } = this.physics;
    const nameOf = (player) => (player.isComputer ? 'Computer' : 'Player');
    // The replay viewer uses the part after the tenth character as the seed.
    const roomID = `offline---${Math.random()}`;
    this.replaySaver = new ReplaySaver(roomID, [
      nameOf(player1),
      nameOf(player2),
    ]);
    this.isRecording = true;

    // Do the same things in the same order as the replay viewer
    setCustomRng(seedrandom.alea(roomID.slice(10)));
    this.view.game.cloudArray = this.view.game.cloudArray.map(
      () => new Cloud()
    );
    this.view.game.wave = new Wave();
    this.physics = new PikaPhysics(player1.isComputer, player2.isComputer);

    // The power hit inputs which pass the intro and the menu
    const powerHit = { xDirection: 0, yDirection: 0, powerHit: 1 };
    this.recordOptions();
    for (let i = 0; i < 3; i++) {
      this.replaySaver.recordInputs(powerHit, powerHit);
    }
  }

  recordOptions() {
    this.replaySaver.recordOptions({
      speed: SPEED_FOR_FPS[this.normalFPS],
      winningScore: this.winningScore,
    });
  }

  /** @return {boolean} */
  get isPracticeMode() {
    return super.isPracticeMode;
  }

  /**
   * @param {boolean} bool true: turn on practice mode, false: turn off practice mode
   */
  set isPracticeMode(bool) {
    super.isPracticeMode = bool;
    if (bool === true && this.isRecording) {
      this.replaySaver = null;
      this.isRecording = false;
    }
  }
}
