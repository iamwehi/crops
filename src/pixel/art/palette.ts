/**
 * The colours of the whole game, dark to light. Shadows lean to violet or blue and lights to yellow, so a ramp turns
 * in hue as it climbs instead of only getting brighter. Saturated and warm: this is a sunny place, by day.
 * Light always falls from the upper left.
 */
export type Ramp = readonly string[];
export const R = {
  grass: ['#1f5a34', '#2f7a34', '#46992f', '#62b432', '#86cc3a', '#b2e052'],
  leaf: ['#12402f', '#1c5c34', '#2b7c34', '#449c34', '#6cbc3c', '#a4dc54'],
  leafCool: ['#0f3a3c', '#175650', '#227660', '#35966a', '#5cb87c', '#98dca0'],
  autumn: ['#6a2430', '#94382c', '#c0542a', '#e07c2e', '#f2a63c', '#fcd468'],
  blossom: ['#6e3468', '#9a4c8c', '#c46eae', '#e294ca', '#f4bce0', '#fde4f2'],
  dirt: ['#7a4424', '#a4642c', '#cc8a38', '#e4a848', '#f2c462', '#fbdc88'],
  soil: ['#4a2420', '#643224', '#82462a', '#9c5c34', '#b87844', '#d09a60'],
  wood: ['#43201c', '#662f1e', '#8c4824', '#b26a30', '#d49044', '#f0b868'],
  bark: ['#38201e', '#54301f', '#744426', '#985f34', '#bc8048', '#dca868'],
  plank: ['#4c2820', '#74402a', '#9c5e36', '#bf7f48', '#dca064', '#f2c48c'],
  stone: ['#3e3a54', '#5a5670', '#7c7888', '#a09a9c', '#c4bcb0', '#e6dec8'],
  sand: ['#6e5448', '#947458', '#b8966c', '#d4b484', '#ead0a0', '#faeac4'],
  marble: ['#6c6480', '#968c9c', '#bcb0ac', '#dcd0be', '#f0e6d0', '#fffaea'],
  brick: ['#4e1c28', '#74282c', '#9c3e32', '#c05c3e', '#dc8054', '#f2a878'],
  roofRed: ['#581828', '#84242a', '#b0382c', '#d45634', '#ee7c44', '#fcac68'],
  roofBlue: ['#1e2850', '#2c4070', '#406090', '#5c84ac', '#84acc8', '#b4d4e0'],
  roofGreen: ['#143c44', '#1f5a58', '#30786a', '#4c987c', '#78b896', '#aedcb4'],
  gold: ['#6e3a1c', '#a4601e', '#d49028', '#f2bc3c', '#fcdc6c', '#fff4b4'],
  water: ['#15356c', '#1c5490', '#2478b4', '#38a0cc', '#6cc8e0', '#b8f0f4'],
  iron: ['#1c1a30', '#2e2c46', '#46465e', '#66687c', '#9094a0', '#c4cacc'],
  red: ['#541430', '#8c1c34', '#c42e38', '#e8544a', '#f88868', '#fdbc98'],
  blue: ['#1c2058', '#2a3c8c', '#3c64bc', '#5c94dc', '#8cc0f0', '#c8e6fc'],
  cloth: ['#5c4a5c', '#8c7880', '#bcaaa0', '#e0d2ba', '#f6ecd4', '#fffcf0'],
  night: ['#0d0a24', '#161238', '#241e54', '#3a3478', '#5a56a0', '#8a8ccc'],
} as const satisfies Record<string, Ramp>;
