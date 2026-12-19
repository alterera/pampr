import type { Persona } from '@pampr/contracts';

export const BLANK_PERSONA: Persona = {
  core: '',
  hidden: '',
  wants: '',
  life: '',
  loves: '',
  hates: '',
  speech: '',
  comfort: '',
  intimacy: '',
  never: '',
  address: 'tum',
  replyWords: 18,
  teasePhotos: false,
  dayMoods: [],
  examples: [],
};

/** Without the rows that were left empty. */
export const tidyPersona = (p: Persona): Persona => ({
  ...p,
  dayMoods: p.dayMoods.filter((m) => m.trim()),
  examples: p.examples.filter((x) => x.user.trim() && x.reply.trim()),
});
