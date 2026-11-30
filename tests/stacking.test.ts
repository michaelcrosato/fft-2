// The stacking order of the overlays in #ui (src/ui/style.css). A script's fade covers the scene and its
// dialogue; what a script shows on that black (narration, chapter cards, choices, toasts) is drawn above
// it, or the player sees only black. e2e/transitions.spec.ts checks the same in a browser.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The z-index of the first rule whose selector list names `selector` and sets one. */
function zIndex(selector: string): number {
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (!selectors.split(',').some((s) => s.trim() === selector)) continue;
    const z = /z-index:\s*(\d+)/.exec(body);
    if (z) return Number(z[1]);
  }
  throw new Error(`no z-index for ${selector}`);
}

describe('overlay stacking', () => {
  it('draws narration, chapter cards, choices and toasts over the fade', () => {
    for (const s of ['.narration', '.titlecard', '.panel.prompt', '.toast']) expect(zIndex(s), s).toBeGreaterThan(zIndex('.fade'));
  });

  it('fades the scene, its dialogue and its pop-ups', () => {
    for (const s of ['.dialogue', '.banner', '.floater', '.menu']) expect(zIndex(s), s).toBeLessThan(zIndex('.fade'));
  });
});
