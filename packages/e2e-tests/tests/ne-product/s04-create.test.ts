/**
 * S-04 商品 新規登録：フォーム入力 → 下書き保存
 *
 * - 保存はデータベースの Product に 1 行足す（品番はアプリが TMP-nnnnnn で採番する）
 * - テストで作った行は商品名（英）の頭 PWTEST で見分ける
 *
 * @requires npm run auth:headful（サインイン状態の保存）
 * @requires .env の CANVAS_APP_ID・CANVAS_APP_TENANT_ID（NeDemo）
 */

import { test, expect } from '@playwright/test';
import { NeDemoApp, ProductDetailScreen } from '../../pages/ne-product/NeDemoApp.page';

test.describe('S-04 商品 新規登録', () => {
  test('商品名を入れて下書き保存すると、TMP 品番で商品詳細に移る', async ({ page, context }) => {
    const app = new NeDemoApp(page, context);
    await app.open();

    const form = app.productNew;
    await form.open();

    // 必須の項目（プロセス・シーズン・カテゴリ1・担当 SA）は既定値が入っている
    const name = `PWTEST ${Date.now()}`;
    await form.fillProductName(name);
    await expect(form.saveButton.locator('button')).toBeEnabled();
    await form.save();

    // 成功かエラーのどちらかの通知が出るまで待ち、エラーが無いことを確かめる
    // （2026-12-15：保存がデータベースに届かずエラーの帯が出ても、商品詳細には移っていた）
    const success = app.notification(/下書きを保存した：TMP-\d{6}/);
    // 失敗の通知（例：品番の重複）は 30 秒を超えて出ることがある（2026-12-15）
    await expect(success.or(app.errorNotification).first()).toBeVisible({ timeout: 90000 });
    await expect(app.errorNotification).toHaveCount(0);
    await expect(success).toBeVisible();

    const detail = new ProductDetailScreen(app);
    await expect(detail.container).toBeVisible({ timeout: 30000 });
    await expect(detail.productCode).toHaveText(/／ TMP-\d{6}/);
    console.log(
      `保存した品番：${(await detail.productCode.textContent())?.trim().replace('／ ', '')}（商品名 ${name}）`
    );
  });

  test('商品名に全角が入ると、下書き保存は押せない', async ({ page, context }) => {
    const app = new NeDemoApp(page, context);
    await app.open();

    const form = app.productNew;
    await form.open();
    await form.fillProductName('全角の商品名');

    await expect(form.saveButton.locator('button')).toBeDisabled();
  });
});
