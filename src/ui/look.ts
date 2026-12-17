import { COLORS, SPECIES_INIT, type SpeciesId } from '../core/constants';
import { DEFAULT_OUTFIT, type Outfit } from '../core/catalog';
import type { Appearance } from '../core/rng';
import type { SaveData } from '../core/save';
import { STATUS, TITLE_TEXT } from '../core/strings';
import type { CreatureLook } from '../render/creature';

export function accentFor(colorIndex: number): string {
  return COLORS[(colorIndex + 6) % 12];
}

export function buildLook(input: {
  species: SpeciesId;
  colorIndex: number;
  appearance: Appearance;
  level: number;
  outfit?: Outfit;
  dyes?: Record<string, number>;
  clean?: number;
}): CreatureLook {
  return {
    species: input.species,
    color: COLORS[input.colorIndex] ?? COLORS[0],
    accent: accentFor(input.colorIndex),
    showAccent: input.level >= 3,
    appearance: input.appearance,
    level: input.level,
    outfit: input.outfit ?? DEFAULT_OUTFIT,
    dyes: input.dyes ?? {},
    clean: input.clean ?? 100,
  };
}

export function lookFromSave(save: SaveData): CreatureLook {
  return buildLook({
    species: save.species,
    colorIndex: save.colorIndex,
    appearance: save.appearance,
    level: save.level,
    outfit: save.outfit,
    dyes: save.dyes,
    clean: save.clean,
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
