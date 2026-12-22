# Same Idea

Open source tools, ranked against others that do the same job. The page groups repos by concept, sorts and filters them by stars, forks, repo size, language, licence and last update, and refreshes every week.

Page: https://tanzir71.github.io/same-idea/

![Two new finds in desktop control agents](posts/2026-W52/x.png)

## How it stays current

| Part | When | What it changes |
| --- | --- | --- |
| `Refresh and publish` workflow | Monday 02:00 Asia/Dhaka, and after each push | Reads every figure at GitHub, reads the feeds, renders the weekly post, publishes the page |
| Weekly scan | Monday morning | Sorts new repos into concepts in `data/tools.json` and closes the week |

## Files

- `data/tools.json`: the list. Concepts, their repos, one line on each, and where it was found. A tool can carry a `name` when its repo is called something else.
- `data/sources.json`: the creators and feeds. Add or drop a source here without touching the page.
- `data/skipped.json`: repos that were looked at and left out, with the reason.
- `data/figures.json`, `data/history/`, `data/candidates.json`, `data/source-status.json`, `posts/`: written by the workflow. Do not edit them by hand.
- `data/weeks/`: one file per week. It stops two runs from doing the same week.
- `lib/score.mjs`: the ranking. The page and the post image share it.

## Ranking

Each repo gets up to 100 points against the others in its own concept: stars 40 and forks 20, both on a log scale against the leader, recent work 30, licence 10. Archived repos get no points for recent work. A high rank is not a security review.

## Run it locally

```
npm ci
npm run check
npm test
npm run post
python3 -m http.server
```

`npm run refresh` and `npm run scan` need a `GITHUB_TOKEN` for more than 60 requests an hour.

## Licence

Code: MIT. Geist fonts: SIL Open Font License, see `assets/fonts/LICENSE`. Repo figures come from the GitHub API.
