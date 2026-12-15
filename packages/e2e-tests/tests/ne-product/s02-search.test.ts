/**
 * S-02 商品一覧・検索：検索 → 結果表示
 *
 * @requires npm run auth:headful（サインイン状態の保存）
 * @requires .env の CANVAS_APP_ID・CANVAS_APP_TENANT_ID（NeDemo）
 */

import { test, expect } from '@playwright/test';
import { NeDemoApp } from '../../pages/ne-product/NeDemoApp.page';

test.describe('S-02 商品一覧・検索', () => {
  test('品番／商品名の前方一致で検索すると、一致する商品が結果に出る', async ({
    page,
    context,
  }) => {
    const app = new NeDemoApp(page, context);
    await app.open();

    const list = app.productList;
    await list.open();

    // 担当の既定は「自分」。テストのアカウントが担当の商品は無いので「全員」にする
    await list.selectOwner('全員');
    await list.search('5950');

    await expect(list.resultItems.first()).toBeVisible({ timeout: 30000 });
    expect(await list.getResultCount()).toBeGreaterThan(0);
    await expect(list.resultItems.first()).toContainText('5950');
  });

  test('一致しない語で検索すると、結果は 0 件になる', async ({ page, context }) => {
    const app = new NeDemoApp(page, context);
    await app.open();

    const list = app.productList;
    await list.open();
    await list.selectOwner('全員');
    await list.search('ZZZ-NO-SUCH-PRODUCT');

    await expect(list.resultCount).toHaveText('0', { timeout: 30000 });
  });
});
