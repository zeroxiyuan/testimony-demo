/**
 * Shared Playwright helpers for the post-bugfix flow:
 *  - evidence is only obtained by looking around / successful trace / asking;
 *  - special + timeline + culprit hints only unlock after real investigation;
 *  - deduction is one-shot, so tests read the answer key from ?test=1 instead of brute force.
 */
export const wait = (page, ms = 80) => page.waitForTimeout(ms);

export async function closeModal(page) {
  const x = page.locator('.modal-x:visible').last();
  if (await x.count()) {
    await x.click({ force: true });
    await wait(page, 130);
  }
}

export async function handleEvent(page) {
  for (let i = 0; i < 5; i++) {
    if (!(await page.locator('.event-modal').count())) return;
    await page.locator('.event-modal .choice').first().click();
    await wait(page, 250);
    await closeModal(page);
  }
}

export async function drawerOpen(page) {
  return (await page.locator('.action-drawer.open').count()) > 0;
}

export async function ensureDrawer(page, open) {
  if ((await drawerOpen(page)) === open) {
    // 已关上的抽屉可能还在 950ms 的 closing 动画里；等它彻底下来再操作主页面。
    if (!open) await wait(page, 1080);
    return;
  }
  if (open) {
    const toggle = page.locator('[data-act="drawer-toggle"]:visible').first();
    await toggle.click();
  } else {
    const closeBtn = page.locator('.action-drawer [data-act="drawer-close"]:visible').last();
    if (await closeBtn.count()) await closeBtn.click();
    else await page.locator('[data-act="drawer-toggle"]:visible').first().click();
  }
  // Closing has a 0.9s slide-out plus a 950ms `closing` cleanup timer; wait it fully out.
  await wait(page, open ? 900 : 1080);
  if (!open && (await page.locator('.mobile-dock').count())) {
    await page.locator('.mobile-dock').waitFor({ state: 'visible', timeout: 4000 }).catch(() => {});
  }
}

/** Click the visible “写判决书” (mobile dock or desktop header), never the hidden drawer footer. */
export async function openDeduction(page) {
  const dock = page.locator('.mobile-dock [data-act="verdict"]:visible');
  if (await dock.count()) { await dock.first().click(); await wait(page, 220); return; }
  const top = page.locator('.case-top-right [data-act="verdict"]:visible');
  if (await top.count()) { await top.first().click(); await wait(page, 220); return; }
  await page.locator('[data-act="verdict"]:visible').last().click(); await wait(page, 220);
}

export async function lookAtAllPlaces(page) {
  for (let L = 0; L < 5; L++) {
    const card = page.locator(`.place-card[data-l="${L}"]`);
    if (!(await card.count())) continue;
    await card.click();
    await wait(page, 100);
    const look = page.locator('.place-modal [data-act="place-flavor"]:visible');
    if (await look.count()) {
      await look.first().click();
      await wait(page, 230);
    }
    await closeModal(page);
    if (!(await drawerOpen(page))) await ensureDrawer(page, true);
    await handleEvent(page);
  }
}

/** Survey all five places once (5h); each survey may also yield randomly placed evidence. */
export async function surveyAllPlaces(page) {
  for (let L = 0; L < 5; L++) {
    const card = page.locator(`.place-card[data-l="${L}"]`);
    if (!(await card.count())) continue;
    await card.click();
    await wait(page, 120);
    const go = page.locator(`[data-act="survey-go"][data-l="${L}"]:visible`);
    if (await go.count()) {
      await go.first().click();
      await wait(page, 300);
    }
    await closeModal(page);
    if (!(await drawerOpen(page))) await ensureDrawer(page, true);
    await handleEvent(page);
  }
}

export async function askPeople(page, count = 3, start = 0) {
  for (let p = start; p < start + count; p++) {
    const card = page.locator(`.action-drawer .person-card[data-p="${p}"]`);
    if (!(await card.count())) continue;
    await card.first().click();
    await wait(page, 130);
    await handleEvent(page);
    const ask = page.locator('[data-act="ask"]:visible');
    if (await ask.count()) {
      await ask.first().click();
      await wait(page, 270);
    }
    await closeModal(page);
    await handleEvent(page);
    if (!(await drawerOpen(page))) await ensureDrawer(page, true);
  }
}

/** Look + survey all five places and ask three people: free look + 5h survey + 3h asking = 8h. */
export async function investigate(page, { ask = 3 } = {}) {
  await ensureDrawer(page, true);
  await lookAtAllPlaces(page);
  await surveyAllPlaces(page);
  await askPeople(page, ask);
  await ensureDrawer(page, false);
  await wait(page, 180);
}

export async function testAnswers(page) {
  const ans = await page.evaluate(() => window.__v2test?.answers?.() ?? null);
  if (!ans) throw new Error('test answers hook unavailable (?test=1 missing)');
  return ans;
}

/** Fill every deduction field with the correct answer from the test hook. */
export async function fillCorrectDeduction(page) {
  const ans = await testAnswers(page);
  for (const [act, key] of [['deduct-time', 'time'], ['deduct-scene', 'scene'], ['deduct-method', 'method'], ['deduct-culprit', 'culprit'], ['deduct-special', 'special']]) {
    if (ans[key] === null || ans[key] === undefined) continue;
    const loc = page.locator(`[data-act="${act}"][data-v="${ans[key]}"]`);
    if (!(await loc.count())) throw new Error(`deduction option missing: ${act}=${ans[key]} (specialReady=${ans.specialReady}, asked=${ans.asked}, ev=${ans.evidenceCount})`);
    await loc.first().click();
    await wait(page, 80);
  }
  if (!(await page.locator(`[data-act="deduct-evidence"][data-id="${ans.evidence}"]`).count())) {
    throw new Error(`key evidence option missing: ${ans.evidence} (ev=${ans.evidenceCount})`);
  }
  await page.locator(`[data-act="deduct-evidence"][data-id="${ans.evidence}"]`).click();
  await wait(page, 90);
  for (const i of ans.timeline) {
    const loc = page.locator(`[data-act="deduct-timeline"][data-v="${i}"]`);
    if (!(await loc.count())) throw new Error(`timeline option missing; timelineReady? ev=${ans.evidenceCount}`);
    await loc.first().click();
    await wait(page, 100);
  }
  return ans;
}

/**
 * Investigate, solve with the correct answers, confirm accusation, land on archive.
 * Returns the evidence count + answers.
 */
export async function solveCase(page, { ask = 3, screenshot } = {}) {
  await investigate(page, { ask });
  const evidenceCount = await page.locator('.evidence-card').count();
  await openDeduction(page);
  const ans = await fillCorrectDeduction(page);
  if (screenshot) await screenshot('deduction-filled');
  await page.locator('[data-act="deduct-go"]').click();
  await wait(page, 230);
  const err = await page.locator('.deduct-error').innerText().catch(() => '');
  if (err) throw new Error('deduction error: ' + err);
  if (!(await page.locator('.verdict-modal').count())) throw new Error('verdict modal missing after deduct-go');
  const verdictKind = ans.correctVerdict === 'suspend' ? 'suspend' : 'accuse';
  await page.locator(`[data-act="verdict-kind"][data-kind="${verdictKind}"]`).click();
  await wait(page, 90);
  if (verdictKind === 'accuse' && !(await page.locator('.verdict-choice.selected').count())) throw new Error('culprit was not preselected');
  await page.locator('[data-act="verdict-confirm"]').click();
  await wait(page, 500);
  if (!(await page.locator('.archive-page').count())) throw new Error('archive page missing');
  return { ans, evidenceCount };
}

export async function advanceToNextCase(page) {
  await page.locator('[data-act="archive-wait"]').click();
  await wait(page, 450);
  await handleEvent(page);
  if (!(await page.locator('.intro-modal').count())) throw new Error('next case intro missing');
  await page.locator('[data-act="intro-close"]').click();
  await wait(page, 800);
}

export async function submitFromArchive(page) {
  await page.locator('[data-act="archive-submit"]').click();
  await wait(page, 250);
  if (!(await page.locator('.confirm-modal').count())) throw new Error('submit confirmation missing');
  await page.locator('.confirm-modal [data-act="confirm-yes"]').click();
  await wait(page, 650);
  if (!(await page.locator('.ending-page').count())) throw new Error('ending page missing');
}
