import type { SpeciesId } from '../core/constants.ts';
import type { FamilyId } from './outfits.ts';

export type RosterFamily = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';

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
  unlockNote: string;
  starter: SpeciesId | null;
}

const STAGE_NOTES: [string, string, string] = [
  '刚遇见时只有掌心大，走两步就要歇一会儿。',
  '开始能跟上你的脚步，也会自己找乐子。',
  '已经能独当一面，仍会在傍晚蹭回你脚边。',
];

const STAGE_NAMES: [string, string, string] = ['幼体', '成长体', '成熟体'];

function entry(
  id: string,
  name: string,
  family: RosterFamily,
  familyLabel: string,
  artFamily: FamilyId,
  palette: number,
  unlockNote: string,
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
    unlockNote,
    starter,
  };
}

/** P-08 名册：6 族 × 5 只，共 30 只；初始只放苔团/棱晶/潮泡三选一 */
export const ROSTER: RosterEntry[] = [
  entry('CH-01', '苔团', 'bud', '绒芽族', 'bud', 2, '初始伙伴', 'bud'),
  entry('CH-02', '苔球', 'bud', '绒芽族', 'bud', 3, '冒险带回'),
  entry('CH-03', '芽芽', 'bud', '绒芽族', 'bud', 4, '访客亲密度 2'),
  entry('CH-04', '露团', 'bud', '绒芽族', 'bud', 5, '图鉴收集 5 只'),
  entry('CH-05', '绒尾', 'bud', '绒芽族', 'bud', 6, '等级 8'),
  entry('CH-06', '棱晶', 'crystal', '棱晶族', 'crystal', 1, '初始伙伴', 'crystal'),
  entry('CH-07', '碎光', 'crystal', '棱晶族', 'crystal', 7, '冒险带回'),
  entry('CH-08', '霜棱', 'crystal', '棱晶族', 'crystal', 8, '访客亲密度 4'),
  entry('CH-09', '星簇', 'crystal', '棱晶族', 'crystal', 9, '图鉴收集 10 只'),
  entry('CH-10', '镜晶', 'crystal', '棱晶族', 'crystal', 10, '等级 12'),
  entry('CH-11', '潮泡', 'tide', '潮泡族', 'tide', 0, '初始伙伴', 'tide'),
  entry('CH-12', '水母', 'tide', '潮泡族', 'tide', 11, '冒险带回'),
  entry('CH-13', '泡芙', 'tide', '潮泡族', 'tide', 4, '访客亲密度 6'),
  entry('CH-14', '汐汐', 'tide', '潮泡族', 'tide', 3, '图鉴收集 15 只'),
  entry('CH-15', '浪团', 'tide', '潮泡族', 'tide', 2, '等级 15'),
  entry('CH-16', '焰穗', 'ember', '焰穗族', 'crystal', 6, '冒险带回'),
  entry('CH-17', '小火', 'ember', '焰穗族', 'crystal', 8, '访客亲密度 8'),
  entry('CH-18', '炭团', 'ember', '焰穗族', 'crystal', 5, '图鉴收集 20 只'),
  entry('CH-19', '暖焰', 'ember', '焰穗族', 'crystal', 7, '等级 18'),
  entry('CH-20', '余烬', 'ember', '焰穗族', 'crystal', 9, '商城兑换'),
  entry('CH-21', '铃羽', 'chime', '铃羽族', 'tide', 10, '冒险带回'),
  entry('CH-22', '风铃', 'chime', '铃羽族', 'tide', 11, '访客亲密度 10'),
  entry('CH-23', '羽铃', 'chime', '铃羽族', 'tide', 0, '图鉴收集 24 只'),
  entry('CH-24', '清响', 'chime', '铃羽族', 'tide', 1, '等级 20'),
  entry('CH-25', '铃兰', 'chime', '铃羽族', 'tide', 3, '商城兑换'),
  entry('CH-26', '夜蕈', 'gloomcap', '夜蕈族', 'bud', 6, '冒险带回'),
  entry('CH-27', '菌灯', 'gloomcap', '夜蕈族', 'bud', 5, '访客亲密度 12'),
  entry('CH-28', '伞伞', 'gloomcap', '夜蕈族', 'bud', 4, '图鉴收集 28 只'),
  entry('CH-29', '幽菇', 'gloomcap', '夜蕈族', 'bud', 2, '等级 22'),
  entry('CH-30', '夜露', 'gloomcap', '夜蕈族', 'bud', 0, '商城兑换'),
];

export const STARTER_ROSTER: Record<SpeciesId, string> = {
  bud: 'CH-01',
  crystal: 'CH-06',
  tide: 'CH-11',
};

export function rosterById(id: string | null | undefined): RosterEntry | null {
  if (!id) return null;
  return ROSTER.find((item) => item.id === id) ?? null;
}

/** 旧档里直接存的是物种 id，迁移到名册 id */
export function rosterIdForSpecies(species: string): string | null {
  return STARTER_ROSTER[species as SpeciesId] ?? null;
}
