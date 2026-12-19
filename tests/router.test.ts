import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_IDS, Router } from '../src/ui/router.ts';

test('5 个页签都可到达，默认小院', () => {
  const router = new Router();
  assert.equal(router.currentPage, 'yard');
  for (const page of PAGE_IDS) {
    const changed = router.select(page);
    assert.equal(changed, page !== 'yard');
    assert.equal(router.currentPage, page);
  }
});

test('重复点击当前页签不触发切换', () => {
  const router = new Router();
  router.select('daily');
  assert.equal(router.select('daily'), false);
});

test('返回栈最多 2 层：页面 + 1 个详情', () => {
  const router = new Router();
  router.select('codex');
  assert.equal(router.openDetail('visitor-1'), true);
  assert.equal(router.openDetail('visitor-2'), false);
  assert.equal(router.currentDetail, 'visitor-1');
  assert.equal(router.back(), true);
  assert.equal(router.currentDetail, null);
  assert.equal(router.currentPage, 'codex');
  assert.equal(router.back(), true);
  assert.equal(router.currentPage, 'yard');
  assert.equal(router.back(), false);
});

test('切页签清掉详情，页面状态由常驻实例保存', () => {
  const router = new Router();
  router.select('journal');
  router.openDetail('entry-1');
  router.select('dress');
  assert.equal(router.currentDetail, null);
  assert.equal(router.currentPage, 'dress');
  assert.equal(router.canBack, true);
});

test('订阅者只收到一次状态', () => {
  const router = new Router();
  const seen: string[] = [];
  const off = router.subscribe((state) => seen.push(`${state.page}:${state.detail ?? ''}`));
  router.select('daily');
  router.openDetail('goal');
  router.back();
  off();
  router.select('yard');
  assert.deepEqual(seen, ['daily:', 'daily:goal', 'daily:']);
});
