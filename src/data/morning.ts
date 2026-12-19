export { dayKey as morningDayKey } from '../core/time.ts';
export const RECENT_DAYS = 6;

export const MORNING_BODY = (
  '晨光挪到它脚边。|它蹲在门口听风。|露水洗亮了石阶。|它低头碰了碰草叶。|它已绕院子走一圈。|它坐在门槛边等暖意。|有只雀落在篱笆上。|雾没散，影子很软。|它打了个哈欠。|晨风翻过矮墙。|它把脸埋进前爪。|檐水滴在它鼻尖。|它沿墙根慢慢走。|它的耳朵先动了。|它闻了闻空气。|石阶上有一片阳光。|它回头望向院门。|清晨只剩草叶细响。'
).split('|').map((text, index) => ({ id: `M${index + 1}`, text }));

export const MORNING_ANCHORS = (
  'self||它听见脚步，抬起头。;FU-07|FU-07,FU-23|窗下小桌留着薄露。;FU-08|FU-08|灶上白气顺着晨光。;FU-17|FU-17|门口木匣压着一片叶子。;FU-23|FU-07,FU-23|窗边草束染甜了风。'
).split(';').map((row) => {
  const [id, needs, text] = row.split('|');
  return { id, needs: needs ? needs.split(',') : [], text };
});

export type MorningHistory = { used?: string[]; placed?: string[] };
export type MorningPick = { bodyId: string; anchorId: string; text: string };

const hash = (s: string) => {
  let value = 2166136261;
  for (let i = 0; i < s.length; i += 1) value = Math.imul(value ^ s.charCodeAt(i), 16777619);
  return value >>> 0;
};

export function pickMorning(dayKey: string, seed: number, history: MorningHistory = {}): MorningPick {
  const used = (history.used ?? []).slice(0, RECENT_DAYS);
  const pool = MORNING_BODY.filter((line) => !used.includes(line.id));
  const body = pool[hash(dayKey + seed) % pool.length];
  const placed = history.placed ?? [];
  const ready = MORNING_ANCHORS.filter((a) => a.needs.length && a.needs.every((id) => placed.includes(id)));
  const anchor = ready.length ? ready[hash(dayKey + seed + 'a') % ready.length] : MORNING_ANCHORS[0];
  return { bodyId: body.id, anchorId: anchor.id, text: body.text + anchor.text };
}
