# rc3s.github.io

Personal portfolio site of Richard Sidoli III. Live at https://rc3s.github.io/.

It is plain HTML, CSS and a little JavaScript, with Jekyll (GitHub Pages' built-in builder) used for the shared menu and the case-study pages. GitHub builds the site on every merge to `main`, usually within a minute or two; there is nothing to install. Files without a front-matter block (the two `---` lines at the top) are published exactly as they are. If a build fails, the live site stays on its last good version and the pull request shows a failed check.

## How changes get made

`main` is protected, so every change goes through a pull request:

1. Make the change on a new branch (GitHub's web editor offers this when you commit).
2. Open the pull request and read the **Files changed** tab.
3. Click **Merge**. The live site updates shortly after.

## Folders

| Folder | What lives there |
| --- | --- |
| `css/` | `tokens.css` (colors, type, spacing), `base.css` (page layout, header, footer, the "Under imagination" block), `home.css` (the homepage), `list.css` (shared by every list page), `case-study.css`, `work.css` (the Work index) and one stylesheet per list that needs its own layout, like `words.css` and `restaurants.css` |
| `js/` | `list.js` is the shared list engine; `lists/` holds one optional layout script per list, like `lists/words.js`; `vendor/` holds third-party code, unchanged (MapLibre, for the restaurants map) |
| `data/` | `lists.json` (the registry of lists) and the lists themselves: words and restaurants; the commonplace book later |
| `work/` | The Work index page |
| `fonts/` | The site's typefaces and their licenses |
| `_work/` | Case studies, one Markdown file each, published at `/work/<file name>/` |
| `_layouts/` | Shared page layouts: `default.html` (page frame and footer) and `case-study.html` |
| `_includes/` | Small reusable pieces: `header.html` (the site's one header and menu) and others like `figure.html` for an image or a placeholder slot |
| `personal/` | Personal pages and project write-ups |
| `img/` | Images (compress before adding); case-study images in `img/work/<study>/`; the drawings (tree, vine, cave edge, plant, brain in a hard hat) in `img/theme/` |
| `_tools/` | Code that makes site graphics, not published (Jekyll skips `_` folders); see `_tools/sciencenter-graphics/README.md` |

Links in the page text are relative. Links in the menu use `relative_url`, which follows the `baseurl` line in `_config.yml`. Both keep working if a custom domain is added.

## Changing the menu

The menu lives in one file, `_includes/header.html`. Change it there and every page picks it up. Each page needs two things to show it:

1. A front-matter block as the very first lines of the file. `nav` says which menu item to underline: `work`, `about` or `personal`. The homepage uses `home`, which has no menu item because the site name links there. Leave it out to underline none.

   ```
   ---
   nav: work
   ---
   ```

2. The line `{% include header.html %}` where the header goes.

Case studies get both automatically. Opening one of these files straight from a folder shows the include line instead of the menu, because the menu is added when the site is built. To see the finished page on your own computer, [run Jekyll locally](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/testing-your-github-pages-site-locally-with-jekyll).

## Editing a list

Lists are plain data files in `data/`, read by their page through the shared engine. The Words page reads `data/words.csv`, one word per row, with these columns:

| Column | What goes in it |
| --- | --- |
| `id` | `w-0001` and up. Unique, never reused. A new word gets the next number after the last one in the file |
| `word` | The word |
| `status` | `new` (still learning) or `kept` |
| `meaning` | Short meaning, one line (optional) |
| `long_meaning` | Longer meaning: part of speech, up to three senses, and word origin where known (optional) |
| `why` | One line on why it's on the list (optional) |
| `where_found` | Where you came across it (optional) |
| `date_added` | `YYYY-MM-DD`, or `legacy` for words from before dates were tracked |
| `date_kept` | `YYYY-MM-DD` when it moved to kept (optional) |
| `note` | Anything else (optional) |

To add a word, add one row at the bottom of the file. A word whose `status` is `new` shows in green with a leaf. The page deals the words out to pages by itself, so nothing else needs changing. Opening a word shows its short `meaning`, plus `why` and `where_found` when filled in; the other columns are kept in the file but not shown.

Rules for CSV rows, because one slip shifts every column after it:

- Always keep all 10 columns, even when some are empty: `w-0435,Quay,new,"A landing place by the water.",,,,2026-12-01,,`
- Wrap the **meaning**, **long_meaning**, **why**, **where_found** and **note** fields in double quotes, since they often contain commas.
- If a quoted field itself needs a double quote, write it twice: `"he said ""no"""`.
- Dates are `YYYY-MM-DD`. New words get the real date.
- Blank lines are ignored.

The page shows a message naming the line of any row it can't read (a repeated `id` counts), and still shows the rest of the list.

## The restaurants list

`data/restaurants.json` is a list of places. Each one has `id` (`r-0001`), `name`, `country`, `region` (state or province), `city`, `type` (optional), `score` (out of 10, or `""`), `star` (`true` or `false`), `visits`, `location` (`"latitude, longitude"`), `more_locations` (other branches, optional, separated by semicolons), `pin` (`exact`, or `city` for an approximate spot), `date_added`, `status`, `tags` and `note`. A visit is `{ "date": "", "score": "", "ordered_wrong": false, "dishes": [{ "name": "", "mark": "standout" }] }`, where the mark is `standout`, `solid`, `miss` or blank.

A country gets region headings once it has 10 or more cities and at least two regions with two or more cities. A region with one city there is a single row, like "Illinois: Chicago". Both cutoffs are at the top of the grouping code in `js/lists/restaurants.js`.

The Top dishes view lists every `standout`. A dish gets that mark when the data is prepared if it was marked standout, or had an original score of 9 or higher, or is the only dish listed at a place scored 9 or higher.

The page draws the map with [MapLibre](https://maplibre.org/) and [OpenFreeMap](https://openfreemap.org/) tiles, which need no key. If the map can't load, the list still works.

## How to add a list

Every list page is the same engine reading a different data file, so a new list is mostly data. Say the new list is called `restaurants`:

1. **Make its data file** in `data/`, as `restaurants.csv` (flat lists) or `restaurants.json` (lists with nested items). Give every entry the common fields: `id`, `date_added`, `status`, `tags` and `note`, plus whatever the list needs. Ids look like `r-0001`, never repeat, and are never reused. In JSON files, use 2-space indentation and the same key order on every entry.
2. **Add one entry to `data/lists.json`**, copying the `words` entry and changing it:

   | Key | What it is |
   | --- | --- |
   | `slug`, `title`, `noun` | The folder name, the heading, and the plural word used in messages ("No restaurants match.") |
   | `file`, `format` | The data file's name (relative to `data/`) and `csv` or `json` |
   | `items` | JSON only, optional: the name of the list inside the file, when the file is an object like `{ "entries": [...] }` |
   | `id_prefix` | The letter before the number in ids (`r` for `r-0001`) |
   | `sort` | The field to sort by and `asc` or `desc` |
   | `search`, `search_label` | The fields the search box looks in, and its placeholder (optional) |
   | `filters` | `chips` (a button per value, e.g. status) and `letter` (a first-letter strip) |
   | `fields` | Every column, in order, with its type: `id`, `text`, `enum` (with `values`) or `date` (`allow: ["legacy"]` and `default` are optional). A row that breaks these rules is skipped and named on the page |
   | `renderer` | `null` for the plain list of cards, or the name of a layout script (step 4) |

3. **Copy `personal/words/` to `personal/restaurants/`.** Change the title, heading and intro line in the copy, and change `data-list="words"` to `data-list="restaurants"`. Remove the `words.css` link and the `words.js` script line unless the list has its own versions.
4. **Optional: a layout script**, `js/lists/restaurants.js`, when the list needs more than a plain list of cards (grouped by place, shelves, a toggle). Copy `js/lists/words.js` and see the comment at the top of `js/list.js` for what a layout script can provide. Add its `<script>` line to the stub page after `list.js`, and put its styles in `css/restaurants.css`.

The page address can set filters: `personal/restaurants/?type=cheap` shows only entries whose `type` is `cheap`, as long as `type` is one of the list's `chips` filters. Unknown names and values in the address are ignored.

## Status

The homepage and a shared look for every page. About, Travel, and the EY × USYD and Mastermind case studies are "Under imagination" placeholders. The shared list engine (`js/list.js`, with the registry in `data/lists.json`), the Words page (`personal/words/`) built on it with the full list (434 words) from `data/words.csv`, laid out as dictionary pages you drag to turn (`js/lists/words.js`). A Restaurants page (`personal/restaurants/`) shows 483 places on a map and in a list, from `data/restaurants.json`. Every word has a short meaning and nearly all have a long one, mostly from Wiktionary.

## Under imagination

Unfinished pages use the `.imagining` block (see `about/index.html`). An unfinished case study leaves `hero` out of its front matter to get the graphic in the green band, and uses `{% include outline.html %}` in place of its sections.

## Credits

Typefaces: Archivo, Instrument Serif and JetBrains Mono, under the SIL Open Font License (texts in `fonts/`). "RC Slant Serif" is a modified copy of Instrument Serif, widened and slanted, under the same license.

Most word meanings are shortened from [Wiktionary](https://en.wiktionary.org/), available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They were taken from the kaikki.org copy of Wiktionary's data. About 20 entries were written or reworded by hand. The credit also appears in the footer of the Words page.

Restaurant locations come from [Overture Maps](https://docs.overturemaps.org/attribution/) (release 2026-12-16.0; sources include Meta, Microsoft and Foursquare), [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, the Danish Agency for Data Supply and Infrastructure, and G-NAF © Geoscape Australia. The credit also appears in the footer of the Restaurants page.

## Adding a case study

1. Copy `_work/sciencenter.md` to `_work/<short-name>.md`.
2. Change the front matter (title, subtitle, summary, hero) and the sections below it.
3. Image slots use `{% include figure.html ... %}`; leave `src` out for a grey placeholder.
4. Keep `draft_page: true` until the real copy and images are in; it stops search engines indexing the page.
