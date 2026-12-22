# Same Idea

Open source tools, ranked against others that do the same job. The page groups repos by concept, sorts and filters them by stars, forks, repo size, language, licence and last update, and refreshes every week.

Page: https://tanzir71.github.io/same-idea/

![Two new finds in desktop control agents](posts/2026-W52/x.png)

## How it stays current

One run each Monday morning does all of it and pushes the result to `main`. The page is served straight from `main`. There are no workflows in this repo and nothing to install.

1. Reads the feeds and creator pages in `data/sources.json`, and checks the repos they name at GitHub.
2. Sorts the good ones into concepts in `data/tools.json`.
3. Reads every figure again, draws the weekly post and closes the week.

## Files

- `data/tools.json`: the list. Concepts, their repos, one line on each, and where it was found. A tool can carry a `name` when its repo is called something else.
- `data/sources.json`: the creators and feeds. Add or drop a source here without touching the page.
- `data/skipped.json`: repos that were looked at and left out, with the reason.
- `data/figures.json`, `data/history/`, `data/candidates.json`, `data/source-status.json`, `posts/`: written by the scripts. Do not edit them by hand.
- `vendor/`: the two libraries that draw the post image, kept here so nothing has to be installed.
- `data/weeks/`: one file per week. It stops two runs from doing the same week.
- `lib/score.mjs`: the ranking. The page and the post image share it.

## Ranking

Each repo gets up to 100 points against the others in its own concept: stars 40 and forks 20, both on a log scale against the leader, recent work 30, licence 10. Archived repos get no points for recent work. A high rank is not a security review.

## Run it locally

```
npm run check
npm test
npm run refresh
npm run post
python3 -m http.server
```

`refresh` uses GitHub search, through the `gh` command where it is signed in and directly otherwise. Search gives one main language for each repo. The language mix of the first 131 repos was read on 22 December 2026.

## Licence

Code: MIT. Geist fonts: SIL Open Font License, see `assets/fonts/LICENSE`. Image libraries in `vendor/`: MPL-2.0. Repo figures come from the GitHub API.
