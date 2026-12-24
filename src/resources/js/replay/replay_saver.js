/**
 * Records a game and saves it as a replay file.
 * The file format is the one of the P2P online version, so the file can be opened at its replay viewer.
 */
'use strict';
import { saveAs } from 'file-saver';
import { serialize } from '../utils/serialize.js';
import { getHashCode } from '../utils/hash_code.js';
import { convertUserInputTo5bitNumber } from '../utils/input_conversion.js';

/** @typedef {import('../physics.js').PikaUserInput} PikaUserInput */
/** @typedef {{speed: string, winningScore: number}} Options */

/**
 * Class representing replay saver
 */
export class ReplaySaver {
  /**
   * Start a new record
   * @param {string} roomID used by the replay viewer to set RNG
   * @param {string[]} nicknames [0]: for player 1, [1]: for player 2
   */
  constructor(roomID, nicknames) {
    this.roomID = roomID;
    this.nicknames = nicknames;
    /** @type {number[]} the number in the array represents player1, player2 input */
    this.inputs = [];
    /** @type {[number, Options][]} [frame, options] */
    this.options = [];
  }

  /**
   * Record user inputs
   * @param {PikaUserInput} player1Input
   * @param {PikaUserInput} player2Input
   */
  recordInputs(player1Input, player2Input) {
    const usersInputNumber =
      (convertUserInputTo5bitNumber(player1Input) << 5) +
      convertUserInputTo5bitNumber(player2Input);
    this.inputs.push(usersInputNumber);
  }

  /**
   * Record game options if they are changed
   * @param {Options} options
   */
  recordOptions(options) {
    const last = this.options[this.options.length - 1];
    if (
      !last ||
      last[1].speed !== options.speed ||
      last[1].winningScore !== options.winningScore
    ) {
      this.options.push([this.inputs.length, options]);
    }
  }

  /**
   * Save as a file
   */
  saveAsFile() {
    const pack = {
      version: 'offline-web',
      roomID: this.roomID,
      nicknames: this.nicknames,
      partialPublicIPs: ['', ''],
      chats: [],
      options: this.options,
      inputs: this.inputs,
      hash: 0,
    };
    pack.hash = getHashCode(serialize(pack));

    const packWithComment = {
      _comment:
        'Replay Viewer at: https://gorisanson.github.io/pikachu-volleyball-p2p-online/en/replay/',
      pack: pack,
    };
    const blob = new Blob([JSON.stringify(packWithComment)], {
      type: 'text/plain;charset=utf-8',
    });

    const d = new Date();
    const twoDigits = (/** @type {number} */ n) => ('0' + n).slice(-2);
    const date = `${d.getFullYear()}${twoDigits(d.getMonth() + 1)}${twoDigits(
      d.getDate()
    )}`;
    const time = `${twoDigits(d.getHours())}${twoDigits(d.getMinutes())}`;
    saveAs(
      blob,
      `${date}_${time}_${this.nicknames[0]}_vs_${this.nicknames[1]}.txt`,
      { autoBom: true }
    );
  }
}
