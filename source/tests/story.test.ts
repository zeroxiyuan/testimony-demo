/**
 * 故事线是内容，不是规则。但它必须覆盖十二案、能读、能收尾。
 */
import { describe, expect, it } from 'vitest';
import { CHAPTERS, finaleText, storyOpening, storyOutro } from '../src/core/story.ts';
import type { StoryRecord } from '../src/core/story.ts';

function record(over: Partial<StoryRecord> = {}): StoryRecord {
  return { index: 0, verdict: 'suspend', target: null, right: false, ...over };
}

describe('章节', () => {
  it('十二案都有章节，章节连续、无空洞', () => {
    const seen: number[] = [];
    for (let i = 1; i <= 12; i++) {
      const ch = storyOpening(i).chapter;
      expect(ch.title.length).toBeGreaterThan(0);
      expect(storyOpening(i).lines.length).toBeGreaterThan(0);
      if (!seen.includes(ch.from)) seen.push(ch.from);
    }
    expect(seen).toEqual([1, 3, 6, 9, 11]);
    expect(CHAPTERS.length).toBe(5);
    expect(CHAPTERS[0].from).toBe(1);
    expect(CHAPTERS[CHAPTERS.length - 1].to).toBe(12);
  });
});

describe('旧案记忆', () => {
  it('下一案的开场会记得上一案', () => {
    const right = record({ verdict: 'accuse', target: 0, right: true });
    expect(storyOpening(2, [right]).lines[0]).toContain('上一案你起诉了林伯川');

    const wrong = record({ verdict: 'accuse', target: 1, right: false });
    expect(storyOpening(2, [wrong]).lines[0]).toContain('还在卷宗');

    const suspended = record({ verdict: 'suspend' });
    expect(storyOpening(2, [suspended]).lines[0]).toContain('家属');
  });
});

describe('结案后的故事', () => {
  it('抓对了人：说纸面上成立；抓错了：说不成立', () => {
    const right = storyOutro(1, record({ verdict: 'accuse', target: 0, right: true }), []);
    expect(right.join('')).toContain('纸面上成立');
    expect(right.join('')).toContain('林伯川');

    const wrong = storyOutro(1, record({ verdict: 'accuse', target: 1, right: false }), []);
    expect(wrong.join('')).toContain('不成立');
    expect(wrong.join('')).toContain('周素云');
  });

  it('存疑/压下也有后续，不返回空', () => {
    expect(storyOutro(3, record({ verdict: 'suspend' }), []).length).toBeGreaterThan(0);
    expect(storyOutro(9, record({ verdict: 'bury' }), []).length).toBeGreaterThan(0);
    expect(storyOutro(12, record({ verdict: 'suspend' }), []).join('')).toContain('十二本卷宗');
  });

  it('错得越多，故事越重', () => {
    const wrongs = [1, 2, 3].map((i) =>
      record({ index: i, verdict: 'accuse', target: 0, right: false }),
    );
    const lines = storyOutro(4, record({ verdict: 'suspend' }), wrongs);
    expect(lines.join('')).toContain('记不清');
  });
});

describe('最后一页', () => {
  it('三个选择都给出完整结局', () => {
    for (const choice of ['submit', 'burn', 'keep'] as const) {
      const lines = finaleText(choice, [
        record({ verdict: 'accuse', target: 0, right: false }),
        record({ verdict: 'suspend' }),
      ]);
      expect(lines.length).toBeGreaterThanOrEqual(3);
      expect(lines.join('')).toContain('卷宗');
    }
  });

  it('判对的案子和判错的案子，结局措辞不同', () => {
    const clean = finaleText('submit', [record({ verdict: 'accuse', target: 0, right: true })]);
    const dirty = finaleText('submit', [record({ verdict: 'accuse', target: 1, right: false })]);
    expect(clean.join('')).not.toBe(dirty.join(''));
    expect(dirty.join('')).toContain('不会因为卷宗交上去就回来');
  });
});
