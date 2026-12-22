import { describe, expect, it } from 'vitest';
import type { GameState } from '../../engine/types';
import { defaultAttrs } from '../../v2/game/game';
import { ATTRS } from '../../v2/game/skills';
import { MAPS, MH, MW, TILE, solidAt } from '../world/maps';
import type { LocId } from '../../v2/content/stage';
import { botInput, slowBot } from './bot';
import { Fight, SPIRITS, type FightInput, type SpiritKind } from './fight';
import { BOONS, endlessWaves, muster, offerBoons, statsFor, weights } from './muster';

const state = (o: Partial<GameState> = {}): GameState => ({ cr: 0, os: 0, pr: 0, se: 0, prosperity: 50, stability: 50, fragility: 0, flags: [], ...o });
const IDLE: FightInput = { x: 0, y: 0, attack: false, dash: false, burst: false };

function fight(waves: SpiritKind[][], loc: LocId = 'a', boons: string[] = [], seed = 1, attrs = defaultAttrs()): Fight {
  const m = MAPS[loc];
  return new Fight({
    seed, waves, stats: statsFor(attrs, boons), bounds: { w: MW * TILE, h: MH * TILE },
    lamp: { x: m.lamp.x * TILE, y: m.lamp.y * TILE }, start: { x: m.lamp.x * TILE, y: m.lamp.y * TILE + 18 }, solid: (x, y) => solidAt(m, x / TILE, y / TILE),
  });
}
function run(f: Fight, input: (f: Fight) => FightInput, seconds = 400): Fight {
  for (let i = 0; i < seconds * 60 && !f.over; i++) f.update(1 / 60, input(f));
  return f;
}

const PAIRS = ATTRS.flatMap((a, i) => ATTRS.slice(i + 1).map((b) => ({ voice: 1, source: 1, veil: 1, ward: 1, [a]: 3, [b]: 3 })));

describe('the fight', () => {
  it('is the same every time for the same seed and the same hands', () => {
    const w = muster(state(), 3, 9).waves;
    const [a, b] = [run(fight(w), botInput), run(fight(w), botInput)];
    expect([a.time, a.player.hp, a.lamp.hp, a.over]).toEqual([b.time, b.player.hp, b.lamp.hp, b.over]);
  });
  it('is lost by standing still', () => {
    expect(run(fight(muster(state(), 1, 4).waves), () => IDLE).over).toBe('lost');
  });
  it('turns a light blow on a lock from the front, not from behind', () => {
    for (const [side, hurt] of [[1, false], [-1, true]] as const) {
      const f = fight([['lock']]);
      f.wave = 0;
      const s = f.spawn('lock', f.player.x + 22, f.player.y, 0);
      s.fx = -side; // facing the Ruler, or away
      s.fy = 0;
      f.update(1 / 60, { ...IDLE, attack: true, aim: { x: s.x, y: s.y - 6 } });
      expect(s.hp < s.max).toBe(hurt);
    }
  });
  it('sends a watcher’s shot back at it', () => {
    const f = fight([['watcher']]);
    f.wave = 0;
    const s = f.spawn('watcher', f.player.x + 90, f.player.y, 0);
    f.shots.push({ x: f.player.x + 18, y: f.player.y - 7, vx: -125, vy: 0, mine: false, life: 3 });
    f.update(1 / 60, { ...IDLE, attack: true, aim: { x: s.x, y: s.y } });
    expect(f.shots[0]?.mine).toBe(true);
  });
  it('lets a dash pass through a hush ring that silences anyone standing in it', () => {
    for (const dash of [false, true]) {
      const f = fight([['gnaw']]);
      f.rings.push({ x: f.player.x, y: f.player.y - 4, r: 2, max: 60, hit: false });
      if (dash) f.rings[0]!.r = 5;
      f.update(1 / 60, { ...IDLE, dash });
      expect(f.player.silent > 0).toBe(!dash);
    }
  });
  it('makes a mourner leave two gnaws', () => {
    const f = fight([['mourner']]);
    f.wave = 0;
    const s = f.spawn('mourner', f.player.x + 20, f.player.y, 0);
    s.hp = 1;
    f.update(1 / 60, { ...IDLE, attack: true, aim: { x: s.x, y: s.y } });
    expect(f.spirits.map((x) => x.kind)).toEqual(['gnaw', 'gnaw']);
  });
});

describe('what comes up', () => {
  it('answers to the value that was neglected', () => {
    for (const [axis, kind] of [['cr', 'hush'], ['os', 'lock'], ['pr', 'watcher'], ['se', 'gnaw']] as const) expect(muster(state({ [axis]: -7 }), 6, 5).chief).toBe(kind);
    expect(weights(state()).mourner).toBe(0);
    expect(weights(state({ flags: ['teo_punished'] })).mourner).toBeGreaterThan(0);
  });
  it('is more for a fragile city', () => {
    const cost = (f: number): number => muster(state({ fragility: f }), 6, 5).waves.flat().reduce((n, k) => n + SPIRITS[k].cost, 0);
    expect(cost(25)).toBeGreaterThan(cost(0));
  });
  it('is more for an unquiet city, and a poor one has less oil', () => {
    const cost = (stability: number): number => muster(state({ stability }), 6, 5).waves.flat().reduce((n, k) => n + SPIRITS[k].cost, 0);
    expect(cost(32)).toBeGreaterThan(cost(50));
    expect(cost(50)).toBeGreaterThan(cost(75));
    const lamp = (prosperity: number): number => statsFor(defaultAttrs(), [], { prosperity }).lamp;
    expect(lamp(32)).toBeLessThan(lamp(50));
    expect(lamp(58)).toBeGreaterThan(lamp(50));
  });
  it('ends with the chair', () => {
    expect(muster(state(), 12, 5, true).waves.at(-1)).toEqual(['throne']);
  });
  it('offers three different boons not already held, until they run out', () => {
    const held: string[] = [];
    for (let n = 0; n < BOONS.length + 2; n++) {
      const o = offerBoons(7, n, held);
      expect(new Set(o.map((b) => b.id)).size).toBe(Math.min(3, BOONS.length - held.length));
      if (o[0]) held.push(o[0].id);
    }
  });
  it('goes on in the endless night', () => expect(endlessWaves(3)).toHaveLength(60));
});

describe('balance', () => {
  function season(hands: () => (f: Fight) => FightInput, nights: number[], n: number): number {
    let won = 0;
    for (const night of nights) {
      let w = 0;
      let hp = 0;
      let time = 0;
      for (let seed = 0; seed < n; seed++) {
        const boons: string[] = [];
        for (let k = 0; k < night; k++) if (k % 4 !== 3) boons.push(...offerBoons(seed, k, boons).slice(0, 1).map((b) => b.id));
        const bad = seed % 3;
        const s = state({ fragility: night * bad, cr: bad === 1 ? -night / 2 : 1, pr: bad === 2 ? -night / 2 : 1, flags: bad === 2 && night > 5 ? ['noor_deported'] : [] });
        const f = run(fight(muster(s, night, seed, night === 12).waves, (['a', 'b', 'c', 'd', 'e'] as const)[seed % 5], boons, seed), hands());
        expect(f.over, `night ${night} seed ${seed} never ends`).not.toBeNull();
        if (f.over === 'won') w++;
        hp += Math.max(0, f.player.hp) / f.player.max / n;
        time += f.time / n;
      }
      if (import.meta.env.VITE_BALANCE) console.log(`night ${night}: ${w}/${n} won, ${(hp * 100).toFixed(0)}% health left, ${time.toFixed(0)}s`);
      won += w / (n * nights.length);
    }
    return won;
  }
  const NIGHTS = [0, 1, 3, 6, 9, 11];
  it('lets a sharp player win nearly every night, on every map', () => expect(season(() => botInput, NIGHTS, 15)).toBeGreaterThan(0.85));
  it('lets a slow player who never dodges through the first nights, and makes them work later', () => {
    expect(season(slowBot, [0, 1], 15)).toBeGreaterThan(0.6);
    expect(season(slowBot, [6, 9, 11], 15)).toBeLessThan(0.9);
  });
  it('can be got through by the freest and poorest city, and does not spare the strictest one', () => {
    for (const [name, end] of [['free', { cr: 10, os: 9, pr: 7, se: 10, prosperity: 32, stability: 34, fragility: 0 }], ['strict', { cr: -10, os: -5, pr: -10, se: -5, prosperity: 58, stability: 76, fragility: 29 }]] as const)
      for (const [hands, least] of [[() => botInput, 0.8], [slowBot, 0.15]] as const) {
        let won = 0;
        for (let seed = 0; seed < 40; seed++) {
          const night = [3, 6, 9, 11][seed % 4]!;
          const k = night / 12;
          const s = state({ ...Object.fromEntries(Object.entries(end).map(([a, v]) => [a, a === 'prosperity' || a === 'stability' ? 50 + (v - 50) * k : v * k])) });
          const boons: string[] = [];
          for (let n = 0; n < night; n++) if (n % 4 !== 3) boons.push(...offerBoons(seed, n, boons).slice(0, 1).map((b) => b.id));
          const f = fight(muster(s, night, seed).waves, (['a', 'b', 'c', 'd', 'e'] as const)[seed % 5], boons, seed);
          f.lamp.hp = f.lamp.max = statsFor(defaultAttrs(), boons, s).lamp;
          if (run(f, hands()).over === 'won') won++;
        }
        if (import.meta.env.VITE_BALANCE) console.log(`${name}, ${least > 0.5 ? 'sharp' : 'slow'}: ${won}/40 won`);
        expect(won / 40, name).toBeGreaterThan(least);
      }
  });
  it('is fair to every pair of traits, and still winnable when the nights have taken them all', () => {
    for (const attrs of [...PAIRS, { voice: 1, source: 1, veil: 1, ward: 1 }]) {
      let won = 0;
      for (let seed = 0; seed < 10; seed++) {
        const night = [0, 1, 3, 6, 9][seed % 5]!;
        const f = fight(muster(state({ fragility: night }), night, seed).waves, (['a', 'b', 'c', 'd', 'e'] as const)[seed % 5], [], seed, attrs);
        if (run(f, botInput).over === 'won') won++;
      }
      if (import.meta.env.VITE_BALANCE) console.log(JSON.stringify(attrs), won);
      expect(won, JSON.stringify(attrs)).toBeGreaterThanOrEqual(7);
    }
  });
  it('cannot be won on the last night, whoever fights it and whatever they carry', () => {
    const rose: number[] = [];
    const all = { ...statsFor({ voice: 4, source: 4, veil: 4, ward: 4 }, BOONS.map((b) => b.id)) };
    const m = MAPS.a;
    for (let seed = 0; seed < 12; seed++)
      for (const [stats, waves] of [[statsFor(defaultAttrs(), []), muster(state(), 12, seed, true).waves], [all, [['throne']]], [{ ...all, hp: 9999, damage: 20 }, [['throne']]]] as Array<[typeof all, SpiritKind[][]]>) {
        const f = new Fight({ seed, stats, waves, doomed: true, bounds: { w: MW * TILE, h: MH * TILE }, lamp: { x: m.lamp.x * TILE, y: m.lamp.y * TILE }, start: { x: m.lamp.x * TILE, y: m.lamp.y * TILE + 18 }, solid: (x, y) => solidAt(m, x / TILE, y / TILE) });
        run(f, botInput, 240);
        expect(f.over, `seed ${seed}, after ${f.time.toFixed(0)}s`).toBe('lost');
        rose.push(f.risen);
      }
    // Even an ordinary Ruler gets as far as the chair.
    for (let seed = 0; seed < 12; seed++) expect(run(fight(muster(state(), 12, seed, true).waves, 'a', [], seed), (f) => (f.wave > 0 ? IDLE : botInput(f)), 30).wave, `seed ${seed}`).toBe(1);
    // Strong hands do see it fall, and get up again.
    expect(Math.max(...rose)).toBeGreaterThan(0);
  });
  it('can still put the chair down in the endless night', () => {
    let won = 0;
    for (let seed = 0; seed < 10; seed++) if (run(fight([['throne']], 'a', [], seed), botInput).over === 'won') won++;
    expect(won).toBeGreaterThan(5);
  });
});
