/**
 * V3.3-A 见闻 / 小传：30 契兽 + 8 访客，共 38 条。
 *
 * 口径：
 * - 条目 id 与 roster / visitors 同源（CH-xx / VS-xx），解锁即写存档，幂等不重复弹；
 * - 文本为一句小传，不复用图鉴观察文，避免同一页出现两段相同内容；
 * - 玩家可见，禁用词与 copy-words 同源。
 */

export type TaleGroup = 'beast' | 'visitor';

export interface TaleEntry {
  id: string;
  name: string;
  group: TaleGroup;
  text: string;
}

export const TALES: TaleEntry[] = [
  { id: 'CH-01', name: '苔团', group: 'beast', text: '它把每一片新叶都数过，才肯挪到水盆边。' },
  { id: 'CH-02', name: '苔球', group: 'beast', text: '墙根那块阴凉是它认下的位置，风也吹不动。' },
  { id: 'CH-03', name: '芽芽', group: 'beast', text: '进门先问花，出门还要回头再看一眼。' },
  { id: 'CH-04', name: '露团', group: 'beast', text: '它走过的地方会留下湿印，像一小串脚印。' },
  { id: 'CH-05', name: '绒尾', group: 'beast', text: '灶台边的余温，是它每天都要去守的。' },
  { id: 'CH-06', name: '棱晶', group: 'beast', text: '它转棱面的时候，光会在地上碎成几片。' },
  { id: 'CH-07', name: '碎光', group: 'beast', text: '追不到光斑也不恼，自己把它拨回花丛。' },
  { id: 'CH-08', name: '霜棱', group: 'beast', text: '听见脚步就把棱角收圆，凉意也藏起来。' },
  { id: 'CH-09', name: '星簇', group: 'beast', text: '它把夜里的一小块天空带进了院子。' },
  { id: 'CH-10', name: '镜晶', group: 'beast', text: '水缸里的云，被它一张张收进额前。' },
  { id: 'CH-11', name: '潮泡', group: 'beast', text: '水膜铺满石沿，气泡就一颗颗浮上来。' },
  { id: 'CH-12', name: '水母', group: 'beast', text: '它垂着水丝打盹，青苔被压出一小片光。' },
  { id: 'CH-13', name: '泡芙', group: 'beast', text: '每戳破一个泡泡，它都要原地转半圈。' },
  { id: 'CH-14', name: '汐汐', group: 'beast', text: '院里静下来，它才敢把小鱼放出来游。' },
  { id: 'CH-15', name: '浪团', group: 'beast', text: '水球滚进草丛，它找不着，索性坐进水里。' },
  { id: 'CH-16', name: '焰穗', group: 'beast', text: '最暖的位置它自己不用，先留给别人。' },
  { id: 'CH-17', name: '小火', group: 'beast', text: '灶里只剩一点红，它也要护着不让灭。' },
  { id: 'CH-18', name: '炭团', group: 'beast', text: '裂缝里的橘红，只肯在没人时亮起来。' },
  { id: 'CH-19', name: '暖焰', group: 'beast', text: '怕烤着花瓣，它把火苗压得低低的。' },
  { id: 'CH-20', name: '余烬', group: 'beast', text: '天亮前，它把最后一点温拨回灶膛。' },
  { id: 'CH-21', name: '铃羽', group: 'beast', text: '铃子只响一声，怕惊动枝下打盹的虫。' },
  { id: 'CH-22', name: '风铃', group: 'beast', text: '风停了，它还朝着花丛那一边等。' },
  { id: 'CH-23', name: '羽铃', group: 'beast', text: '尾端的小铃藏进羽团，连呼吸都放轻。' },
  { id: 'CH-24', name: '清响', group: 'beast', text: '吹一声，听一会儿，再吹一声更轻的。' },
  { id: 'CH-25', name: '铃兰', group: 'beast', text: '落在石阶上的花瓣，它一片片摆齐。' },
  { id: 'CH-26', name: '夜蕈', group: 'beast', text: '有灯的地方它绕开，只贴墙根的湿痕走。' },
  { id: 'CH-27', name: '菌灯', group: 'beast', text: '冷光不照人，只照脚边一小块青苔。' },
  { id: 'CH-28', name: '伞伞', group: 'beast', text: '伞往苔藓那边偏，自己半边身子在光里。' },
  { id: 'CH-29', name: '幽菇', group: 'beast', text: '菌丝铺开又收拢，像一次很轻的呼吸。' },
  { id: 'CH-30', name: '夜露', group: 'beast', text: '雾散时它还在，只留一小片湿的石阶。' },
  { id: 'VS-01', name: '苔苔', group: 'visitor', text: '背上一层薄苔，走路像一小块会动的石头。' },
  { id: 'VS-02', name: '砾砾', group: 'visitor', text: '喜欢什么就往门口堆什么，最圆的石头留给你。' },
  { id: 'VS-03', name: '铃兰', group: 'visitor', text: '它记得你院子里每一种花的味道。' },
  { id: 'VS-04', name: '纸灯', group: 'visitor', text: '把灯放在门口，让晚归的人知道这里有光。' },
  { id: 'VS-05', name: '潮仔', group: 'visitor', text: '一半在光里，一半在影里，被吓到就缩成团。' },
  { id: 'VS-06', name: '星眠', group: 'visitor', text: '把星星当路标，也记得每个夜里亮灯的院子。' },
  { id: 'VS-07', name: '蜜栗', group: 'visitor', text: '放下一样，拿走一样，从不白拿。' },
  { id: 'VS-08', name: '雾生', group: 'visitor', text: '来的时候没有声音，院子里先起一层薄雾。' },
];

export const TALE_TOTAL = TALES.length;

const TALE_BY_ID = new Map(TALES.map((item) => [item.id, item]));

export function taleById(id: string): TaleEntry | null {
  return TALE_BY_ID.get(id) ?? null;
}

export function isTaleId(id: string): boolean {
  return TALE_BY_ID.has(id);
}

/** 同一行为 5 次内不重复：到访与出锅各 6 句，句式不撞车。 */
export const TALE_LINES = {
  visitor: [
    '它在门口站了一会儿，才慢慢走进来。',
    '它先看了看院子，再挑了个位置坐下。',
    '它把带来的东西放在门边，没有出声。',
    '它绕着院子走了一圈，回到你面前。',
    '它抬头看了看天，又低头看了看你。',
    '它坐得很端正，尾巴却一直轻轻晃。',
  ],
  beast: [
    '它从墙根慢慢挪进来，先闻了闻地面。',
    '它在院里停了停，挑了个背风的角落。',
    '它抬头看了看你，又低头整理自己的毛。',
    '它绕着水盆走了半圈，才坐下来。',
    '它把爪子收好，安安静静地待着。',
    '它往门口看了一眼，还是留了下来。',
  ],
  cook: [
    '{dish}出锅了，热气把它的鼻子熏得一动一动。',
    '{dish}刚盛好，它就凑过来闻了闻。',
    '{dish}放在它面前，它先看了看你。',
    '{dish}还温着，它小口小口地吃。',
    '{dish}的香味飘远，它跟着走了两步。',
    '{dish}见了底，它把碗推回你手边。',
  ],
} as const;
