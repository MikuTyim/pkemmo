// 所有玩家可见文案集中在本文件，便于扫描与替换。
import { BRAND_NAME, type SlotId, type SpeciesId } from './constants.ts';

export const COLOR_NAMES = [
  '苔青',
  '雾蓝',
  '潮青',
  '麦金',
  '陶橙',
  '暮紫',
  '藕粉',
  '沙褐',
  '石墨',
  '雪白',
  '深靛',
  '苔黄',
];

export const SPECIES_TEXT: Record<
  SpeciesId,
  { name: string; motif: string; tendency: string; intro: string }
> = {
  bud: {
    name: '绒芽族',
    motif: '绒毛 · 苔藓 · 孢子',
    tendency: '亲和倾向',
    intro: '孢子落在毛茸茸的肩上，它用整个身体记住你的气味。',
  },
  crystal: {
    name: '晶簇族',
    motif: '棱面晶体 · 悬浮碎块',
    tendency: '聪慧倾向',
    intro: '半透明的棱面里折着微光，碎块绕着它缓缓旋转。',
  },
  tide: {
    name: '潮涌族',
    motif: '凝胶水膜 · 气泡',
    tendency: '活力倾向',
    intro: '水膜包裹着流动的身体，气泡从深处一颗颗浮上来。',
  },
};

export const CREATE = {
  brandTag: '契约仪式',
  steps: ['选族', '取名', '主色', '外观', '确认'],
  fields: {
    name: '名字',
    species: '族系',
    color: '主色',
    appearance: '外观',
  },
  s1Title: '选择你的契兽',
  s1Sub: '三族契兽沉睡在共鸣之环里，选择与你心跳相合的一族。',
  s2Title: '为契兽取名',
  s2Sub: '2~8 个字符，可用中文、英文字母和数字。',
  s2Placeholder: '输入名字',
  s2Random: '换个名字',
  s3Title: '选择主色',
  s3Sub: '十二种低饱和色，定下它与世界共鸣的基调。',
  s4Title: '凝定外观',
  s4Sub: '骰子重掷外观，种子相同则外观相同。',
  s4Reroll: '掷骰',
  s4SeedLabel: '种子',
  s4SeedApply: '复现',
  s4Combo: '组合',
  s5Title: '确认契约',
  s5Sub: '确认后，这段共鸣会写入你的存档。',
  s5Start: '契约成立',
  next: '下一步',
  prev: '上一步',
  entrance: '契约成立',
  appearanceLabels: {
    crown: '头冠',
    back: '背饰',
    pattern: '斑纹',
    eyes: '眼型',
  },
  nameErrors: {
    empty: '请先给契兽取个名字',
    short: '名字至少 2 个字符',
    long: '名字最多 8 个字符',
    invalid: '只能使用中文、英文字母和数字',
    numeric: '名字不能全是数字',
  },
  seedInvalid: '种子需为 1~8 位十六进制字符',
};

export const APPEARANCE_TEXT = {
  crowns: ['苔球冠', '棱芽冠', '浮泡冠'],
  backs: ['碎环饰', '扇叶饰'],
  patterns: ['滴状斑', '环状纹', '斜向纹'],
  eyes: ['柔弧眼', '圆亮眼'],
};

export const RANDOM_NAMES: Record<SpeciesId, string[]> = {
  bud: ['苔团', '绒栗', '孢布', '茸丘', '青苔', '毛毛'],
  crystal: ['棱晶', '澈棱', '碎光', '晶簇', '明砂', '棱角'],
  tide: ['潮泡', '汐团', '涌珠', '水膜', '泡泡', '潮汐'],
};

export const HOME = {
  levelShort: 'Lv',
  expLabel: '共鸣值',
  maxLevel: '已至成熟',
  upgradeReady: '可升级',
  nextLevelHint: '距下一级',
  fullness: '饱食度',
  goal: '今日目标',
  goalUnit: '共鸣值',
  stats: {
    vigor: '活力',
    wit: '聪慧',
    bond: '亲和',
    mood: '心情',
  },
  actions: {
    study: { name: '学习', desc: '记忆配对' },
    play: { name: '玩闹', desc: '节奏接取' },
    feed: { name: '进食', desc: '挑选食物' },
  },
  feedLeft: '今日剩余',
  feedUnit: '次',
  settings: '设置',
  status: '状态',
  tapHint: '轻触契兽查看状态',
  rewardHint: '达成后可挑选纪念',
  rewardDone: '今日纪念已领取',
};

export const TOAST = {
  feedLimit: '今天的进食次数用完了',
  full: '吃不下了，等明天再喂吧',
  noFood: '食盆空了，去远行带点食材回来',
  away: '它去远行了，先等它回来',
  dailyCap: '今天的共鸣值已满，明天继续',
  clockLocked: '设备时间异常，请校准系统时间',
  clockRecover: '按当前时间继续',
  clockRecovered: '时间已校正，可以继续玩了',
  rewardClaimed: '纪念已收入收藏',
  materialQuota: '今日材料配额已满',
  saved: '已保存',
};

/* ---------------- P-07 点触互动 ---------------- */

export const BOND_LABEL = '羁绊';

export const TOUCH = {
  title: '互动',
  head: '摸头',
  tease: '逗玩',
  feed: '喂食',
  brush: '梳毛',
  today: '今日互动',
  countUnit: '次',
  dragHint: '点一下背部就可以梳毛',
  usedUp: '今天已经摸够了',
  awayHint: '它不在院子里',
  lines: {
    'D-01': '它眯起眼睛，往你手心蹭。',
    'D-02': '它把头顶到你掌下，示意继续。',
    'D-03': '它抖了抖耳朵，没躲。',
    'D-04': '它舒服得打了个小呼噜。',
    'D-05': '它侧过头，让你摸到下巴。',
    'D-06': '它伸出爪子，轻轻搭在你手腕上。',
    'D-13': '它小口小口地吃，怕掉渣。',
    'D-14': '它吃到一半抬头看你，确认你还在。',
    'D-15': '它把最好吃的那口留到了最后。',
    'D-16': '它吃完舔了舔嘴角，很满足。',
    'D-21': '它扑了个空，又装作本来就想这样。',
    'D-22': '它绕着你转了一圈，尾巴扫过你的手。',
    'D-23': '它把玩具叼到你脚边，等你再扔一次。',
    'D-24': '它跳起来，耳朵差点碰到你的下巴。',
    'D-25': '它假装不理，尾巴却一直跟着你动。',
    'D-26': '它先是躲了一下，后来把背拱起来。',
    'D-27': '梳到一半，它舒服得趴下了。',
    'D-28': '毛絮飞起来，它伸手去抓。',
    'D-29': '它变蓬松了，自己也有点不习惯。',
    'D-30': '它往旁边挪了一步，回头看你。',
    'D-31': '它把爪子搭在你手上，示意先停一下。',
    'D-32': '它打了个哈欠，假装什么都没发生。',
    'D-33': '它在门口抖了抖身上的灰，先找你。',
    'D-34': '它把背包往你脚边一放，等你打开。',
    'D-35': '它走了很远，回来还是先蹭了蹭你。',
    'D-36': '它抬头看你，像在问今天有没有想它。',
  } as Record<string, string>,
};

/* ---------------- P-07 远行冒险 ---------------- */

export const ADVENTURE = {
  title: '远行',
  entry: '远行木牌',
  sub: '让它自己出门走一趟，回来会带些东西',
  locked: '等级 3 后，院门口的木牌会亮起来',
  dailyLeft: '今日可派遣',
  away: '远行中',
  awayYard: '它正在远行，院子里暂时安静',
  awayHint: '它不在时，日常和点触暂时不能用',
  remaining: '还剩',
  pending: '它回来了',
  pendingHint: '先看看它带回了什么',
  dispatch: '出发',
  cancel: '再想想',
  recall: '召回',
  recallWarn: '现在接它回来，只能按已走时长折算保底，共鸣最低 1 点。',
  recallConfirm: '接它回来',
  confirmTitle: '确认派遣',
  returnAt: '预计归来',
  risk: '风险',
  food: '路粮',
  dryFood: '干粮',
  foodHint: '干粮优先消耗，不触发喂食加成',
  noFood: '没有可用的路粮',
  maxDaily: '今天它跑累了，明天再出发',
  awayBlock: '它还在远行',
  tierLocked: '还没解锁',
  base: '基础带回',
  claim: '收下',
  again: '再次出发',
  pet: '摸摸它',
  eventLog: '途中事件',
  expand: '展开全部',
  collapse: '收起',
  bigSuccess: '走得很远',
  earlyReturn: '提前归来',
  recalledTitle: '接它回来了',
  resonance: '共鸣',
  materials: '材料',
  ingredients: '食材',
  rare: '特别掉落',
  noEvent: '这次路上很安静。',
  offlineTitle: '你不在的时候',
  offlineSub: '它自己过了这一段时间',
  offlineClaim: '收下',
  offlineSkip: '跳过',
  capped: '今天的共鸣已经满了，材料照常收下',
  foodNames: {
    moss: '苔露团',
    candy: '棱糖',
    jelly: '潮泡冻',
  } as Record<string, string>,
  foodStock: '剩',
  foodUnit: '份',
  remote: '看看它',
  remoteUsed: '今天已经看过它了',
};

export const MEMORY = {
  title: '记忆配对',
  sub: '翻开两张相同的纹样，凑齐四对',
  time: '剩余时间',
  pairs: '已配对',
  earlyEnd: '提前结束',
  flipHint: '轻触卡牌翻开',
};

export const RHYTHM = {
  title: '节奏接取',
  sub: '光点落下时轻触接住，漏掉也不扣分',
  hits: '命中',
  time: '剩余时间',
  hint: '轻触下落的光点',
};

export const FEED = {
  title: '进食',
  sub: '挑一份食物，慢慢吃完',
  choose: '选择食物',
  eat: '喂食',
  eating: '正在进食…',
  stock: '剩',
  unit: '份',
  empty: '空了',
  foods: [
    { id: 'moss', name: '苔露团', note: '湿润清甜' },
    { id: 'candy', name: '棱糖', note: '脆生生地响' },
    { id: 'jelly', name: '潮泡冻', note: '会轻轻晃' },
  ],
};

export const RESULT = {
  title: '共鸣结束',
  exp: '共鸣值',
  stat: '属性成长',
  mood: '心情',
  more: '继续',
  capped: '已达今日上限',
  appetite: '饱食不足',
};

export const UNLOCKS: Record<number, string> = {
  2: '玩闹命中上限提升，最高可得 40 共鸣值',
  3: '解锁辅色：斑纹启用第二色相',
  4: '头冠可以替换了',
  5: '形态进阶：成长体，体型增大并浮现光环',
  7: '背饰槽解锁，可以更换背饰',
  10: '成熟体：体型再度增大，获得称号「共鸣之契」',
};

export const LEVELUP = {
  title: '共鸣提升',
  level: '等级',
  unlockTitle: '本次解锁',
  noUnlock: '新的共鸣在体内安静回响',
  happy: '它看起来很开心',
};

export const GOAL = {
  title: '今日目标达成',
  sub: '累计 100 共鸣值，挑选一件纪念。',
  choose: '选择一件',
  claimed: '今日纪念已领取',
  nextDay: '明天会有新的纪念',
};

export const REWARDS: Record<string, { name: string; kind: string }> = {
  'ME-01': { name: '苔纹挂坠', kind: '装饰件' },
  'ME-02': { name: '星屑贴纸', kind: '贴纸' },
  'ME-03': { name: '潮声贝壳', kind: '装饰件' },
  'ME-04': { name: '棱光碎晶', kind: '贴纸' },
  'ME-05': { name: '绒羽绒球', kind: '装饰件' },
  'ME-06': { name: '琥珀纽扣', kind: '贴纸' },
  'ME-07': { name: '铃兰书签', kind: '贴纸' },
  'ME-08': { name: '月白小灯', kind: '装饰件' },
  'ME-09': { name: '藤编小篮', kind: '装饰件' },
  'ME-10': { name: '雾色玻璃珠', kind: '装饰件' },
  'ME-11': { name: '蜜栗印章', kind: '贴纸' },
  'ME-12': { name: '旧木门牌', kind: '装饰件' },
};

export const REWARD_ORDER = [
  'ME-01',
  'ME-02',
  'ME-03',
  'ME-04',
  'ME-05',
  'ME-06',
  'ME-07',
  'ME-08',
  'ME-09',
  'ME-10',
  'ME-11',
  'ME-12',
];

export const SETTINGS = {
  title: '设置',
  save: '存档',
  saveHint: '单档位，自动保存',
  export: '导出存档',
  import: '导入存档',
  exportHint: '换设备时可以把存档带过去。',
  importHint: '粘贴导出的存档文本，读得出来才会写入。',
  importPlaceholder: '在这里粘贴存档文本',
  importOk: '存档已导入',
  importFail: '导入未完成：',
  copy: '复制',
  copied: '已复制',
  download: '下载文件',
  clear: '清空存档',
  clearHint: '会同时清理最近 3 天备份',
  clearWarn: '清空后等级、外观、绒币、装扮与收藏都会消失，且无法恢复。',
  clearConfirmTitle: '真的要清空吗？',
  clearContinue: '继续',
  cancel: '取消',
  clearTypeHint: '请输入「清档」以确认',
  clearPlaceholder: '清档',
  clearConfirm: '确认清空',
  clearMismatch: '输入不匹配，无法清空',
  version: '版本',
  close: '关闭',
  backToCreate: '重新契约',
  groupPlay: '游玩',
  groupSave: '存档',
  groupAbout: '关于',
  groupDanger: '危险区',
  motion: '界面动效',
  motionOn: '开',
  motionOff: '关',
  motionHint: '关掉后界面切换与弹窗不再有动画',
  guideReplay: '重看引导',
  guideReplayHint: '从摸头开始再走一遍',
  aboutContent: '内容版本',
  aboutAudio: '音频',
  aboutAudioValue: '本版没有音频',
  aboutHint: '单机养成，不联网、不排行。',
  telemetry: '本地埋点',
  telemetryHint: '只存本机，可导出查看',
  telemetryExport: '导出',
};

/** 首次引导：G1 摸头 → G2 日常 → G3 首购 → 穿上；降级为看一件商品 */
export const GUIDE = {
  step1: '先摸摸它的头',
  step1Hint: '在小院里点一下它的头试试。',
  step1Action: '摸摸它',
  step1Elsewhere: '回小院和它打个招呼',
  step1ElsewhereHint: '先在院子里摸摸它，再往下走。',
  step1Back: '回小院',
  step2: '今天的约定在「日常」',
  step2Hint: '去看看今天能做点什么。',
  step2Action: '去日常',
  step3: '给它买一件小东西',
  step3Hint: '商城里有便宜的小件，买完就能穿上。',
  step3Action: '去商城',
  step4: '买到的装扮去穿上',
  step4Hint: '在装扮页选一件穿上，就算完成了。',
  step4Action: '去装扮',
  browse: '打开商城看一件商品',
  browseHint: '绒币不够也没关系，先看看有什么。',
  browseAction: '去商城',
  skip: '跳过',
};

/** 回归提示：第 2 天起每次最多 1 条，总共最多 3 条 */
export const TIPS: string[] = [
  '远行回来会带回材料，记得去门口看看。',
  '门口有客人的包裹时，点一下就能收下。',
  '手帐会把今天做过的小事记下来。',
];

export const STATUS = {
  title: '契约状态',
  attributes: '属性',
  appearance: '外观',
  collection: '收藏',
  codex: '契谱',
  emptyCollection: '还没有纪念，达成每日目标试试。',
  accentLocked: '辅色将在 Lv.3 解锁',
  crownLocked: '头冠替换将在 Lv.4 解锁',
  backLocked: '背饰槽将在 Lv.7 解锁',
  codexSub: '记录已相遇的契兽',
  codexSelf: '当前契约',
  codexLocked: '还没有遇见',
  formTitle: '形态',
  forms: ['幼体', '成长体', '成熟体'],
  close: '返回',
  titleSuffix: '称号',
};

export const SPECIES_STAT_LABEL: Record<SpeciesId, string> = {
  bud: '亲和',
  crystal: '聪慧',
  tide: '活力',
};

export const UI = {
  brand: BRAND_NAME,
  versionLabel: '版本',
  confirm: '确定',
  yes: '是',
  no: '否',
  loading: '共鸣中…',
};

export const TITLE_TEXT = {
  form2: '成长体',
  form3: '成熟体',
  matureTitle: '共鸣之契',
};

/* ---------------- V3 导航与页面骨架 ---------------- */

export const SLOT_TEXT: Record<SlotId, string> = {
  head: '头部',
  body: '身体',
  hand: '手部',
  foot: '脚部',
  back: '背部',
  accessory: '饰品',
  pattern: '花纹',
  palette: '配色',
};

export const NAV = {
  yard: '小院',
  daily: '日常',
  codex: '图鉴',
  dress: '装扮',
  shop: '商城',
  journal: '手帐',
};

export const TOPBAR = {
  coins: '绒币',
  settings: '设置',
  back: '返回',
  dayPrefix: '第',
  dayUnit: '天',
  separator: ' · ',
};

export const YARD = {
  levelLabel: 'Lv',
  idleHint: '它正在院子里做自己的事',
  tapHint: '轻触契兽查看状态',
  goalBubble: '今日目标可以领取了',
  needs: {
    mood: '心情',
    fullness: '饱食',
    neat: '整洁',
  },
  needLow: {
    mood: '它有点闷',
    fullness: '它有点饿了',
    neat: '它有点乱',
  },
  actionTitle: '行动',
  travel: '远行',
  eventGoal: '今日目标可以领取了',
  eventPackage: '门口有东西等你收下',
  eventVisitor: '有客人在门口',
  eventAdventure: '远行归来，带回了东西',
  hintPool: {
    morning: ['雾还没散，它在石径边等光。', '晨光落在草地上，它沿围栏走。', '它在陶罐旁伸懒腰。'],
    day: ['它正在院子里做自己的事。', '它追着叶子跑到石径尽头。', '它趴在陶罐的阴影边。'],
    dusk: ['它望着院门口，等天暗下来。', '它靠着围栏坐下，尾巴慢晃。', '石径上的光退到墙根。'],
    night: ['它有点困了，还撑着不肯睡。', '它缩在陶罐边，耳朵还竖着。', '雾又起了，围栏只剩影子。'],
  },
};

export const DECOR = {
  title: '布置小院',
  entry: '布置',
  hint: '拖动家具到格子里，点选后可旋转',
  panel: '家具',
  noFurniture: '还没有家具，先去合成一件',
  undo: '撤销',
  rotate: '旋转',
  remove: '收起',
  undoEmpty: '还没有可以撤销的布置',
  selectFirst: '先点选一件家具',
  save: '保存',
  saved: '布置已保存',
  empty: '院子还是空的，从下面拖一件进来',
  craft: '手作台',
  craftEntry: '手作',
  craftClose: '收起',
  ownedTab: '已拥有',
  craftTab: '可手作',
  ownedEmpty: '还没有家具',
  ownedEmptyHint: '先做一件，再摆进院子',
  goCraft: '去手作',
  goPlace: '去摆放',
  craftDone: '做好了，去院子摆上',
  craftOwned: '这件已经在院子里了',
  craftMissing: '还差',
  craftAll: '能做的都做好了',
  craftStock: '材料',
  craftQuota: '今日材料配额',
  pickHint: '点一个格子放下',
  blockedOccupied: '这块地方已经放东西了',
  blockedBounds: '这里放不下，换个位置',
  blockedLimit: '小院最多放 36 件',
  selected: '已选中',
  tagsLabel: '小院气质',
  candidates: '可能来院',
  candidatesEmpty: '还没有合适的客人',
  tagLevels: { 0: '未亮', 1: '微亮', 2: '明亮' },
};

export const VISITOR = {
  nameplate: '客人',
  tip: '摸摸它',
  event: '在院子里坐着',
  eventGift: '门口有个包裹',
  thanks: '它朝你点了点头，往门口挪了挪。',
  bondLabel: '羁绊',
  giftClaimed: '包裹收进背包了',
  giftFrom: '留下的东西',
  gone: '客人往门口走去了',
  stayHint: '坐一会儿就走',
};

/** P-11 兽客：门口只给人客，兽客在院内固定位 */
export const BEAST = {
  nameplate: '兽客',
  tip: '点一下，打个招呼',
  event: '在院里歇脚',
  greeted: '它收下了你的问候，慢慢往院外走去。',
  gift: '它把带来的东西放在你脚边',
  repeat: '它又来看你了',
  cardLabel: '来院卡',
};

export const DAILY = {
  title: '日常',
  sub: '今天想和它做点什么',
  goal: '今日目标',
  goalReady: '挑选纪念',
  goalClaimed: '今日纪念已领取',
  goalHint: '累计 100 共鸣值，可从三件纪念里挑一件',
  goalReward: '纪念 3 选 1',
  goalAhead: '还差',
  goalAheadUnit: '共鸣',
  expCap: '今日共鸣',
  activities: '活动',
  feedLeft: '今日剩余',
  again: '再做一次',
  activityMeta: {
    study: '+20~45 共鸣 · 聪慧',
    play: '0 或 +15~40 共鸣 · 活力',
    feed: '+12 共鸣 · 饱食',
  },
  activityLeft: '今日剩余',
  activityTimes: '次',
  activityDone: '今天的次数用完了',
  activityAway: '它还在远行',
  activityOff: '现在做不了',
  statusExp: '今日共鸣',
  statusFood: '食物剩余',
  statusAway: '远行',
  statusFoodUnit: '份',
  foodEmpty: '今天的食物用完了，明天再来',
  capReached: '今天的共鸣满了，材料照常',
  travelIdle: '去远行',
};

/** W2-11 回访卡：三件新事 = 离线小事、今日可做、门口包裹；末尾给明日预告 */
export const RETURN = {
  title: '回访卡',
  sub: '你不在的时候',
  quiet: '院子很安静，它一直在门口等你。',
  goal: '今日目标',
  goalLeft: '还差',
  goalReady: '可以领取纪念了',
  chance: '今日来客',
  gift: '门口包裹',
  dryFood: '干粮',
  tomorrow: '明日预告',
  tomorrowLine: '明天它会带回什么？',
  hungry: '它有点饿，心情也低了些。',
  start: '开始今天',
};

/** W2-11 今日小结：共鸣／家具／访客／照片 4 个数字 + 明日预告 */
export const SUMMARY = {
  title: '今天到这里',
  sub: '这一天记在它的小本子上',
  exp: '共鸣',
  furniture: '家具',
  visitor: '访客',
  photo: '照片',
  tomorrow: '明天它会带回什么？',
  done: '知道了',
};

/** W4-03 周循环：周签与周报 */
export const WEEK = {
  title: '本周',
  guests: '本周客人',
  sign: '领周签',
  signed: '本周已领',
  journal: '手帐',
  coins: '绒币',
  signDone: '周签已收',
  signTaken: '本周已领过',
};

export const NEAT_LABEL = '整洁';

export const CODEX = {
  title: '图鉴',
  sub: '记录已经相遇的契兽、访客与日常',
  categories: {
    creatures: '契兽',
    visitors: '访客',
    recipes: '食谱',
    furniture: '家具',
    mementos: '纪念',
    achievements: '成就',
  },
  current: '当前契约',
  locked: '还没有遇见',
  lockedName: '？？？',
  lockedStage: '解锁后可查看这一阶段的记录。',
  unlock: '解锁方式',
  detailClose: '关闭',
  owned: '已收集',
  progress: '收集进度',
  totalPrefix: '已记录',
  openLater: '后续开放',
  available: '可获得',
  source: '来源',
  remaining: '还差',
  remainingUnit: '只',
  lockSource: {
    visitors: '把院子收拾好，它们会自己找来',
    mementos: '完成今天的约定就能记下一件',
    recipes: '把食材备齐就能开火',
    furniture: '做出来就会记下',
    achievements: '从日常的小事开始积累',
  },
  stampFirst: '初见',
  stampTogether: '同行',
  stampTaste: '知味',
  stampFrame: '同框',
  stampLater: '驻院切换版本开放',
  achievementDone: '已达成',
  achievementDoing: '进行中',
  achievementReward: '奖励',
  achievementRewardUnit: '绒币',
  achievementSealDone: '成',
  achievementSealTodo: '章',
  achievementCount: '已达成',
  detailLocked: '还没有遇见',
  detailMarkLater: '驻院切换版本开放',
  observation: '观察',
  observationHint: '等它来过院子，这里会记下它当时在做什么。',
  visits: '来院',
  visitsUnit: '次',
  albumEntry: '相册',
};

/** 相册：一次合影一条，最多 30 条，只存家具元数据 */
export const ALBUM = {
  title: '相册',
  sub: '院里有客人时合影一张，最多留 30 张',
  countPrefix: '已记',
  countUnit: '张',
  emptyTitle: '还没有合影',
  emptyHint: '院里有客人时，点一下合影就能留下一张。',
  photo: '合影',
  taken: '合影收进相册了',
  again: '这张已经收过了',
  noGuest: '院里现在没有客人',
  visitsPrefix: '来过',
  visitsUnit: '次',
  slotsPrefix: '当时院里',
  slotsUnit: '件家具',
  full: '相册满了，新的一张会换掉最早那张',
  lockedNote: '旧照片没有留下家具记录',
  exportPng: '导出',
};

export const DRESS = {
  title: '装扮',
  wardrobe: '衣柜',
  mall: '商城',
  slotsTitle: '部位槽位',
  emptyTitle: '还没有部位装扮',
  emptyHint: '解锁或购入的装扮会出现在这里，之后可以在这里给它换上新装扮。',
  emptySlot: '空',
  palette: '主色与辅色',
  primary: '主色',
  secondary: '辅色',
  locked: '未解锁',
  coins: '绒币',
  mallHint: '商城会摆上部位装扮与道具，用绒币兑换。',
  structureHint: '8 个槽位各自独立，可以混搭。',
  preview: '当前穿态',
  stages: ['幼体', '成长体', '成熟体'],
  stageAuto: '跟随等级',
  stageHint: '切阶段只改预览，不变形态。',
  pickerTitle: '选择装扮',
  patternTitle: '花纹',
  takeOff: '脱下',
  close: '收起',
  toShop: '去商城',
  wearHint: '点槽位换装，8 个槽位可自由混搭，脱下后回到本族默认件。',
  ownedCount: '已拥有',
  pieces: '件',
  presets: '搭配预设',
  presetNames: ['搭配一', '搭配二'],
  presetSave: '保存',
  presetApply: '穿上',
  presetClear: '清空',
  presetNeedSave: '先保存一套搭配，再穿上',
  presetSame: '这套已经穿在身上了',
  presetNoClear: '这个位置还没有搭配',
  presetInUse: '使用中',
  presetEmpty: '空位',
  presetHint: '保存当前 8 槽与配色，随时换回来。',
};

export const SHOP = {
  title: '商城',
  sub: '绒币兑换装扮、花纹与染色，买完就能直接用上。',
  section: '部位装扮',
  creatureSection: '契兽',
  owned: '已拥有',
  equipped: '已穿戴',
  buy: '购买',
  equip: '穿上',
  freeClaim: '免费领取',
  priceUnit: '绒币',
  empty: '暂无可兑换内容',
  coinsShort: '绒币不够',
  bought: '已入手',
  claimed: '条件达成，免费入手',
  equippedToast: '已换上新装扮',
  outfitCount: '已拥有',
  patternSection: '花纹',
  dyeSection: '染色',
  dyeSlot: '辅色',
  unlocked: '已解锁',
  useDye: '设为辅色',
  inUse: '使用中',
  conditionFree: '条件免费',
  all: '全部',
  needCoins: '绒币不够',
  tryOn: '试穿',
};

export const JOURNAL = {
  title: '手帐',
  sub: '把今天的小事留下来',
  today: '今天',
  emptyToday: '今天的手帐还没有写下',
  emptyHint: '完成一件日常后，它会替你记下一句话。',
  emptyAction: '去做一件小事',
  emptyList: '还没有过去的手帐',
  entryCount: '已记录',
  days: '天',
  entriesPrefix: '共',
  entriesUnit: '条',
  todayCount: '已记',
  todayUnit: '条',
  timeLabels: { morning: '清晨', day: '白天', dusk: '黄昏', night: '夜晚' },
  expand: '展开',
  collapse: '收起',
};

/** V3.3-A 食谱：6 道开放，选料 → 开火 → 收下，不产出绒币 */
export const RECIPE = {
  title: '食谱',
  hint: '食材每天补齐一次，选一道菜开火，出锅后它会尝一口。',
  ready: '可以开火',
  missing: '食材不够',
  done: '做过',
  cook: '开火',
  close: '关闭',
  take: '收下',
  result: '出锅了',
  mood: '心情',
  stock: '现有',
  need: '需要',
  empty: '今天先歇火，明天食材会补齐。',
  cooked: '出锅了，它凑过来闻了闻。',
};

/** V3.3-A 见闻：30 契兽 + 8 访客，共 38 条 */
export const TALE = {
  title: '见闻',
  sub: '院子里来过的人和兽，都会在这里留下一句。',
  count: '已记录',
  locked: '未记录',
  lockedHint: '见过一次，这里就会写下一句。',
  close: '收起',
  beast: '契兽',
  visitor: '访客',
  empty: '还没有见闻，先在院子里等一等。',
};

export const EMPTY = {
  journalTitle: '还没有写下什么',
  journalHint: '做完一件小事，这里就会多一行。',
  dressTitle: '衣柜还是空的',
  dressHint: '去商城挑一件，回来就能穿上。',
  shopTitle: '货架暂时空了',
  shopHint: '过一会儿再来看看。',
  visitorTitle: '还没有客人',
  visitorHint: '把院子收拾好，它们会自己找来。',
  achievementTitle: '还没有达成',
  achievementHint: '从日常的小事开始积累。',
  action: '去看看',
};

export const COVER = {
  text: '正在把院子铺开',
};

export const SAVE_STATE = {
  exportTitle: '导出存档',
  importTitle: '导入存档',
  exportDone: '存档文本已准备好',
  importDone: '导入成功，正在重新载入',
  importInvalid: '这段文本不是可用的存档',
  importNotWritten: '导入没有写入，原档保持不动',
  downloadName: 'qishou-save-v3.json',
  unavailable: '当前环境无法写入本地存储',
};

export const ERROR = {
  title: '出了点问题',
  generic: '页面遇到了一点意外，存档不会被自动覆盖。',
  saveBroken: '存档读不出来了，原档还在，你可以先导出留底。',
  dataBroken: '院子没搭好，游戏暂时开不起来。',
  exportRaw: '导出原档',
  exportBackup: '恢复最近备份',
  noBackup: '没有可用备份',
  restart: '重新开始',
  retry: '重试',
  restartWarn: '重新开始会清空当前存档。如果还想保留，请先导出原档。',
  restartConfirm: '已导出，重新开始',
  cancel: '先不重开',
  detail: '详情',
};
