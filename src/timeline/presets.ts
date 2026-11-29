import type { Lang } from '../i18n';
import { DRAFTS } from './drafts';

/**
 * A scripted reply: what the hands do step by step. Used by the “second thoughts” mode
 * and by the one-tap ready-made replies.
 * - type: type the text;
 * - erase: backspace a few graphemes one by one (the text must be what was typed last);
 * - eraseAll: hold backspace until the field is empty;
 * - think: a pause, s (already randomised by the generator within the span);
 * - wander: the finger drifts over random keys without pressing, s;
 * - send: press send. A script without it never sends.
 */
export type Step =
  | { do: 'type'; text: string }
  | { do: 'erase'; text: string }
  | { do: 'eraseAll' }
  | { do: 'think'; s: [number, number] }
  | { do: 'wander'; s: number }
  | { do: 'send' };

export const PRESET_IDS = ['stages', 'lastWord', 'hesitate', 'never'] as const;
export type PresetId = (typeof PRESET_IDS)[number];
export const isPresetId = (x: unknown): x is PresetId => PRESET_IDS.includes(x as PresetId);

type Pick = <T>(arr: readonly T[]) => T;

const REREAD: [number, number] = [1, 1.8];

/** Anger, bargaining — each typed and wiped — then the actual reply (acceptance). */
export function stagesScript(lang: Lang, pick: Pick, reply: string): Step[] {
  const d = DRAFTS[lang];
  return [
    { do: 'type', text: pick(d.anger) },
    { do: 'think', s: REREAD },
    { do: 'eraseAll' },
    { do: 'think', s: [0.8, 1.5] },
    { do: 'type', text: pick(d.bargaining) },
    { do: 'think', s: REREAD },
    { do: 'eraseAll' },
    { do: 'think', s: [0.8, 1.5] },
    { do: 'type', text: reply || d.fallback },
    { do: 'send' },
  ];
}

/** “Let’s meet” → “call” → “text”: keeps swapping the last word(s). */
const LAST_WORD: Record<Lang, { base: string; tails: string[] }> = {
  en: { base: "Sure, let's ", tails: ['meet', 'call', 'text'] },
  ru: { base: 'Хорошо, давай ', tails: ['встретимся', 'созвонимся', 'спишемся'] },
  es: { base: 'Vale, mañana ', tails: ['quedamos', 'hablamos', 'nos escribimos'] },
  fr: { base: "D'accord, on ", tails: ['se voit', "s'appelle", "s'écrit"] },
};

const HESITATE_REPLY = '👍';

/** Starts a heartfelt answer, loses heart, and never sends anything. */
const NEVER: Record<Lang, string[]> = {
  en: ['Listen, I heard your voice message, and here is what I think about it:', 'Anyway,', 'Well'],
  ru: ['Слушай, я прослушал твоё голосовое, и вот что я об этом думаю:', 'В общем,', 'Ну'],
  es: ['Mira, escuché tu audio y esto es lo que pienso al respecto:', 'En fin,', 'Bueno'],
  fr: ["Écoute, j'ai écouté ton vocal, et voilà ce que j'en pense :", 'Bref,', 'Bon'],
};

export function presetScript(id: PresetId, lang: Lang, pick: Pick): Step[] {
  switch (id) {
    case 'stages':
      return stagesScript(lang, pick, '');
    case 'lastWord': {
      const { base, tails } = LAST_WORD[lang];
      const steps: Step[] = [{ do: 'type', text: base + tails[0] }];
      for (let i = 1; i < tails.length; i++) {
        steps.push({ do: 'think', s: [1, 1.6] }, { do: 'erase', text: tails[i - 1]! }, { do: 'think', s: [0.5, 0.9] });
        steps.push({ do: 'type', text: tails[i]! });
      }
      return [...steps, { do: 'think', s: [0.8, 1.2] }, { do: 'send' }];
    }
    case 'hesitate':
      return [
        { do: 'think', s: [0.5, 0.8] },
        { do: 'wander', s: 11 },
        { do: 'think', s: [0.4, 0.7] },
        { do: 'type', text: HESITATE_REPLY },
        { do: 'think', s: [0.6, 1] },
        { do: 'send' },
      ];
    case 'never': {
      const [long, short1, short2] = NEVER[lang];
      return [
        { do: 'type', text: long! },
        { do: 'think', s: [1.2, 1.8] },
        { do: 'eraseAll' },
        { do: 'think', s: [1, 1.5] },
        { do: 'type', text: short1! },
        { do: 'think', s: [1.2, 1.8] },
        { do: 'eraseAll' },
        { do: 'think', s: [1, 1.5] },
        { do: 'type', text: short2! },
        { do: 'think', s: [1.5, 2.2] },
        { do: 'eraseAll' },
        { do: 'think', s: [1.5, 2] },
      ];
    }
  }
}

/** What ends up sent (null = nothing), for tests. */
export function presetFinal(id: PresetId, lang: Lang): string | null {
  switch (id) {
    case 'stages':
      return DRAFTS[lang].fallback;
    case 'lastWord':
      return LAST_WORD[lang].base + LAST_WORD[lang].tails.at(-1)!;
    case 'hesitate':
      return HESITATE_REPLY;
    case 'never':
      return null;
  }
}
