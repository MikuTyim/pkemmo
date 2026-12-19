import { SPECIES_IDS, SPECIES_INIT } from '../core/constants.ts';
import { SPECIES_TEXT } from '../core/strings.ts';
import type { SpeciesDef } from './types.ts';

export const SPECIES_CATALOG: SpeciesDef[] = SPECIES_IDS.map((id) => ({
  id,
  name: SPECIES_TEXT[id].name,
  motif: SPECIES_TEXT[id].motif,
  tendency: SPECIES_TEXT[id].tendency,
  intro: SPECIES_TEXT[id].intro,
  stages: ['幼体', '成长体', '成熟体'] as const,
  baseStats: { ...SPECIES_INIT[id] },
}));
