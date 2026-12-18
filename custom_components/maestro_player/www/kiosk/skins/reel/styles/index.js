import { SHARED } from '../../shared/styles.js';
import { BASE, OFF } from './base.js';
import { LEFT } from './left.js';
import { CENTER } from './center.js';
import { MEDIA, PLAYLIST, INFO } from './media.js';
import { PORTRAIT } from './portrait.js';

const STYLE = SHARED + BASE + LEFT + CENTER + MEDIA + PLAYLIST + INFO + OFF;

export const style = (orientation) => STYLE + PORTRAIT[orientation];
