/**
 * 契兽渲染入口。
 * V1.1 起角色改为 3 头身 chibi 骨架，具体实现在 chibi.ts；
 * 这里保留原入口名称，避免场景与旧 UI 的引用散落。
 */
export {
  drawCreature,
  drawSilhouette,
  drawShadow,
  resolveExpression,
  type CreatureLook,
  type CreaturePose,
  type ExpressionId,
  type ActionId,
} from './chibi';
