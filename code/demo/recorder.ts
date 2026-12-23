import type { Locator, Page } from '@playwright/test';
import sharp from 'sharp';

export interface Point {
  x: number;
  y: number;
}

const WIDTH = 960;
const LAST_FRAME_MS = 1500;

/** Records the window as GIFs, with a drawn pointer (screenshots do not contain the real one). */
export class Recorder {
  private at: Point = { x: 640, y: 420 };
  private frames: { png: Buffer; time: number }[] = [];
  private running: Promise<void> | undefined;
  private stopping = false;

  constructor(
    readonly page: Page,
    private readonly outDir: string,
  ) {}

  async showPointer(): Promise<void> {
    await this.page.evaluate(() => {
      const pointer = document.createElement('div');
      pointer.style.cssText =
        'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:22px;height:22px';
      pointer.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2v15l4-4 3 7 3-1-3-7h6z" fill="#fff" stroke="#111" stroke-width="1.4"/></svg>';
      // Dialogs opened with showModal() lie above everything, so the pointer moves into them.
      const follow = (e: MouseEvent): void => {
        const host = [...document.querySelectorAll('dialog[open]')].pop() ?? document.body;
        if (pointer.parentElement !== host) host.append(pointer);
        pointer.style.transform = `translate(${e.clientX - 3}px, ${e.clientY - 2}px)`;
      };
      for (const type of ['pointermove', 'mousemove', 'dragover', 'drag'] as const)
        window.addEventListener(type, follow, true);
      document.body.append(pointer);
    });
    await this.page.mouse.move(this.at.x, this.at.y);
  }

  start(): void {
    this.frames = [];
    this.stopping = false;
    this.running = (async () => {
      while (!this.stopping) {
        const time = Date.now();
        this.frames.push({ png: await this.page.screenshot({ scale: 'css' }), time });
        await new Promise((r) => setTimeout(r, Math.max(0, 80 - (Date.now() - time))));
      }
    })();
  }

  async stop(name: string): Promise<void> {
    this.stopping = true;
    await this.running;
    // A frame equal to the one before only makes that one last longer.
    const kept = this.frames.filter((f, i) => i === 0 || !f.png.equals(this.frames[i - 1]!.png));
    const delay = kept.map((f, i) => {
      const next = kept[i + 1];
      return next ? Math.min(1500, Math.max(20, next.time - f.time)) : LAST_FRAME_MS;
    });
    const small = await Promise.all(kept.map((f) => sharp(f.png).resize(WIDTH).png().toBuffer()));
    const info = await sharp(small, { join: { animated: true } })
      .gif({ delay, loop: 0, colours: 128, dither: 0, effort: 8, interFrameMaxError: 4 })
      .toFile(`${this.outDir}/${name}.gif`);
    const seconds = delay.reduce((a, b) => a + b, 0) / 1000;
    console.log(
      `${name}: ${kept.length} frames, ${seconds.toFixed(1)} s, ${(info.size / 1e6).toFixed(2)} MB`,
    );
  }

  pause(ms = 600): Promise<void> {
    return this.page.waitForTimeout(ms);
  }

  async moveTo(target: Locator | Point, ms = 450): Promise<void> {
    let to: Point;
    if ('x' in target) to = target;
    else {
      await target.scrollIntoViewIfNeeded();
      const box = (await target.boundingBox())!;
      to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }
    const from = this.at;
    const steps = Math.max(4, Math.round(ms / 30));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const ease = t * t * (3 - 2 * t);
      await this.page.mouse.move(from.x + (to.x - from.x) * ease, from.y + (to.y - from.y) * ease);
      await this.page.waitForTimeout(16);
    }
    this.at = to;
  }

  async click(target: Locator | Point): Promise<void> {
    await this.moveTo(target);
    await this.pause(150);
    await this.page.mouse.down();
    await this.page.mouse.up();
    await this.pause(350);
  }

  async drag(from: Locator | Point, to: Locator | Point, ms = 900): Promise<void> {
    await this.moveTo(from);
    await this.page.mouse.down();
    await this.pause(150);
    await this.moveTo(to, ms);
    await this.pause(200);
    await this.page.mouse.up();
    await this.pause(400);
  }
}
