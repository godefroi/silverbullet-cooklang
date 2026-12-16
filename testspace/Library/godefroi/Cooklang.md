---
name: Library/godefroi/Cooklang
tags: meta/library
description: View, edit and query Cooklang (.cook) recipe files.
files:
- cooklang.plug.js
---
Views and edits [Cooklang](https://cooklang.org/) (`.cook`) recipe files.

Open any `.cook` file to see it as a rendered recipe. Press **Edit** (or Ctrl+E) for a split view with the source on the left and a live preview on the right; changes save automatically.

## Querying recipes

Every `.cook` file is indexed as a `recipe` object (its frontmatter, `title`, `page` and a list of `ingredients`) plus one `ingredient` object per ingredient (`name`, `quantity`, `note`, `recipe`, `page`). Query them like any other object:

    ${query[[from index.tag "recipe" where _.category == "Breads" order by _.title]]}
    ${query[[from index.tag "ingredient" where string.find(string.lower(_.name), "buttermilk") select {recipe=_.recipe, quantity=_.quantity}]]}

If recipes that were in your space before you installed this library don't show up in queries, run `Space: Reindex` once.

Source, issues and license (MIT): https://github.com/godefroi/silverbullet-cooklang
