# specimen-scientific-name-parser

[English](README.md)

ラベルの学名候補と命名者を抽出します。

## 導入と使用例

```sh
npm install https://github.com/mush-dot-com/specimen-scientific-name-parser/archive/refs/tags/v0.1.0.tar.gz
```

```js
import { parseScientificNames } from 'specimen-scientific-name-parser';
console.log(parseScientificNames('Carabus cf. auratus (Example, 1901)'));
```

一般英文も一致し得ます。省略属や交雑式は要確認です。分類辞書との照合は行いません。

[TypeScript](index.d.ts) · [ESM](examples/basic.mjs)

## 開発

Node.jsでリポジトリのルートから実行できます。外部依存やビルドは不要です。

```sh
npm test
node examples/basic.mjs
```

[MIT](LICENSE)
