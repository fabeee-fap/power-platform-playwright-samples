/**
 * 商品マスタのデモアプリ（NeDemo）のページオブジェクト
 *
 * - 画面の部品は data-control-name（Power Apps Studio で付けた部品の名前）で指す
 * - 画面の番号（S-02 など）は ne-product-master の docs/商品マスタ設計/画面設計書.md に合わせる
 * - アプリの URL は .env の CANVAS_APP_ID・CANVAS_APP_TENANT_ID（または CANVAS_APP_URL）から組み立てる
 */

import { BrowserContext, FrameLocator, Locator, Page } from '@playwright/test';
import {
  AppLaunchMode,
  AppProvider,
  AppType,
  buildCanvasAppUrlFromEnv,
  fillCanvasInput,
} from 'power-platform-playwright-toolkit';

/** キャンバスアプリの再生画面の iframe */
const CANVAS_FRAME = 'iframe[name="fullscreen-app-host"]';

/** data-control-name で部品を指すセレクタ */
const byName = (name: string): string => `[data-control-name="${name}"]`;

/** 左のメニュー（画面の番号 → 部品の名前） */
const MENU = {
  'S-01': 'メニュー_S01',
  'S-02': 'メニュー_S02',
  'S-04': 'メニュー_S04',
} as const;

export class NeDemoApp {
  readonly frame: FrameLocator;

  constructor(
    readonly page: Page,
    private readonly context: BrowserContext
  ) {
    this.frame = page.frameLocator(CANVAS_FRAME);
  }

  /** 部品を名前で取る */
  control(name: string): Locator {
    return this.frame.locator(byName(name));
  }

  /** アプリを開き、左のメニューが出るまで待つ */
  async open(): Promise<void> {
    await new AppProvider(this.page, this.context).launch({
      app: 'NeDemo',
      type: AppType.Canvas,
      mode: AppLaunchMode.Play,
      skipMakerPortal: true,
      directUrl: buildCanvasAppUrlFromEnv(),
    });
    await this.acceptConsentIfShown();
    await this.control(MENU['S-01']).waitFor({ state: 'visible', timeout: 90000 });
  }

  /**
   * 新しい版を公開した後は、接続の許可の確認（Allow NeDemo to access your data?）が出ることがある
   * 確認はページの上か、どれかの iframe の中に出るので、すべての frame を探す（2026-12-15 に NeDemo で確かめた）
   * 確認が出るか、データの読み込み（ホームの「最近開いた商品」のカード）が終わるまで、最大 60 秒待つ
   */
  private async acceptConsentIfShown(): Promise<void> {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      if (await this.clickAllowIfVisible()) return;
      if (await this.control('最近カード').first().isVisible()) return;
      await this.page.waitForTimeout(1000);
    }
  }

  /** どれかの frame に許可の確認の Allow が出ていれば押す。押したら true */
  private async clickAllowIfVisible(): Promise<boolean> {
    for (const frame of this.page.frames()) {
      const allow = frame.getByRole('button', { name: /^(Allow|許可)$/ });
      if (await allow.isVisible().catch(() => false)) {
        await allow.click();
        return true;
      }
    }
    return false;
  }

  /** 左のメニューから画面を開く */
  async goTo(screen: keyof typeof MENU): Promise<void> {
    await this.clickAllowIfVisible();
    await this.control(MENU[screen]).click();
  }

  /**
   * キャンバスのプルダウンで値を選ぶ
   * 開くと選択肢が role="option" で出る（2026-12-15 に NeDemo で確かめた）
   */
  async selectDropdown(name: string, value: string): Promise<void> {
    await this.control(name).click();
    await this.frame.getByRole('option', { name: value, exact: true }).click();
  }

  /** キャンバスの入力欄に打ち込む（OnChange を動かすためキーボード入力で入れる） */
  async fillInput(name: string, value: string): Promise<void> {
    const input = this.control(name).locator('input, textarea').first();
    await fillCanvasInput(this.page, input, value);
  }

  /**
   * 画面の上に出る通知（Notify と、Power Apps 標準のエラーの帯）
   * 通知は再生画面の iframe の外（page 側）に出る（2026-12-15 に NeDemo で確かめた）
   */
  notification(text: RegExp): Locator {
    return this.page.getByText(text);
  }

  /** エラーの通知。式の Notify（保存できなかった）と標準のエラーの帯（日本語・英語）を拾う */
  get errorNotification(): Locator {
    return this.page.getByText(
      /保存できなかった|エラーが発生しました|は必須です|error occurred|is required/i
    );
  }

  get productList(): ProductListScreen {
    return new ProductListScreen(this);
  }

  get productNew(): ProductNewScreen {
    return new ProductNewScreen(this);
  }
}

/** S-02 商品一覧・検索 */
export class ProductListScreen {
  constructor(private readonly app: NeDemoApp) {}

  get container(): Locator {
    return this.app.control('ListContainer1');
  }

  /** 結果の件数（「500 件中 n 件」の n） */
  get resultCount(): Locator {
    return this.app.control('結果_件数');
  }

  /** 結果のギャラリーの行 */
  get resultItems(): Locator {
    return this.app.control('galProducts').locator('[data-control-part="gallery-item"]');
  }

  async open(): Promise<void> {
    await this.app.goTo('S-02');
    await this.container.waitFor({ state: 'visible' });
  }

  /** 担当（自分／全員）を選ぶ */
  async selectOwner(value: '自分' | '全員'): Promise<void> {
    await this.app.selectDropdown('ddOwner', value);
  }

  /** 品番／商品名（前方一致）を入れて検索を押す */
  async search(query: string): Promise<void> {
    await this.app.fillInput('txtQ', query);
    await this.app.control('ボタン_検索').click();
  }

  async getResultCount(): Promise<number> {
    const text = (await this.resultCount.textContent()) ?? '';
    return Number(text.replace(/[^0-9]/g, ''));
  }
}

/** S-04 商品 新規登録 */
export class ProductNewScreen {
  constructor(private readonly app: NeDemoApp) {}

  get container(): Locator {
    return this.app.control('NewContainer1');
  }

  get saveButton(): Locator {
    return this.app.control('ボタン_下書き保存');
  }

  async open(): Promise<void> {
    await this.app.goTo('S-04');
    await this.container.waitFor({ state: 'visible' });
  }

  /** 商品名（英）を入れる。35 字まで・半角英数字と記号だけ */
  async fillProductName(name: string): Promise<void> {
    await this.app.fillInput('txtNewName', name);
  }

  async save(): Promise<void> {
    await this.saveButton.click();
  }
}

/** S-03 商品詳細（保存のあとに移る先） */
export class ProductDetailScreen {
  constructor(private readonly app: NeDemoApp) {}

  get container(): Locator {
    return this.app.control('DetailContainer1');
  }

  /** 見出しの横の「／ 品番」 */
  get productCode(): Locator {
    return this.app.control('詳細_戻る_品番');
  }
}
