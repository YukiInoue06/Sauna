# サウナ記録帳

行ったサウナの料金、混み具合、感想を記録し、行きたい日に営業しているかを確認できるWebアプリです。サーバーは不要で、静的ファイルを配信するだけで動きます。

- 記録は、使っている端末のブラウザの中（IndexedDB）だけに保存します（共有の記録帳を使うときを除く）。「設定」からファイルに書き出し、読み込みができます。
- 「設定」でClaudeのAPIキーを登録すると、Web検索による自動入力と営業確認が使えます（任意、利用料はキーの持ち主の負担）。キーは端末のlocalStorageに保存し、バックアップには含めません。同じドメインにある別のページからも読めるため、公開先のドメインには信頼できるページだけを置いてください。

- 施設ごとに写真を付けられます。長辺1280pxまでのJPEGに変換し、端末内では記録とは別のIndexedDBに、共有中はFirestoreに保存します。
- 「設定」の「みんなで使う」で、招待リンクを知っている人どうしで1つの記録帳を同期できます。Firebaseの設定が必要です（下記）。

## 共有機能の設定（Firebase）

1. [Firebaseコンソール](https://console.firebase.google.com/)でプロジェクトを作る（無料のSparkプラン）。
2. Authentication の「ログイン方法」で「匿名」を有効にする。
3. Firestore Database を本番環境モードで作り、「ルール」に `firestore.rules` の中身を貼り付けて公開する。
4. ウェブアプリを登録し、表示された設定値を `firebase-config.js` に書く。この値は公開してよい宛先情報で、データは `firestore.rules` で守る。

`firebaseConfig` が `null` のあいだ、共有機能は画面に出ません。全員が抜けた記録帳のデータは自動では消えないため、不要ならコンソールの `books` から削除してください。

## 手元で動かす

```bash
python3 -m http.server 8000
```

http://localhost:8000 を開きます（`index.html` を直接開いても動きません）。

## ファイル

| ファイル | 役割 |
|---|---|
| `index.html` / `style.css` / `app.js` | 画面と操作 |
| `db.js` | 記録の保存 |
| `ai.js` | ClaudeのWeb検索 |
| `share.js` / `firebase-config.js` / `firestore.rules` | 共有の記録帳、その宛先、アクセス制限 |
| `photos.js` | 写真の変換と端末内の保存 |
| `version.js` | アプリの版。公開のたびに書き換えると、開いている端末が自動で更新される |
| `backup.js` | 書き出しと読み込み |
| `sw.js` / `manifest.webmanifest` | オフライン対応、ホーム画面への追加 |
| `vendor/anthropic.js` | `@anthropic-ai/sdk` 1.25.0 をesbuildで1ファイルにまとめたもの |
| `vendor/firebase.js` | `firebase` 13.5.1 のうち、`share.js` が使う関数だけをまとめたもの |

## SDKの更新

```bash
npm install --no-save @anthropic-ai/sdk esbuild && echo "export {default} from '@anthropic-ai/sdk'" | npx esbuild --bundle --minify --format=esm --platform=browser --target=es2022 --outfile=vendor/anthropic.js
```
