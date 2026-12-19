import type { SpeciesId } from '../core/constants.ts';
import type { FamilyId } from './outfits.ts';

export type RosterFamily = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';

/** 图鉴来源：只写来源一句，不写等级/次数等内部阈值；beast 为来院专属 */
export type RosterUnlockKind =
  | 'starter'
  | 'level'
  | 'adventure'
  | 'visitor'
  | 'codex'
  | 'shop'
  | 'beast';

export interface RosterUnlock {
  kind: RosterUnlockKind;
  /** 等级 / 远行完成次数 / 访客相遇数 / 图鉴总数 */
  value?: number;
}

export interface RosterEntry {
  id: string;
  name: string;
  family: RosterFamily;
  familyLabel: string;
  /** 纸偶资源族：新族复用最接近的三族素体，未解锁时只出剪影 */
  artFamily: FamilyId;
  palette: number;
  stageNames: [string, string, string];
  stageNotes: [string, string, string];
  /** 玩家可见的来源提示，一句，不写阈值 */
  unlockNote: string;
  unlock: RosterUnlock;
  starter: SpeciesId | null;
}

const STAGE_NOTES: [string, string, string] = [
  '刚遇见时只有掌心大，走两步就要歇一会儿。',
  '开始能跟上你的脚步，也会自己找乐子。',
  '已经能独当一面，仍会在傍晚蹭回你脚边。',
];

const STAGE_NAMES: [string, string, string] = ['幼体', '成长体', '成熟体'];

export const UNLOCK_NOTES: Record<RosterUnlockKind, string> = {
  starter: '一开始就在院子里',
  level: '再长大一点',
  adventure: '远行带回',
  visitor: '和客人多来几次',
  codex: '再多记几只就会遇见',
  shop: '商城兑换',
  beast: '它只肯自己走进院子',
};

function entry(
  id: string,
  name: string,
  family: RosterFamily,
  familyLabel: string,
  artFamily: FamilyId,
  palette: number,
  unlock: RosterUnlock,
  starter: SpeciesId | null = null
): RosterEntry {
  return {
    id,
    name,
    family,
    familyLabel,
    artFamily,
    palette,
    stageNames: STAGE_NAMES,
    stageNotes: STAGE_NOTES,
    unlockNote: UNLOCK_NOTES[unlock.kind],
    unlock,
    starter,
  };
}

/**
 * P-08 名册修订稿（V3.2-A-）：6 族 × 10 只，共 30 只。
 * 来源分布 3／6／6／6／3／3／3；`(artFamily, palette)` 30 组两两不同。
 * 商城 3 只（CH-20／25／30）各 120 绒币；来院专属 3 只（CH-04／14／18）。
 */
export const ROSTER: RosterEntry[] = [
  entry('CH-01', '苔团', 'bud', '绒芽族', 'bud', 2, { kind: 'starter' }, 'bud'),
  entry('CH-02', '苔球', 'bud', '绒芽族', 'bud', 3, { kind: 'adventure', value: 1 }),
  entry('CH-03', '芽芽', 'bud', '绒芽族', 'bud', 4, { kind: 'visitor', value: 2 }),
  entry('CH-04', '露团', 'bud', '绒芽族', 'bud', 5, { kind: 'beast' }),
  entry('CH-05', '绒尾', 'bud', '绒芽族', 'bud', 6, { kind: 'level', value: 8 }),
  entry('CH-06', '棱晶', 'crystal', '棱晶族', 'crystal', 1, { kind: 'starter' }, 'crystal'),
  entry('CH-07', '碎光', 'crystal', '棱晶族', 'crystal', 7, { kind: 'adventure', value: 2 }),
  entry('CH-08', '霜棱', 'crystal', '棱晶族', 'crystal', 8, { kind: 'visitor', value: 4 }),
  entry('CH-09', '星簇', 'crystal', '棱晶族', 'crystal', 9, { kind: 'codex', value: 8 }),
  entry('CH-10', '镜晶', 'crystal', '棱晶族', 'crystal', 10, { kind: 'level', value: 9 }),
  entry('CH-11', '潮泡', 'tide', '潮泡族', 'tide', 0, { kind: 'starter' }, 'tide'),
  entry('CH-12', '水母', 'tide', '潮泡族', 'tide', 11, { kind: 'adventure', value: 3 }),
  entry('CH-13', '泡芙', 'tide', '潮泡族', 'tide', 4, { kind: 'visitor', value: 5 }),
  entry('CH-14', '汐汐', 'tide', '潮泡族', 'tide', 3, { kind: 'beast' }),
  entry('CH-15', '浪团', 'tide', '潮泡族', 'tide', 2, { kind: 'level', value: 10 }),
  entry('CH-16', '焰穗', 'ember', '焰穗族', 'crystal', 6, { kind: 'adventure', value: 4 }),
  entry('CH-17', '小火', 'ember', '焰穗族', 'crystal', 2, { kind: 'visitor', value: 6 }),
  entry('CH-18', '炭团', 'ember', '焰穗族', 'crystal', 5, { kind: 'beast' }),
  entry('CH-19', '暖焰', 'ember', '焰穗族', 'crystal', 3, { kind: 'level', value: 7 }),
  entry('CH-20', '余烬', 'ember', '焰穗族', 'crystal', 4, { kind: 'shop', value: 120 }),
  entry('CH-21', '铃羽', 'chime', '铃羽族', 'tide', 10, { kind: 'adventure', value: 5 }),
  entry('CH-22', '风铃', 'chime', '铃羽族', 'tide', 5, { kind: 'visitor', value: 7 }),
  entry('CH-23', '羽铃', 'chime', '铃羽族', 'tide', 6, { kind: 'codex', value: 16 }),
  entry('CH-24', '清响', 'chime', '铃羽族', 'tide', 1, { kind: 'level', value: 6 }),
  entry('CH-25', '铃兰', 'chime', '铃羽族', 'tide', 7, { kind: 'shop', value: 120 }),
  entry('CH-26', '夜蕈', 'gloomcap', '夜蕈族', 'bud', 7, { kind: 'adventure', value: 6 }),
  entry('CH-27', '菌灯', 'gloomcap', '夜蕈族', 'bud', 8, { kind: 'visitor', value: 8 }),
  entry('CH-28', '伞伞', 'gloomcap', '夜蕈族', 'bud', 9, { kind: 'codex', value: 20 }),
  entry('CH-29', '幽菇', 'gloomcap', '夜蕈族', 'bud', 10, { kind: 'level', value: 5 }),
  entry('CH-30', '夜露', 'gloomcap', '夜蕈族', 'bud', 0, { kind: 'shop', value: 120 }),
];

export const STARTER_ROSTER: Record<SpeciesId, string> = {
  bud: 'CH-01',
  crystal: 'CH-06',
  tide: 'CH-11',
};

/** 新档同时入册的三只初始伙伴（选定族系驻院，其余两只点亮初见） */
export const INITIAL_ROSTER: string[] = ['CH-01', 'CH-06', 'CH-11'];

export function rosterById(id: string | null | undefined): RosterEntry | null {
  if (!id) return null;
  return ROSTER.find((item) => item.id === id) ?? null;
}

/** 旧档里直接存的是物种 id，迁移到名册 id */
export function rosterIdForSpecies(species: string): string | null {
  return STARTER_ROSTER[species as SpeciesId] ?? null;
}
