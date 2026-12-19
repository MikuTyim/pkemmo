/**
 * V3 只保留交互事件 id，不接音频（H-01）。
 * 后续做埋点或音效时，订阅这里即可，不改业务调用点。
 */

export type GameEventId =
  | 'ui.tap'
  | 'ui.close'
  | 'ui.error'
  | 'nav.change'
  | 'create.enter'
  | 'create.confirm'
  | 'action.study.start'
  | 'action.play.start'
  | 'action.feed.start'
  | 'game.memory.flip'
  | 'game.memory.match'
  | 'game.memory.miss'
  | 'game.rhythm.hit'
  | 'result.show'
  | 'level.up'
  | 'goal.claim'
  | 'album.photo'
  | 'save.export'
  | 'save.import'
  | 'save.clear';

type EventListener = (id: GameEventId) => void;

const listeners = new Set<EventListener>();

export function onEvent(listener: EventListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emit(id: GameEventId): void {
  for (const listener of listeners) {
    try {
      listener(id);
    } catch {
      // 订阅方异常不影响游戏流程
    }
  }
}
