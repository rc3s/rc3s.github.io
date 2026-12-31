# Rules for this site

For any person or AI tool changing this site. Read `README.md` for how it is built.

## Always

- Work on a branch and open a pull request. The owner merges.
- List every file you changed and why, in plain words.
- Use the shared frame in `_layouts/default.html` for every page.
- Replace old styles. Never add a second block for the same thing.
- Write one instruction per line, with clear names.
- Check desktop and phone widths.
- Update `README.md` when a change makes it wrong.

## Ask first

- Before opening a pull request for anything visible: show the design.
- Before adding a framework, build tool or outside service.
- Before deleting something that looks unused. Some of it is kept on purpose, such as `data/words-notes.csv` and the hidden notes and tags in `_work/sciencenter.md`.

## Never

- Commit to `main`.
- Add private data, client names, contact details, passwords or tokens. The repository is public, branches included.
- Name teammates. Refer to them by role.
- Mix a cleanup with a new look in one pull request.
