import { describe, expect, it } from 'vitest';
import type {
  ExportEvent,
  ExportWorkerRequest,
  ExportWorkerResponse,
  SpreadPlan,
} from '@shared/exportProtocol';
import { textLayerSvg } from '@shared/text';
import { ExportService, type ExportWorkerLike } from '../src/main/exportService';

class FakeWorker implements ExportWorkerLike {
  killed = false;
  private onMessage: ((m: ExportWorkerResponse) => void) | undefined;
  private onExit: ((code: number) => void) | undefined;
  constructor(private readonly behave: (r: ExportWorkerRequest, w: FakeWorker) => void) {}
  postMessage(message: ExportWorkerRequest): void {
    queueMicrotask(() => this.behave(message, this));
  }
  on(event: 'message' | 'exit', listener: never): void {
    if (event === 'message') this.onMessage = listener;
    else this.onExit = listener;
  }
  kill(): void {
    this.killed = true;
  }
  reply(m: ExportWorkerResponse): void {
    this.onMessage?.(m);
  }
  crash(): void {
    this.killed = true; // the process is gone
    this.onExit?.(1);
  }
}

const plan = (n: number): SpreadPlan => ({
  spreadId: `s${n}`,
  number: n,
  width: 10,
  height: 10,
  dpi: 300,
  background: '#fff',
  fileType: 'jpg',
  frames: [],
  files: [{ path: `/out/a_${n}.jpg`, left: 0, width: 10 }],
});

describe('ExportService', () => {
  it('reports each spread on its own: a failed or crashed spread does not stop the rest', async () => {
    const events: ExportEvent[] = [];
    const workers: FakeWorker[] = [];
    const finished = new Promise<void>((resolve) => {
      const service = new ExportService({
        workerCount: 2,
        emit: (e) => {
          events.push(e);
          if (e.type === 'finished') resolve();
        },
        spawn: () => {
          const w = new FakeWorker((r, self) => {
            if (r.plan.number === 2)
              self.reply({ type: 'failed', taskId: r.taskId, message: 'Photo not found: x.jpg' });
            else if (r.plan.number === 3) self.crash();
            else self.reply({ type: 'done', taskId: r.taskId, files: r.plan.files.map((f) => f.path) });
          });
          workers.push(w);
          return w;
        },
      });
      service.start([1, 2, 3, 4, 5].map(plan), '/out');
    });
    await finished;
    expect(events.at(-1)).toEqual({ type: 'finished', jobId: 1, done: 3, failed: 2 });
    expect(
      events
        .filter((e) => e.type === 'spread-failed')
        .map((e) => e.type === 'spread-failed' && [e.number, e.message]),
    ).toEqual([
      [2, 'Photo not found: x.jpg'],
      [3, 'The export worker stopped'],
    ]);
    // Workers are stopped once nothing is left, so they hold no memory while the user edits.
    expect(workers.filter((w) => !w.killed)).toHaveLength(0);
  });
});

describe('textLayerSvg', () => {
  it('scales mm to export pixels and escapes the text', () => {
    const svg = textLayerSvg(
      {
        texts: [
          {
            id: 't',
            rect: { x: 10, y: 20, w: 100, h: 30 },
            text: 'Ana & <Marko>',
            fontFamily: 'Georgia',
            fontSizePt: 72,
            lineHeight: 1.2,
            align: 'center',
            color: '#222222',
          },
        ],
      },
      { width: 6780, height: 2551, widthMm: 574, heightMm: 216 },
    )!;
    expect(svg).toContain('width="6780" height="2551" viewBox="0 0 574 216"');
    expect(svg).toContain('Ana &amp; &lt;Marko&gt;');
    expect(svg).toContain('font-family:&quot;Georgia&quot;, serif');
    expect(svg).toContain('font-size:25.4px');
    expect(textLayerSvg({ texts: [] }, { width: 1, height: 1, widthMm: 1, heightMm: 1 })).toBeUndefined();
  });
});
