# Reed Course Planner

A planning tool for undergraduate programs in WVU's Reed School of Media and Communications. Students can browse courses, see how requirements connect, and build a semester-by-semester plan to download or print.

[Open the planner](https://dvdsmthdvd.github.io/planner/)

Plans are advisory. Confirm sections, credit overlap, and graduation clearance with an advisor and DegreeWorks.

## Run it locally

```sh
python3 -m http.server 8768
npm test
```

Open http://127.0.0.1:8768. Tests need Node 22 or later. There is nothing to install or build.

GitHub Pages publishes the `main` branch, so a commit to `main` updates the live site.

## Where things are

| File | Purpose |
|---|---|
| `data/catalog.json` | Current programs, requirements, courses, and past STAR offerings |
| `recommendations.js` | Chooses courses for a major, minor, and interests |
| `sequence.js` | Orders courses to build toward the capstone |
| `degree-plan.js` | GEF, supporting, minor, and elective slots, plus planned prerequisites |
| `graduation-fit.js` | Fits the plan to the graduation target |
| `catalog-rules.js` | Interpretations of catalog rules that students are asked to confirm |
| `completed-credit.js` | Counts recorded courses |
| `plan-export.js` | Spreadsheet and print versions |
| `course-map.js`, `program-layout.js`, `app.js`, `style.css` | Pages and layout |

See [AGENTS.md](AGENTS.md) for the planning rules and how to make changes.
