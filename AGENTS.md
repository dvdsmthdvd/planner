# Working on this repository

This repository is the main copy of the student planner. Start from the latest `main`.

## This repository is public

- Never commit unpublished reference files here. That covers curriculum proposals, draft requirements, faculty tools, spreadsheets, and student information. They belong in a private repository.
- If a task needs one of those files, read it from the private repository. Do not copy its contents into code, tests, commit messages, or pull requests here.
- Publish a planned curriculum change only when the project owner asks for it, and label it as planned.
- `.gitignore` and `tests/public-files.test.js` help enforce this. Do not weaken them to get a file through.

## Planning rules set by the project owner

- Place GEFs and some outside electives early, mostly in the first two years.
- Place more 300-level courses in the junior and senior years.
- Build toward the capstone with skills that are relevant to it. A student should not learn video editing and then wait three years to use it.
- Do not fill the Journalism skills requirement with 1-credit classes. One 3-credit course can meet it.
- Elective menus list every course in the planner that the catalog allows. Pathways suggest courses and never limit the choice.
- JRL 235S or JRL 315S comes before MDIA 340S. Wherever JRL 235S is a prerequisite (also JRL 380S and JRL 386S), JRL 315S is accepted too. JRL 315S is proposed, so plans schedule JRL 235S until it is in the catalog.
- JRL 235S does not need JRL 335S in the same term. These are planned changes, so students see a note.

## Making changes

- Keep published prerequisite text exactly as the catalog has it. Put interpretations in `catalog-rules.js` with evidence and a confirmation message.
- Never remove an advising hold just to make a plan pass.
- Run `npm test` before every commit. Add a test for each new rule.
- Check changed pages at desktop and phone widths.
- A commit to `main` publishes the site.
