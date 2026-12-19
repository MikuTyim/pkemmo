export async function createProfile(page, name = '团子') {
  await page.goto('http://127.0.0.1:5199/');
  await page.waitForTimeout(700);
  // 1 选族
  await page.locator('.species-card').first().click();
  await page.waitForTimeout(200);
  await clickVisible(page, '下一步');
  // 2 取名
  await page.waitForTimeout(300);
  const input = page.locator('input[type="text"], input:not([type])').first();
  if (await input.count()) {
    await input.fill(name);
    await page.waitForTimeout(120);
  }
  await clickVisible(page, '下一步');
  // 3 主色 / 4 外观 / 5 确认
  for (let i = 0; i < 6; i += 1) {
    const next = page.locator('button', { hasText: /下一步|完成|开始|确认|契约/ });
    const visible = await visibleButtons(page);
    const target = visible.find((b) => /下一步|完成|开始|确认|契约/.test(b.text) && !b.disabled);
    if (!target) break;
    // 主色步先选第一个色块
    const swatch = page.locator('.color-swatch, .swatch, [data-color]').first();
    if (await swatch.count() && await swatch.isVisible().catch(() => false)) {
      await swatch.click().catch(() => {});
      await page.waitForTimeout(120);
    }
    await page.evaluate((text) => {
      const btn = [...document.querySelectorAll('button')].find(
        (b) => b.offsetParent !== null && new RegExp(text).test(b.textContent) && !b.disabled
      );
      btn?.click();
    }, /下一步|完成|开始|确认|契约/.source);
    await page.waitForTimeout(500);
    const done = await page.evaluate(() => !!localStorage.getItem('qishou.save.v3'));
    if (done) break;
  }
  await page.waitForTimeout(900);
  return page.evaluate(() => !!localStorage.getItem('qishou.save.v3'));
}

export async function visibleButtons(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => b.offsetParent !== null)
      .map((b) => ({ text: b.textContent.trim().slice(0, 20), cls: b.className, disabled: b.disabled }))
  );
}

export async function clickVisible(page, text) {
  const ok = await page.evaluate((t) => {
    const btn = [...document.querySelectorAll('button')].find(
      (b) => b.offsetParent !== null && b.textContent.includes(t) && !b.disabled
    );
    if (!btn) return false;
    btn.click();
    return true;
  }, text);
  await page.waitForTimeout(350);
  return ok;
}

export async function readSave(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('qishou.save.v3');
    return raw ? JSON.parse(raw) : null;
  });
}

export async function keys(page) {
  return page.evaluate(() => Object.keys(localStorage).sort());
}
