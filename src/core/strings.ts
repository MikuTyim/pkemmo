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
  dailyCap: '今天的共鸣值已满，明天继续',
  clockLocked: '设备时间异常，请校准系统时间',
  rewardClaimed: '纪念已收入收藏',
  saved: '已保存',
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
  exportHint: '复制或下载这段文本，换机与测试时使用。',
  importHint: '粘贴导出的存档文本，校验通过后才会写入。',
  importPlaceholder: '在这里粘贴存档 JSON',
  importOk: '存档已导入',
  importFail: '导入失败：',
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
  journal: '手帐',
};

export const TOPBAR = {
  coins: '绒币',
  settings: '设置',
  back: '返回',
};

export const YARD = {
  levelLabel: 'Lv',
  idleHint: '它正在院子里做自己的事',
  tapHint: '轻触契兽查看状态',
  goalBubble: '今日目标可以领取了',
};

export const DAILY = {
  title: '日常',
  sub: '今天想和它做点什么',
  goal: '今日目标',
  goalReady: '挑选纪念',
  goalClaimed: '今日纪念已领取',
  goalHint: '累计 100 共鸣值，可从三件纪念里挑一件',
  expCap: '今日共鸣',
  activities: '活动',
  feedLeft: '今日剩余',
  again: '再做一次',
  activityMeta: {
    study: '记忆配对 · 聪慧',
    play: '节奏接取 · 活力',
    feed: '挑一份食物 · 饱食',
  },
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
  },
  current: '当前契约',
  locked: '尚未相遇',
  owned: '已收集',
  progress: '收集进度',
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
};

export const JOURNAL = {
  title: '手帐',
  sub: '把今天的小事留下来',
  today: '今天',
  emptyToday: '今天的手帐还没有写下',
  emptyHint: '完成一件日常后，它会替你记下一句话。',
  emptyList: '还没有过去的手帐',
  entryCount: '已记录',
  days: '天',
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
  dataBroken: '内容数据表没有通过校验，游戏暂时无法启动。',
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
