# rc3s.github.io

Personal portfolio site of Richard Sidoli III. Live at https://rc3s.github.io/.

It is plain HTML, CSS and a little JavaScript, with Jekyll (GitHub Pages' built-in builder) used for the shared page frame, the menu and the case studies. GitHub builds the site on every merge to `main`, usually within a minute or two; there is nothing to install. Files without a front-matter block (the two `---` lines at the top) are published exactly as they are. If a build fails, the live site stays on its last good version and the pull request shows a failed check.

## How changes get made

`main` is protected, so every change goes through a pull request:

1. Make the change on a new branch (GitHub's web editor offers this when you commit).
2. Open the pull request and read the **Files changed** tab.
3. Click **Merge**. The live site updates shortly after.

The rules for making a change, for people and AI tools, are in `AGENTS.md`.

Every pull request also gets a **Style check**, which fails when the same style is written twice in one file. It is a warning and doesn't block merging. Open the check's details to see the file and line. The rules are in `.stylelintrc.json` and the check itself is in `.github/workflows/style-check.yml`.

## Folders

| Folder | What lives there |
| --- | --- |
| `css/` | `tokens.css` (colors, type, spacing) and `base.css` (page layout, header, footer, list messages, the "Under imagination" block) are on every page. Then one per kind of page: `home.css`, `work.css`, `case-study.css`, `list-page.css` (the starting look for a new list), `words.css` and `restaurants.css` |
| `_data/` | `projects.yml`: each project's name and dates, kept once for Home, Work and the case studies |
| `js/` | `list.js` is the shared list engine; `lists/` holds one optional layout script per list, like `lists/words.js`; `vendor/` holds third-party code, unchanged (MapLibre, for the restaurants map) |
| `data/` | `lists.json` (the registry of lists) and the lists themselves: words and restaurants. `words-notes.csv` holds the long meanings, which the site doesn't show |
| `work/` | The Work index page |
| `fonts/` | The site's typefaces and their licenses |
| `_work/` | Case studies, one Markdown file each, published at `/work/<file name>/` |
| `_layouts/` | `default.html`, the frame around every page (head, menu, footer), and `case-study.html`, which adds a case study's header to it |
| `_includes/` | Small reusable pieces: `header.html` (the site's one header and menu), `home-footer.html` (the homepage's own footer) and others like `figure.html` for an image or a placeholder slot |
| `personal/` | Personal pages and project write-ups |
| `img/` | Images (compress before adding); case-study images in `img/work/<study>/`; the drawings (tree, vine, cave edge, plant, brain in a hard hat) in `img/theme/` |
| `_tools/` | Code that makes site graphics, not published (Jekyll skips `_` folders); see `_tools/sciencenter-graphics/README.md` |

Links in the page text are relative. Links in the menu use `relative_url`, which follows the `baseurl` line in `_config.yml`. Both keep working if a custom domain is added.

## How a page is built

Every page uses the same frame, `_layouts/default.html`: the head, menu and footer live there once. A page's own file is a short settings block (the front matter) and then its content:

```
---
layout: default
title: Travel
nav: personal
description: One line for search engines.
---
<h1>Travel</h1>
```

`nav` is the menu item to underline: `work`, `about` or `personal`. `styles` and `scripts` name any extra files the page needs, like `styles: [/css/work.css]`. The full list of settings is at the top of `_layouts/default.html`.

The menu itself is in `_includes/header.html`. Change it there and every page picks it up.

Opening one of these files straight from a folder shows only its content, because the frame is added when the site is built. To see the finished page on your own computer, [run Jekyll locally](https://docs.github.com/en/pages/setting-up-a-github-pages-site-with-jekyll/testing-your-github-pages-site-locally-with-jekyll).

## Project names and dates

`_data/projects.yml` holds each project's name and dates. The homepage tiles, the Work page and the case studies all read them from there, so change them there once. Descriptions are written on each page, because they can differ.

## Editing a list

Lists are plain data files in `data/`, read by their page through the shared engine. The Words page reads `data/words.csv`, one word per row, with these columns:

| Column | What goes in it |
| --- | --- |
| `id` | `w-0001` and up. Unique, never reused. A new word gets the next number after the last one in the file |
| `word` | The word |
| `status` | `new` (still learning) or `kept` |
| `meaning` | Short meaning, one line (optional) |
| `date_added` | `YYYY-MM-DD`, or `legacy` for words from before dates were tracked |

To add a word, add one row at the bottom of the file. A word whose `status` is `new` shows in green with a leaf. The page deals the words out to pages by itself, so nothing else needs changing. Opening a word shows its `meaning`.

Longer meanings are in `data/words-notes.csv`, by the same `id` and word. They are notes: the site doesn't read that file, and a word doesn't need a row in it.

Rules for CSV rows, because one slip shifts every column after it:

- Always keep all 5 columns, even when one is empty: `w-0435,Quay,new,"A landing place by the water.",2026-12-01`
- Wrap the **meaning** in double quotes, since it often contains commas.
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

Every list page is the same engine (`js/list.js`) reading a different data file. A new list starts with the plain look in `css/list-page.css`: a title and intro, search, folder tabs, and rows that open for more. Say the new list is called `books`:

1. **Make its data file**, `data/books.csv` (or `.json` for lists with nested items). Every entry needs an `id` like `b-0001`, never repeated or reused, plus whatever the list needs. In the plain look, the first column after `id` is the name, the second is the line beside it, and any other filled-in column opens under the row. (`status`, `date_added` and `tags` aren't shown.)
2. **Add an entry to `data/lists.json`**, copying the `words` entry and changing it:

   | Key | What it is |
   | --- | --- |
   | `slug`, `title`, `noun` | The folder name, the heading, and the plural word used in messages ("No books match.") |
   | `file`, `format` | The data file's name (relative to `data/`) and `csv` or `json` |
   | `items` | JSON only, optional: the name of the list inside the file, when the file is an object like `{ "entries": [...] }` |
   | `id_prefix` | The letter before the number in ids (`b` for `b-0001`) |
   | `sort` | The field to sort by and `asc` or `desc` |
   | `search`, `search_label` | The fields the search box looks in, and its placeholder (optional) |
   | `filters` | A tab per value of a field, with `"type": "chips"`. Use `[]` for no tabs |
   | `fields` | Every column, in order, with its type: `id`, `text`, `enum` (with `values`) or `date` (`allow: ["legacy"]` and `default` are optional). A row that breaks these rules is skipped and named on the page |
   | `renderer` | `null` for the plain look, or the name of a layout script (step 4) |

3. **Make its page**, `personal/books/index.html`:

   ```
   ---
   layout: default
   title: Books
   nav: personal
   description: One line about this list.
   styles: [/css/list-page.css]
   scripts: [/js/list.js]
   body_class: list-page
   ---
   <div class="intro">
     <div>
       <h1>Books</h1>
       <p>What the list is and why you keep it.</p>
       <p class="key"><span><b>Read</b> What this label means.</span></p>
     </div>
     <img src="../../img/theme/sprig.svg" alt="" width="206" height="290">
   </div>

   <div class="list" data-list="books" data-registry="../../data/lists.json">
     <noscript><p>This list needs JavaScript to display.</p></noscript>
   </div>
   ```

   `data-list` is the `slug` from step 2. Leave out the `key` line if the list has no labels. Then link the page from `personal/index.html`.
4. **Optional: its own look.** For small changes, add a stylesheet after `list-page.css` in `styles`. For a page built around its list, like Words and Restaurants, use its own stylesheet instead of `list-page.css` and its own layout script in `js/lists/`; the comment at the top of `js/list.js` says what a script can provide. Those two pages don't use `list-page.css`, so changing it never affects them.

The page address can set tabs: `personal/words/?status=new` shows only the new words. Unknown names and values in the address are ignored.

## Status

The homepage and a shared look for every page. About, Travel, and the EY × USYD and Mastermind case studies are "Under imagination" placeholders. The shared list engine (`js/list.js`, with the registry in `data/lists.json`), the Words page (`personal/words/`) built on it with the full list (434 words) from `data/words.csv`, laid out as dictionary pages you drag to turn (`js/lists/words.js`). A Restaurants page (`personal/restaurants/`) shows 483 places on a map and in a list, from `data/restaurants.json`. Every word has a short meaning, mostly from Wiktionary.

## Under imagination

Unfinished pages use the `.imagining` block (see `about/index.html`). An unfinished case study leaves `hero` out of its front matter to get the graphic in the green band, and uses `{% include outline.html %}` in place of its sections.

## Credits

Typefaces: Archivo and JetBrains Mono, under the SIL Open Font License (texts in `fonts/`). The headings' "RC Slant Serif" is a modified copy of Instrument Serif, widened and slanted, under the same license.

Most word meanings are shortened from [Wiktionary](https://en.wiktionary.org/), available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They were taken from the kaikki.org copy of Wiktionary's data. About 20 entries were written or reworded by hand. The credit also appears in the footer of the Words page.

Restaurant locations come from [Overture Maps](https://docs.overturemaps.org/attribution/) (release 2026-12-16.0; sources include Meta, Microsoft and Foursquare), [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, the Danish Agency for Data Supply and Infrastructure, and G-NAF © Geoscape Australia. The credit also appears in the footer of the Restaurants page.

## Adding a case study

1. Copy `_work/sciencenter.md` to `_work/<short-name>.md`.
2. Add the project's name and dates to `_data/projects.yml`, and put its short name on the `project:` line at the top of the new file.
3. Change the rest of the front matter (tagline, subtitle, summary, hero) and the sections below it.
4. Image slots use `{% include figure.html ... %}`; leave `src` out for a grey placeholder.
5. Keep `draft_page: true` until the real copy and images are in; it stops search engines indexing the page.
