# SilverBullet Cooklang plug (proof of concept)

Opens `.cook` files in SilverBullet as a rendered recipe, with an Edit toggle (Ctrl+E) for a split source/preview view that autosaves. Parsing uses the official cooklang-rs parser (`@cooklang/cooklang`, WASM), embedded in the plug as base64.

## Install

In SilverBullet, run `Library: Install` and enter:

```
ghr:godefroi/silverbullet-cooklang/Cooklang.md
```

That installs from the latest GitHub release. To pin a version, use `ghr:godefroi/silverbullet-cooklang@v0.1.0/Cooklang.md`.

## Querying

Each `.cook` file is indexed (on the `document:index` event) as a `recipe` object and one `ingredient` object per ingredient; the library page shows example queries. A recipe's `requires` list has the canonical names of its non-optional ingredients: `@white rum|rum{}` is listed as `white rum`, and `@?orange peel{}` is left out. The objects come from `recipeObjects()` in `render.ts`.

## Build and check

```sh
npm install
npm run build                  # writes testspace/Library/godefroi/cooklang.plug.js
node check.ts [folder]         # renders a fixed sample, plus every .cook file under folder
```

## Release

Push a `v*` tag. The workflow in `.github/workflows/release.yml` builds the plug and creates a release with `Cooklang.md`, `cooklang.plug.js` and `THIRD_PARTY_NOTICES.md` as assets. SilverBullet fetches the library page and the files it lists from the same release, so the build output never goes in git.

## Run a test space (Podman)

`testdata/` holds the server config: `users.json` is `{}`, which means no accounts. `spaces.json` points one space at `/space`. Bind to localhost only. Put some `.cook` files anywhere under `testspace/` (it's gitignored apart from the library page).

```sh
podman run -d --name sb-cooklang -p 127.0.0.1:3000:3000 \
  -v ./testdata:/data -v ./testspace:/space ghcr.io/silverbulletmd/silverbullet:latest
```

Open http://localhost:3000/ and navigate to any `.cook` file. After a rebuild, reload the page or run `Plugs: Reload`.

## Known gaps

- Full-text search (Ctrl+Shift+F) doesn't find `.cook` files: SilverBullet's server-side index reads only `.md` files, and plugs can't add to it. Recipes are queryable as objects instead (see Querying).
- Repeated `@ingredient` mentions show up as separate entries in the ingredient list and as separate `ingredient` objects; the `recipe` object's `ingredients` list is deduplicated.
- The ingredient list sums repeated ingredients and may convert units: `1/4%cup` is listed as "4 tbsp". The inline step text keeps the original.
- No servings scaling, no ```` ```cook ```` code widget for markdown pages, and no dark-theme check.

## License

MIT, see `LICENSE`. Bundled third-party code is listed in `THIRD_PARTY_NOTICES.md`.
