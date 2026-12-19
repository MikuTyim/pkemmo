/**
 * P-12 30 段观察笔记（V1.1，2026-12-19 入库）
 *
 * 源头：`v3-design/P-12-observations.md` §2 表格，逐字录入，禁止改写。
 * 口径：
 *  - 每只 1 段，60–90 汉字，含标点总字符 ≤90，单段逗号 ≤6（P12-11）；
 *  - 30 段两两不同，动作锚点不重复；
 *  - 文案禁颜色/概率/稀有/捕捉/失败/错过等词，不含数字与版本词；
 *  - 玩家可见位置在图鉴二级「观察」，不计入 50 分母。
 * 解锁（V1.1 定稿，P12-12／A2-B-07／B-08）：入册只展示名字、族名、族徽、族冠、名牌；
 * 观察文按 `beastVisits` 解锁，≥1 次显示，0 次只出占位句，重复到访不重复叠加。
 */

export type ObservationFamily = 'bud' | 'crystal' | 'tide' | 'ember' | 'chime' | 'gloomcap';

export interface ObservationEntry {
  id: string;
  name: string;
  /** 与 roster.ts 的 family 一致，用于族徽/族冠查表 */
  family: ObservationFamily;
  /** P-08 修订稿 §2 性格关键词，P12-08 对照用 */
  personality: string;
  /** 动作锚点：每只唯一，P12-05 对照用 */
  anchor: string;
  text: string;
}

export const OBSERVATIONS: ObservationEntry[] = [
  {
    id: "CH-01",
    name: "苔团",
    family: "bud",
    personality: "慢热·好奇",
    anchor: "贴石阶滚",
    text: "苔团贴着石阶慢慢滚进来，在背阴处停了好一会儿，才把头顶两片嫩芽转向水盆。像在确认水还在，随后一动不动地晒着。院里的光挪过一寸，它也跟着挪一寸，直到影子盖住水盆。",
  },
  {
    id: "CH-02",
    name: "苔球",
    family: "bud",
    personality: "安静·独立",
    anchor: "背土丘蹲墙根",
    text: "苔球挑了墙根最凉的一块地，背着隆起的小土丘蹲下。等风把草屑吹到脚边，才慢慢挪半步，又把自己安回原处。直到墙影移过来，才抖落背上的土，慢慢往门边挪。",
  },
  {
    id: "CH-03",
    name: "芽芽",
    family: "bud",
    personality: "活泼·好奇",
    anchor: "绕花丛数花",
    text: "芽芽进门先绕花丛一圈，专挑刚冒头的嫩枝看，看完把身子挪到太阳底下，抖一抖叶尖，像在跟每一朵花打招呼，临走还回头数了一遍开过的花，才肯离开。",
  },
  {
    id: "CH-04",
    name: "露团",
    family: "bud",
    personality: "安静·黏人",
    anchor: "收草叶水珠",
    text: "露团从雾里滚出来，草叶上的水珠被它一路收走，到花丛边才停下，抖出一小圈湿印，然后挨着最矮的那株花坐下，直到雾散，才沿着湿印慢慢滚回门边。",
  },
  {
    id: "CH-05",
    name: "绒尾",
    family: "bud",
    personality: "安静·黏人",
    anchor: "贴灶台盖尾巴",
    text: "绒尾贴着灶台边坐下，尾巴盖住脚背。偶尔抬眼看看门口，像在等谁先开口。灶里的余温把它的绒毛烘得蓬松，灶火暗下去时，它把尾巴往门口挪了挪，才回屋。",
  },
  {
    id: "CH-06",
    name: "棱晶",
    family: "crystal",
    personality: "谨慎·好奇",
    anchor: "碎晶绕身",
    text: "棱晶停在院子正中，三块碎晶绕着它慢慢转，阳光穿过时它就把棱面转向亮处，有人靠近也只把碎晶收近一点，直到影子转了一圈，才肯换一个朝向，再继续守着。",
  },
  {
    id: "CH-07",
    name: "碎光",
    family: "crystal",
    personality: "活泼·黏人",
    anchor: "追光斑",
    text: "碎光追着花叶间漏下的光斑跑，跑到哪儿都要停一下，让光在自己的晶片上碎成几片，再回头看看有没有人跟上来，没人跟来，它就自己把光斑拨回花丛。",
  },
  {
    id: "CH-08",
    name: "霜棱",
    family: "crystal",
    personality: "安静·谨慎",
    anchor: "缩屋檐阴影",
    text: "霜棱缩在屋檐阴影里，体内那道沙线走得很慢，听见脚步就把棱角收圆，等人走远了才重新透出一点凉意，直到檐水滴下来，才往里侧缩了缩，再没有出来。",
  },
  {
    id: "CH-09",
    name: "星簇",
    family: "crystal",
    personality: "安静·独立",
    anchor: "等日头偏西",
    text: "星簇等到日头偏西才从墙后出来，挑最暗的角落站定，身上的小星屑一闪一闪，像把夜里的一小块天空带进了院子，有人抬头，它就多亮一颗给那个人看。",
  },
  {
    id: "CH-10",
    name: "镜晶",
    family: "crystal",
    personality: "谨慎·黏人",
    anchor: "对水缸照镜子",
    text: "镜晶对着水缸照了很久，把路过的云一张张收进额前那面小镜子里，照到满意才转身，镜面还留着一小片亮，直到水面起了波纹，才轻轻把镜子合上，水面也静了。",
  },
  {
    id: "CH-11",
    name: "潮泡",
    family: "tide",
    personality: "活泼·黏人",
    anchor: "挤水盆铺水膜",
    text: "潮泡一进院就往水盆边挤，把水膜铺在石沿上。两颗气泡上下浮着，像在跟水面说话。溅出来的水珠落了一地，水盆满了，它就把多余的水推回石缝里，像在收拾自己的小水洼。",
  },
  {
    id: "CH-12",
    name: "水母",
    family: "tide",
    personality: "安静·黏人",
    anchor: "飘苔边垂水丝",
    text: "水母飘到最湿的苔边落下，细长的水丝垂着，很久才轻轻抬一下，像在打盹，身下的青苔被它压出一小片水光，直到苔面被晒暖，才慢慢挪到更凉的那一边。",
  },
  {
    id: "CH-13",
    name: "泡芙",
    family: "tide",
    personality: "活泼·好奇",
    anchor: "戳水泡",
    text: "泡芙一路留下一串小水泡，到了花丛前逐个戳破，听见响声就高兴地原地转半圈，再把新的泡泡推到叶子底下，戳累了就趴在水洼边，看泡泡自己破掉。",
  },
  {
    id: "CH-14",
    name: "汐汐",
    family: "tide",
    personality: "黏人·胆怯",
    anchor: "台阶摊成水层",
    text: "汐汐踩着潮气进来，在阴凉的台阶上摊成薄薄一层，里面的小鱼游到哪儿，它就跟到哪儿，有人靠近便先缩成一团，等院里彻底静下来，才敢把小鱼放出来游一圈。",
  },
  {
    id: "CH-15",
    name: "浪团",
    family: "tide",
    personality: "活泼·好奇",
    anchor: "甩水珠追水球",
    text: "浪团把水珠甩得到处都是，追着自己滚出去的小水球跑，撞到篱笆才笑嘻嘻地回来，脚边又积起一小摊水，水球滚进草丛，它找了半天也没找着，最后索性坐进水里。",
  },
  {
    id: "CH-16",
    name: "焰穗",
    family: "ember",
    personality: "热情·护短",
    anchor: "坐阳光最足处",
    text: "焰穗在阳光最足的地方坐下，背上的暖纹慢慢亮起来，连脚边的土都被烘得发干，谁靠近就先挡在前面，直到院里的影子都偏向一边，才起身让路，把最暖的位置空出来。",
  },
  {
    id: "CH-17",
    name: "小火",
    family: "ember",
    personality: "热情·黏人",
    anchor: "绕灶台守火",
    text: "小火先绕灶台转两圈，确认火没灭，才在灶口蹲好。火星一跳一跳地跟着它的呼吸，偶尔抬头看看屋里的人。灶里只剩一点红，它就把那点红护在身前，不肯让它灭。",
  },
  {
    id: "CH-18",
    name: "炭团",
    family: "ember",
    personality: "安静·护短",
    anchor: "缩灶膛收光",
    text: "炭团缩在灶膛边，外壳的裂缝里透出橘红，谁走近它就把那点光往身体里收一收，等脚步声远了才重新亮起来，等灶膛彻底冷了，才把最后一点橘红含在嘴里。",
  },
  {
    id: "CH-19",
    name: "暖焰",
    family: "ember",
    personality: "热情·黏人",
    anchor: "贴花盆压火苗",
    text: "暖焰贴着花盆坐下，把头顶那簇小火苗压低，怕烤着花瓣，自己却舍不得挪开，末了只把一小片暖光留在花茎上，花枝被暖得轻轻一颤，它立刻把火苗又压低些。",
  },
  {
    id: "CH-20",
    name: "余烬",
    family: "ember",
    personality: "安静·独立",
    anchor: "背风角落落灰",
    text: "余烬最后才进院，挑了个背风的角落。身上掉下的灰落在青石上，堆成很小的一撮。风一吹又亮一下，天亮前，那撮灰被它自己拨回灶膛，只留下一点温，像留了一盏灯。",
  },
  {
    id: "CH-21",
    name: "铃羽",
    family: "chime",
    personality: "轻灵·敏感",
    anchor: "落花枝最高处",
    text: "铃羽落在花枝最高的地方，细长的身子随风轻晃，铃子碰到了也只响一声就收住，像怕惊动枝下打盹的虫，风停之后，它才把铃子从翅膀底下取出来，随后从花枝上下来。",
  },
  {
    id: "CH-22",
    name: "风铃",
    family: "chime",
    personality: "轻灵·安静",
    anchor: "挂花架等风",
    text: "风铃挂在花架下不动，等风来才响。响过之后又安静很久，像在听余音散尽。风停了仍朝着花丛那一边，直到最后一缕风过去，它才轻轻碰一下铃舌，然后从花架下离开。",
  },
  {
    id: "CH-23",
    name: "羽铃",
    family: "chime",
    personality: "敏感·胆怯",
    anchor: "躲花丛阴面",
    text: "羽铃躲进花丛的阴面，蓬松的绒羽散开又合拢，尾端那枚小铃始终不肯出声，只露出两只圆眼盯着院门，等人走开，才把尾端的小铃往羽团里藏好，连呼吸都放轻了。",
  },
  {
    id: "CH-24",
    name: "清响",
    family: "chime",
    personality: "轻灵·好奇",
    anchor: "站矮墙擦布哨",
    text: "清响站在向阳的矮墙上，把背上的布哨取下来擦了又擦，吹一声就停下来听远处，听完再吹一声更轻的，远处没有回应，它就把布哨收进背上的小袋，拍拍袋子才安心。",
  },
  {
    id: "CH-25",
    name: "铃兰",
    family: "chime",
    personality: "轻灵·黏人",
    anchor: "绕湿花圃垂花枝",
    text: "铃兰进门先绕着湿漉漉的花圃走，停在开得最好的一丛前，把花枝轻轻垂下来，像是要把那点香气分给院子，临走时把落在石阶上的花瓣一片片摆齐。",
  },
  {
    id: "CH-26",
    name: "夜蕈",
    family: "gloomcap",
    personality: "安静·夜行",
    anchor: "傍晚露头贴地",
    text: "夜蕈只在傍晚露头，伞盖下的菌褶贴着地面发淡光，走过的地方留下一线潮气，天亮前又悄悄退回墙根，有灯的地方它绕开走，只贴着墙根的湿痕，像从未来过一样。",
  },
  {
    id: "CH-27",
    name: "菌灯",
    family: "gloomcap",
    personality: "安静·黏人",
    anchor: "墙根张伞铺冷光",
    text: "菌灯缩在墙根的阴处，伞盖慢慢张开，把一点冷光铺在地上。不照人也不照门，只照着脚边一小块青苔。等院里的人都回屋了，才把光再放大一点，再慢慢合上伞盖。",
  },
  {
    id: "CH-28",
    name: "伞伞",
    family: "gloomcap",
    personality: "安静·护短",
    anchor: "撑菌伞偏苔藓",
    text: "伞伞撑着一把深色菌伞进来，伞下比别处暗一截，它就把伞往苔藓最厚的地方偏，自己半边身子露在光里，雨点落下来，它把伞往苔藓那边又偏了偏，直到雨停。",
  },
  {
    id: "CH-29",
    name: "幽菇",
    family: "gloomcap",
    personality: "安静·胆怯",
    anchor: "最静角落铺菌丝",
    text: "幽菇在院子最静的角落坐下，白绒一样的菌丝贴着地面铺开，许久才轻轻起伏一次，听见响动便立刻收拢，等院子彻底安静，才把菌丝一朵一朵收回去。",
  },
  {
    id: "CH-30",
    name: "夜露",
    family: "gloomcap",
    personality: "安静·独立",
    anchor: "散雾沿石缝挪",
    text: "夜露等到露水起来才到，伞沿一直在散雾，看不清它的脚。只看见雾里两点微光，沿着石缝慢慢挪到水盆边。雾散时它还在，只在石阶上留了一小片湿，等日头出来才散。",
  },
];

const BY_ID = new Map(OBSERVATIONS.map((item) => [item.id, item]));

export function observationFor(id: string | null | undefined): ObservationEntry | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

/** 观察文解锁门槛：到访 1 次（含本次）即解锁；0 次只出占位句 */
export const OBSERVATION_UNLOCK_VISITS = 1;

export function observationUnlocked(visits: number): boolean {
  return Number.isFinite(visits) && visits >= OBSERVATION_UNLOCK_VISITS;
}
