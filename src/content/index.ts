import { makeStory, type Story, type StoryContent } from '../engine/story';
import type { Act, Arc, Catastrophe, Character, Epilogue, FlagDefs, Successor, Walk } from '../engine/types';
import arcs from './arcs.json';
import catastrophes from './catastrophes.json';
import characters from './characters.json';
import epilogues from './epilogues.json';
import flags from './flags.json';
import story from './story.json';
import successors from './successors.json';
import walks from './walks.json';

export const CONTENT: StoryContent = {
  acts: story.acts as Act[],
  deaths: story.deaths,
  arcs: arcs as Arc[],
  characters: characters as Character[],
  flags: flags as FlagDefs,
  catastrophes: catastrophes as Catastrophe[],
  successors: successors as Successor[],
  epilogues: epilogues as Epilogue[],
  walks: walks as Walk[],
};

/** The shipped story, validated (throws on malformed content). */
export function loadStory(): Story {
  return makeStory(CONTENT);
}
