import { COLORS, SPECIES_INIT, type SpeciesId } from '../core/constants.ts';
import type { Appearance } from '../core/rng.ts';
import type { SaveData } from '../core/save.ts';
import { STATUS, TITLE_TEXT } from '../core/strings.ts';
import type { CreatureLook } from '../render/creature.ts';

export function accentFor(colorIndex: number): string {
  return COLORS[(colorIndex + 6) % 12];
}

export function buildLook(input: {
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  level: number;
}): CreatureLook {
  return {
    species: input.species,
    color: COLORS[input.colorIndex] ?? COLORS[0],
    accent: accentFor(input.colorIndex),
    showAccent: input.level >= 3,
    appearance: input.appearance,
    level: input.level,
  };
}

export function lookFromSave(save: SaveData): CreatureLook {
  return buildLook({
    species: save.species,
    colorIndex: save.colorIndex,
    appearance: save.appearance,
    level: save.level,
  });
}

export function displayName(name: string, level: number): string {
  if (level >= 10) return `${TITLE_TEXT.form3}·${name}`;
  if (level >= 5) return `${TITLE_TEXT.form2}·${name}`;
  return name;
}

export function initialStats(species: SpeciesId) {
  return { ...SPECIES_INIT[species] };
}

export function formName(level: number): string {
  if (level >= 10) return TITLE_TEXT.form3;
  if (level >= 5) return TITLE_TEXT.form2;
  return STATUS.forms[0];
}
