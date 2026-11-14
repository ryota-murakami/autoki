# ブログの追加手順

記事は `content/blog` の Markdown です。ファイルを足して `main` に push すると、次のデプロイで公開されます。CMS も再ビルド用の別コマンドもありません。

## ファイル

| 言語 | 置き場所 | URL |
| --- | --- | --- |
| 日本語 | `content/blog/ja/YYYY-MM-DD-slug.md` | `/blog/YYYY-MM-DD-slug` |
| 英語 | `content/blog/en/YYYY-MM-DD-slug.md` | `/en/blog/YYYY-MM-DD-slug` |

`.mdx` も同じ場所に置けます。中身は Markdown として読みます。JSX はコンポーネントになりません。テキストのまま出ます。

日英で同じファイル名にすると、hreflang で対になります。片方だけだと、ある言語の URL だけが sitemap と hreflang に載ります。

ファイル名の日付と frontmatter の `date` は同じにしてください。`lang` はフォルダと合わせて `ja` か `en` です。

```md
---
title: 記事のタイトル
date: 2026-10-22
description: 一覧と OGP に出る要約。1行。
tags:
  - 運営
lang: ja
---

本文。段落のあいだは空行。

## 小見出し
```

`title` がページの h1 です。本文に同じ `#` 見出しは書かないでください（書いた場合は h2 になります）。

使える記法: 段落、`##` `###` `####`、`-` リスト、`1.` リスト、`> ` 引用、`**太字**`、`*斜体*`、`` `code` ``、`[文言](https://...)`、フェンスしたコード、`---`、`![代替テキスト](https://...)` またはサイト内の `/path`。

署名と末尾の「あうときで日程調整を作る」（`utm_source=blog`）はページが付けます。本文に書かないでください。

一覧は新しい日付が上です。RSS は `/blog/feed.xml` と `/en/blog/feed.xml` です。

## IndexNow

`main` へ push したあと、本番デプロイが終わり、記事の URL が `https://autoki.app` で開けるようになってから IndexNow に送ります。Vercel のビルドやプレビューからは送らないでください。

```bash
npm run indexnow -- https://autoki.app/blog/YYYY-MM-DD-slug https://autoki.app/en/blog/YYYY-MM-DD-slug
```

片方の言語だけ公開したときは、その URL だけを渡します。`200` か `202` なら受理です。サイトマップ全体は引数なしの `npm run indexnow` です。

## English

Add `content/blog/ja/YYYY-MM-DD-slug.md` and the same filename under `content/blog/en/`. Push to `main`. Frontmatter: `title`, `date`, `description`, `tags`, `lang`. The filename date and `date` must match. `lang` must match the folder. The page adds the signature and the create-form link. Do not paste those into the body.

After the production deploy is live, submit the new URLs. Do not run this from the Vercel build or a preview:

```bash
npm run indexnow -- https://autoki.app/blog/YYYY-MM-DD-slug https://autoki.app/en/blog/YYYY-MM-DD-slug
```
