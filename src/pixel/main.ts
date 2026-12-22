/** CROPS as a pixel game. The story and its rules are src/engine and src/v2/game, untouched; everything seen and heard is here. */
import { loadStory } from '../content';
import { portraitUrl } from '../v2/content/plates';
import { loadImage, pixelate } from './art/paint';
import { gpu } from './engine/gpu';
import { Screen } from './engine/screen';
import { App } from './scenes/app';
import { TitleScene } from './scenes/title';
import { firstLang, setLang } from './i18n';
import { shortScript } from './story/script';
import { dropSeed } from '../ui/url';

const PORTRAITS = ['ruler', 'brandt', 'brandt-sash', 'dace', 'dunya', 'hollis', 'ines', 'noor', 'noor-plain', 'pau', 'ruth', 'teo', 'vale', 'wren'];
const STEP = 1 / 60;

async function main(): Promise<void> {
  dropSeed();
  const screen = new Screen(document.getElementById('screen') as HTMLCanvasElement);
  gpu(); // builds its shaders while the pictures load
  // In English rather than not at all.
  await setLang(firstLang()).catch((e) => console.error(e));
  const story = loadStory();
  const faces = await Promise.all(PORTRAITS.map(async (id) => loadImage((await portraitUrl(id))!)));
  const portraits = new Map(PORTRAITS.map((id, i) => [id, pixelate(faces[i]!, 0, 0, faces[i]!.width, faces[i]!.height, 64, 64)]));
  const app = new App(screen, story, shortScript(story), { portraits });
  app.scene = new TitleScene(app);
  if (import.meta.env.DEV) (window as unknown as { app: App }).app = app;

  let last = performance.now();
  let owed = 0;
  const frame = (now: number): void => {
    owed = Math.min(0.1, owed + (now - last) / 1000);
    last = now;
    app.input.poll();
    while (owed >= STEP) {
      app.update(STEP);
      owed -= STEP;
    }
    app.audio.frame();
    app.draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
main().catch((e) => {
  console.error(e);
  document.getElementById('fail')!.hidden = false;
});
