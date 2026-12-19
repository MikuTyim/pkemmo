import { COLORS, SPECIES_INIT, type SpeciesId } from '../core/constants.ts';
import type { Appearance } from '../core/rng.ts';
import type { SaveData } from '../core/save.ts';
import { STATUS, TITLE_TEXT } from '../core/strings.ts';
import { stageForLevel } from '../data/outfits.ts';
import type { CreatureLook } from '../render/creature.ts';
import { puppetSlots, type PuppetState } from '../render/sprite.ts';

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
    colorIndex: input.colorIndex,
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

/** 存档 → 纸偶图层状态：六槽位直接读 wardrobe.slots，未知 id 由渲染层回落到默认件 */
export function puppetFromSave(save: SaveData): PuppetState {
  return {
    family: save.species,
    stage: stageForLevel(save.level),
    slots: puppetSlots(save.wardrobe),
    palettePrimary: save.wardrobe.palette.primary,
    pattern: save.appearance.pattern,
    patternId: save.wardrobe.slots.pattern,
    back: save.appearance.back,
    eyes: save.appearance.eyes,
    mood: save.creature.needs.mood,
  };
}

/** 创建流程预览：未存档，六槽位为空 */
export function puppetFromLook(look: CreatureLook, colorIndex: number): PuppetState {
  return {
    family: look.species,
    stage: stageForLevel(look.level),
    slots: {},
    palettePrimary: colorIndex,
    pattern: look.appearance.pattern,
    back: look.appearance.back,
    eyes: look.appearance.eyes,
    mood: 60,
  };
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
