# サウナ記録帳

行ったサウナの温度、料金、混み具合、感想を記録し、行きたい日に営業しているかを確認できるWebアプリです。サーバーは不要で、静的ファイルを配信するだけで動きます。

- 記録は、使っている端末のブラウザの中（IndexedDB）だけに保存します。「設定」からファイルに書き出し、読み込みができます。
- 「設定」でClaudeのAPIキーを登録すると、Web検索による自動入力と営業確認が使えます（任意、利用料はキーの持ち主の負担）。キーは端末のlocalStorageに保存し、バックアップには含めません。同じドメインにある別のページからも読めるため、公開先のドメインには信頼できるページだけを置いてください。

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
| `backup.js` | 書き出しと読み込み |
| `sw.js` / `manifest.webmanifest` | オフライン対応、ホーム画面への追加 |
| `vendor/anthropic.js` | `@anthropic-ai/sdk` 1.25.0 をesbuildで1ファイルにまとめたもの |

## SDKの更新

```bash
npm install --no-save @anthropic-ai/sdk esbuild && echo "export {default} from '@anthropic-ai/sdk'" | npx esbuild --bundle --minify --format=esm --platform=browser --target=es2022 --outfile=vendor/anthropic.js
```
