# specimen-scientific-name-parser

[日本語](README.ja.md)

Extract scientific name candidates and authorship from label text.

## Install and use

```sh
npm install https://github.com/mush-dot-com/specimen-scientific-name-parser/archive/refs/tags/v0.1.1.tar.gz
```

```js
import { parseScientificNames } from 'specimen-scientific-name-parser';
console.log(parseScientificNames('Carabus cf. auratus (Example, 1901)'));
```

Ordinary prose can match. Review abbreviated genera and hybrids. No taxonomy lookup.

[TypeScript](index.d.ts) · [ESM](examples/basic.mjs)

## Development

Run from the repository root with Node.js. No build or external dependencies required.

```sh
npm test
node examples/basic.mjs
```

[MIT](LICENSE)
