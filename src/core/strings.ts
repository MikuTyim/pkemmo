// 所有玩家可见文案集中在本文件，便于扫描与替换。
import { BRAND_NAME, type SpeciesId } from './constants';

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
  ap: '行动点',
  apUnit: 'AP',
  fullness: '饱食度',
  goal: '今日目标',
  goalUnit: '共鸣值',
  stats: {
    vigor: '活力',
    wit: '聪慧',
    bond: '亲和',
    mood: '心情',
    clean: '清洁',
  },
  actions: {
    study: { name: '学习', desc: '记忆配对' },
    play: { name: '玩闹', desc: '节奏接取' },
    feed: { name: '进食', desc: '挑选食物' },
  },
  feedLeft: '今日剩余',
  feedUnit: '次',
  cooldown: '冷却',
  costUnit: 'AP',
  settings: '设置',
  status: '状态',
  wardrobe: '衣柜',
  shop: '商城',
  soft: '星砂',
  premium: '星钻',
  tapHint: '拖拽擦洗 · 轻触互动',
  rewardHint: '达成后可挑选纪念',
  rewardDone: '今日纪念已领取',
  cleanDone: '擦洗干净了',
  streak: '连续签到',
  petHead: '它害羞地蹭了蹭你的手',
  petBody: '它被挠得一个激灵',
  petTail: '尾巴高兴地甩了起来',
};

export const TOAST = {
  noAp: '行动点不足，明天再来吧',
  cooldown: '这个动作还在冷却中',
  feedLimit: '今天的进食次数用完了',
  full: '吃不下了，等明天再喂吧',
  dailyCap: '今天的共鸣值已满，明天继续',
  clockLocked: '设备时间异常，请校准系统时间',
  rewardClaimed: '纪念已收入收藏',
  saved: '已保存',
  soft: '星砂不足',
  bought: '购买成功，已放入收藏',
  owned: '这件已经拥有了',
  limit: '今日限购已用完，04:00 后重置',
  outfitSaved: '换装已保存',
  outfitCancel: '已回到原来的搭配',
  presetMissing: '部分单品尚未拥有，已用现有单品搭配',
  presetDone: '搭配已套用',
  cleanDone: '擦洗干净了',
  soapUsed: '清洁皂用掉了一块',
  noSoap: '没有清洁皂了，去商城看看',
  noDye: '没有染色剂了，去商城看看',
  dyeDone: '染色完成',
  srDye: 'SR 服装不可染色',
  streak: '连续签到，星砂 +30',
  locked: '设备时间异常，暂时无法操作',
};

export const WARDROBE = {
  title: '衣柜',
  sub: '试穿不消耗星砂，确认后才会保存。',
  balance: '星砂',
  confirm: '确认换装',
  cancel: '取消',
  owned: '已拥有',
  unowned: '未拥有',
  price: '星砂',
  presets: '一键搭配',
  current: '当前搭配',
  tryOn: '试穿中',
  saved: '已保存',
  conflictHair: '长发会遮住头冠',
  conflictCape: '披风 / 大袖会遮住背饰',
  conflictCapeBlock: '披风 / 大袖与背饰互斥，请先在状态里收起背饰',
  conflictTag: '冲突',
  conflictGrayHint: '虚线框单品与当前外观冲突，置灰不可试穿',
  conflictTail: '裙装无开尾口，尾巴会探到前面',
  conflictPattern: '上装覆盖区的斑纹会自动隐藏',
  dye: '染色',
  dyeStock: '染色剂',
  srDyeBlocked: 'SR 不可染色',
  dyeNeed: '需要染色剂',
  emptySlot: '不佩戴',
  swayHint: '左右拖动可以转动身体',
  size: '件',
};

export const SHOP = {
  title: '商城',
  sub: '星砂可通过每日目标、学习、玩闹、升级与签到获得。',
  balance: '星砂',
  premium: '星钻',
  premiumHint: '暂不开放充值',
  limitReset: '每日 04:00 重置限购',
  buy: '购买',
  owned: '已拥有',
  limitLabel: '今日限购',
  left: '剩余',
  confirmTitle: '确认购买',
  confirmBuy: '确认',
  cancel: '取消',
  insufficient: '星砂不足',
  purchased: '购买成功',
  dailyLimit: '今日限购已满',
  clothingOwned: '已拥有该服装',
  price: '价格',
  stock: '库存',
  foodStock: '储备食物',
  soapStock: '清洁皂',
  toyStock: '玩具',
  decorStock: '背景装饰',
  dyeStock: '染色剂',
  durability: '耐久',
  categoryAll: '全部',
  total: '合计',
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
  d1: { name: '苔纹挂坠', kind: '装饰件' },
  d2: { name: '星屑贴纸', kind: '贴纸' },
  d3: { name: '潮声贝壳', kind: '装饰件' },
  d4: { name: '棱光碎晶', kind: '贴纸' },
  d5: { name: '绒羽绒球', kind: '装饰件' },
  d6: { name: '琥珀纽扣', kind: '贴纸' },
};

export const REWARD_ORDER = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'];

export const SETTINGS = {
  title: '设置',
  volume: '音量',
  save: '存档',
  saveHint: '单档位，自动保存',
  clear: '清空存档',
  clearWarn: '清空后等级、外观与收藏都会消失，且无法恢复。',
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
};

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
  codexLocked: '尚未相遇',
  formTitle: '形态',
  forms: ['幼体', '成长体', '成熟体'],
  backOptions: ['碎环饰', '扇叶饰', '无'],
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
