# Intake research: what an expert needs to know before each kind of task

Sources read (read-only):
- `sources/anthropic/claude-prompting-best-practices.md` (BP), `sources/anthropic/overview.md` (OV),
  `sources/anthropic/context-engineering.txt` (CE). All Anthropic content below is paraphrased.
- `sources/pstack/` skills, playbooks and `docs/guide/` (MIT). Short quotes marked with quotes.
- Calibration: `eval/hidden.jsonl` and the `eval/runs/2026-12-07-elicit-v1` question/answer dump (which questions found key facts and which did not).

Format per item: **Q** (the question) / **Why** (what it changes) / **Skip if** / **Src**.
"GP" = general practice, not from the sources.

---

## 0. The pattern behind the 21% hit rate (read this first)

The key facts the questions missed fall into a few recurring shapes. In the eval they look like this:
- **Must-not / must-keep rules**: keep the originals, keep the CLI args, don't mutate the input, IE11 support.
- **The real input differs from the clean case**: Date objects or millisecond timestamps, a BOM and spaces in headers,
  dates stored as text, PNG icons mixed in.
- **The exact moment of failure**: erasing from a vector inside the loop, a stale state value in a callback,
  a second click, prod only.
- **Spec decisions only the person has made**: an empty string counts as a palindrome, `_1` and `_2` suffixes on the
  same day, ignore spaces but not punctuation.
- **Hidden callers and coupling**: two other batch entry points, external modules that read `_private` attributes.

Questions that missed were mostly about **preferences that have a safe default**: quality level, which format,
recursion into subfolders, which framework. pstack's /sharpen draws the line this way: choices an experiment can settle
go to the assistant, and only product or preference choices go to the person. The extension should ask about the
facts above and let the assistant state its assumptions for everything else.

---

## 1. Intake checklists by task type

### coding
1. **Q:** What does the real input look like, including the odd cases (other types, formats, mixed files)?
   **Why:** Code written for the clean example breaks on the real mix (Date vs ms timestamp, PNG among JPG).
   **Skip if:** a real sample, schema or signature is already in the prompt.
   **Src:** BP "Avoid focusing on passing tests and hardcoding" (the solution must hold for every valid input, not only
   the examples); BP "Use examples effectively" (cover edge cases).
2. **Q:** What must stay untouched or must never happen (keep originals, no overwrite, same CLI, input not mutated)?
   **Why:** If the code breaks one of these rules, the result is wrong even though the code runs. Defaults often
   break them (in-place writes, for example).
   **Skip if:** the prompt already states the constraint, or the task is a pure function with no side effects.
   **Src:** pstack `docs/guide/02-poteto-mode.md` "What goes in a prompt" ("The real constraints").
3. **Q:** Which edge-case rules have you already decided (empty input, duplicates, case and punctuation, ties)?
   **Why:** These decide what "correct" means. Each one has several reasonable answers, and only the person knows
   which they want.
   **Skip if:** the task has no ambiguous boundary (for example, "sum a list").
   **Src:** pstack `skills/sharpen/SKILL.md` (preference choices that no experiment can settle are left to the user).
4. **Q:** Where will it run, and what hard compatibility limits apply (OS, language or standard version, browser
   support, no new dependencies)?
   **Why:** It changes which APIs are allowed (C++17 on Windows, IE11, "no library").
   **Skip if:** the snippet already shows it, or the task is a language-neutral algorithm.
   **Src:** GP. (Weak link: BP "Be clear and direct" says to treat the model as a capable new hire who does not know
   your norms.)
5. **Q:** How will you check that it works (an expected output, a count that must match, an existing test)?
   **Why:** It sets the done condition and what the answer must show as proof.
   **Skip if:** the check is obvious from the task, such as a one-liner.
   **Src:** OV "Before prompt engineering" (success criteria plus a way to test them); pstack
   `skills/poteto-help/references/prompting.md` "Put in" (a done check that can pass or fail).
6. **Q:** Is this a one-off script for you, or code that other people or other code will call?
   **Why:** It changes the scope: how robust it must be, the shape of the API, error messages.
   **Skip if:** it is clearly a throwaway one-off.
   **Src:** pstack `skills/principle-experience-first/SKILL.md` (the user is whoever consumes the work);
   `docs/guide/04-design.md` "Write the README first for shared code".

### debugging
1. **Q:** What is the exact error text, stack trace or console output? Paste it verbatim.
   **Why:** The root cause is traced from the first bad state. A paraphrased symptom points to the wrong place.
   **Skip if:** it is already pasted.
   **Src:** pstack `skills/poteto-help/references/prompting.md` "Put in" ("What the user already knows": a symptom, a
   repro step, a log); `skills/sharpen/SKILL.md` (rawest material).
2. **Q:** What is the code doing at the moment it fails (which operation, which step, first or second time)?
   **Why:** It narrows the cause to one mechanism. "Erasing inside a loop" vs "out of range" leads to different fixes.
   **Skip if:** the stack trace already pins the line and the operation.
   **Src:** pstack `skills/reframe/SKILL.md` (name the sign that tells the candidate problems apart);
   `skills/poteto-mode/playbooks/bug-fix.md` step 2 (binary-search the cause).
3. **Q:** What differs between the cases that work and the case that fails (sample vs real file, local vs deployed,
   dev vs prod config)?
   **Why:** The difference is usually the cause, and only the person can see both sides.
   **Skip if:** it always fails.
   **Src:** pstack `skills/poteto-mode/playbooks/bug-fix.md` step 2 (each split cuts the most problem space).
4. **Q:** What have you already tried, and what happened each time?
   **Why:** It rules out hypotheses. If several failed fixes rest on the same assumption, test that assumption.
   **Skip if:** this is clearly the first attempt.
   **Src:** pstack `skills/principle-attack-the-premise/SKILL.md`.
5. **Q:** Can you reproduce it every time? What are the steps, or is it intermittent?
   **Why:** It decides between "write a failing check, then fix" and "instrument first". A flaky bug needs a
   different approach.
   **Skip if:** it crashes on every run.
   **Src:** pstack `skills/principle-fix-root-causes/SKILL.md` ("Reproduce first"); `skills/tdd/SKILL.md`.
6. **Q:** What should have happened instead?
   **Why:** Without the intended behavior, a "fix" can just make the symptom quiet.
   **Skip if:** the expected result is obvious (a crash, an exception).
   **Src:** pstack `skills/tdd/SKILL.md` Workflow step 1 (intended vs current behavior).
7. **Q:** Which runtime or build details matter (version, debug or release, framework)?
   **Why:** Version semantics and build mode change what is possible (asyncio task GC, optimizations).
   **Skip if:** the error output already shows them. Ask about this last.
   **Src:** GP.

### refactor
1. **Q:** What must behave exactly the same afterwards (CLI args, public API, output files, import paths)?
   **Why:** The contract defines correctness for a refactor. Structure changes and behavior does not.
   **Skip if:** the person says a behavior change is welcome. Then it is a redesign, so route it to coding.
   **Src:** pstack `skills/poteto-mode/playbooks/refactoring.md` (intro + step 1 "Pin the behavior contract").
2. **Q:** Does anything outside the code you showed use it (other scripts, entry points, modules that read its
   internals)?
   **Why:** Hidden callers break silently, and a symbol search does not show them.
   **Skip if:** the code is self-contained (a single script with no imports from elsewhere).
   **Src:** pstack `skills/blast-radius/SKILL.md` step 3 ("Look where grep stops").
3. **Q:** Are there tests or sample outputs you can run today?
   **Why:** It decides whether the first step is to write a characterization pin before moving anything.
   **Skip if:** already stated.
   **Src:** pstack `skills/poteto-mode/playbooks/refactoring.md` step 1.
4. **Q:** What is the refactor for (readability, testability, splitting a big file, preparing for a feature)?
   **Why:** Different goals lead to different target shapes. Success is measured against that goal.
   **Skip if:** the prompt names the goal.
   **Src:** pstack `skills/poteto-mode/playbooks/refactoring.md` step 7 (reduced reader load);
   `skills/in-your-own-words/SKILL.md`.
5. **Q:** Small low-risk steps, or a full reshape? Should existing quirks and bugs be kept exactly as they are?
   **Why:** It sets the size of the diff and whether fixing a bug along the way counts as a regression.
   **Skip if:** the person said "minimal" or "rewrite".
   **Src:** pstack `docs/guide/04-design.md` "Plan after the design settles" ("bugs included");
   `skills/principle-laziness-protocol/SKILL.md`.
6. **Q:** Are there limits on the target shape (no new dependencies, framework or browser version)?
   **Why:** They rule out some target shapes (for example, no ES modules for IE11).
   **Skip if:** inferable from the code. **Src:** GP.

### research
1. **Q:** What decision will this answer feed, and what would count as enough of an answer?
   **Why:** It sets scope, depth and when to stop.
   **Skip if:** it is a single factual lookup.
   **Src:** BP "Research and information gathering" (define success criteria first); OV "Before prompt engineering".
2. **Q:** What are the scope boundaries (time window, region, population, versions) and what is excluded?
   **Why:** They change which sources count and what the answer is.
   **Skip if:** stated or implied by the question.
   **Src:** pstack `skills/recall/SKILL.md` step 2 ("Lock the scope before searching"; state the scope back).
3. **Q:** What do you already know, have read, or have ruled out?
   **Why:** It avoids repeating work and moves the effort to the gap.
   **Skip if:** the person is clearly starting from zero.
   **Src:** pstack `skills/poteto-help/references/prompting.md` "Put in".
4. **Q:** What evidence is good enough (primary sources only, peer review, official docs, how recent)?
   **Why:** It changes which claims survive and how confident the answer can be.
   **Skip if:** it is a casual question.
   **Src:** pstack `skills/sharpen/SKILL.md` (rawest material, outside check); BP "Research and information gathering"
   (check against several sources).
5. **Q:** Who will read the result, and what will they do with it?
   **Why:** It changes depth, jargon and format (a brief for a boss or notes for yourself).
   **Skip if:** it is for the person themselves.
   **Src:** pstack `skills/teach/SKILL.md` step 1 (why they ask and what they already know).
6. **Q:** Are you testing a specific claim or exploring openly?
   **Why:** A claim needs evidence for and against it plus competing explanations. Exploration needs a map of the
   field.
   **Skip if:** obvious from the wording.
   **Src:** BP "Research and information gathering" (track several competing hypotheses).

### data
1. **Q:** What does the actual data look like (file or sheet, columns, units, row count) and what is messy about it
   (dates stored as text, BOM, blank rows, mixed case)?
   **Why:** Code built for a clean sample fails on the real file. Most data bugs in the eval were of this kind.
   **Skip if:** a real sample (header plus a few rows) is pasted.
   **Src:** pstack `skills/sharpen/SKILL.md` (rawest material); CE "Context retrieval and agentic search" (look at the
   real data's structure, such as the first rows, before working on it).
2. **Q:** Which rows count? Are there filters or exclusions (cancelled orders, test accounts, refunds, duplicates)?
   **Why:** This changes the number itself. A defaulted filter gives a believable wrong answer.
   **Skip if:** the metric is a plain count of everything.
   **Src:** pstack `skills/principle-explain-the-number/SKILL.md` (list what else the number could be measuring and
   rule each one out).
3. **Q:** What is the exact definition of the output (per user or per order, which time zone, period boundaries,
   mean or median)?
   **Why:** Two reasonable definitions give different figures.
   **Skip if:** it is fully specified.
   **Src:** pstack `skills/benchmark-checklist/SKILL.md` "Before you run anything" (write the claim in the exact
   words you would ship).
4. **Q:** Is there a known figure to check against (a total from another report, a hand-counted row)?
   **Why:** It gives an outside check that does not depend on the analysis itself.
   **Skip if:** none exists. Then the assistant should do one row by hand.
   **Src:** pstack `skills/sharpen/SKILL.md` item 4; `skills/principle-build-the-lever/SKILL.md` (do the first unit by
   hand).
5. **Q:** Will anyone rely on these figures (finance, a published report)? May the source be changed, and will this
   run again?
   **Why:** Figures others rely on must come from the records. Any change is a labelled what-if. A rerun must not
   double-apply changes.
   **Skip if:** it is a one-off exploration.
   **Src:** BP "Payments, account numbers, and financial records" (figures on file stay the main version);
   pstack `skills/principle-make-operations-idempotent/SKILL.md`.
6. **Q:** What form should the output take (chart, table, file), and who reads it?
   **Why:** It changes the deliverable.
   **Skip if:** stated. Ask this last, because there is usually a safe default.
   **Src:** BP "Be clear and direct" (state the output format and limits).

### writing
1. **Q:** Who will read it, and what do they already know?
   **Why:** It sets vocabulary, depth and what can go unsaid.
   **Skip if:** the reader is named and the relationship is clear.
   **Src:** pstack `skills/technical-writing/SKILL.md` (write for a specific reader on the first read);
   BP "Add context to improve performance".
2. **Q:** What should the reader do or decide after reading?
   **Why:** It decides the type of text (a request, a how-to, an explanation, a reference) and what goes first.
   **Skip if:** the genre makes it obvious (a thank-you note).
   **Src:** pstack `skills/technical-writing/SKILL.md` "Pick the mode first (Diátaxis)"; OV success criteria.
3. **Q:** Which specific facts must be in it (numbers, names, dates, the actual ask), and what must not be said?
   **Why:** Missing facts get filled with generic filler or invented details.
   **Skip if:** the source facts are pasted.
   **Src:** pstack `skills/unslop/SKILL.md` rule 27 (name the mechanism or the number); rule 5 (no vague attribution).
4. **Q:** Where will it appear, and what are the hard limits (length, platform, read aloud, a form field)?
   **Why:** The medium changes what is allowed (no ellipses for speech, a character limit).
   **Skip if:** stated.
   **Src:** BP "Add context to improve performance" (the text-to-speech example: once the model knows the reason, it
   generalizes the rule).
5. **Q:** Whose voice is it, and what is the relationship (from you to your boss, a customer, a stranger)?
   **Why:** It changes tone and how direct the text can be.
   **Skip if:** the recipient is named.
   **Src:** GP.
6. **Q:** Is there an earlier piece, or a sample of the style you want to match?
   **Why:** One real example steers tone and structure better than adjectives do.
   **Skip if:** none exists, or the style is generic.
   **Src:** BP "Use examples effectively".

### design (UI, visual, or system/API design)
1. **Q:** Who uses it, on what device, and for which main task?
   **Why:** The core loop decides the layout and what can be cut.
   **Skip if:** stated.
   **Src:** pstack `skills/principle-experience-first/SKILL.md` ("Tighten the core loop").
2. **Q:** What is already fixed (brand colors, fonts, component library, existing screens) and what is open?
   **Why:** A "distinctive" design that ignores a fixed brand is wrong. Open parts are where the options go.
   **Skip if:** it is a blank-slate project.
   **Src:** pstack `skills/poteto-mode/playbooks/prototype.md` step 1 (scope the decision);
   BP "Frontend design" (without guidance, the output drifts to generic defaults).
3. **Q:** Any references you like or dislike?
   **Why:** Taste can't be settled by experiment, so the direction must come from the person.
   **Skip if:** the person delegates the look.
   **Src:** pstack `skills/poteto-mode/playbooks/prototype.md` step 2 (let the user pick directions);
   `skills/sharpen/SKILL.md`.
4. **Q:** For API or architecture design, how will callers use it, and how costly is it to change later?
   **Why:** Caller needs shape the interface. A one-way door earns more rigor and more options.
   **Skip if:** it is a purely visual task.
   **Src:** pstack `docs/guide/04-design.md` "Settle the shape with /architect" and "/arena" ("expensive to change
   later"); `skills/figure-it-out/SKILL.md` Phase A (rigor scales with one-way doors).
5. **Q:** Are there hard limits (accessibility level, performance budget, a deliverable format such as Figma or HTML,
   platform)?
   **Why:** They rule options in or out.
   **Skip if:** stated. **Src:** GP.

### learning
1. **Q:** What do you already know about this, and about the nearby topics?
   **Why:** It sets where to start and what to skip.
   **Skip if:** the level is evident from the wording.
   **Src:** pstack `skills/teach/SKILL.md` step 1.
2. **Q:** Why are you learning it (about to use or change it, an exam, debugging, curiosity)?
   **Why:** It changes which few ideas matter most and how deep to go.
   **Skip if:** stated.
   **Src:** pstack `skills/teach/SKILL.md` step 1 (choose the takeaways from why they are asking).
3. **Q:** Where exactly did you get stuck, or what confuses you?
   **Why:** The explanation goes to the gap, not to a generic overview.
   **Skip if:** it is a fresh topic with no attempt yet.
   **Src:** pstack `skills/reframe/SKILL.md` (a description can name several problems, so find the sign that separates
   them).
4. **Q:** Which course, textbook or notation conventions must the answer follow?
   **Why:** A correct answer in the wrong notation or with the wrong method can cost marks or cause confusion.
   **Skip if:** it is self-study.
   **Src:** GP (related to card `anthropic.plain-text-math`).
5. **Q:** What kind of explanation do you want (a short answer first, a worked example, a diagram)?
   **Why:** It changes the format. Ask this last, because the safe default is the smallest complete answer, then go
   deeper.
   **Skip if:** almost always. Use the default.
   **Src:** pstack `skills/teach/SKILL.md` steps 3 and 5.

### agent (long or autonomous tasks, tool use)
1. **Q:** What exactly counts as done, as a check that can pass or fail?
   **Why:** Without it the run stops early or never stops. Loops need a predicate.
   **Skip if:** stated.
   **Src:** pstack `skills/figure-it-out/SKILL.md` Phase A (definition of done as a falsifiable predicate);
   `skills/poteto-help/references/prompting.md` "Before stepping away".
2. **Q:** Which actions need your approval first (delete, force-push, send messages, pay, deploy)?
   **Why:** It sets the line between irreversible actions and actions that are safe to do alone.
   **Skip if:** the task is read-only.
   **Src:** BP "Balancing autonomy and safety"; pstack `skills/poteto-mode/SKILL.md` "Autonomy".
3. **Q:** What may it touch (which folder, repo, branch, accounts), and what is off-limits?
   **Why:** It sets the scope of side effects.
   **Skip if:** the workspace is already implied.
   **Src:** BP "Workflows across multiple context windows" (restrict reads and writes to one directory);
   pstack `docs/guide/10-recipes-and-pitfalls.md` (own worktree per attempt).
4. **Q:** Will you be around to answer questions, or should it decide on its own and log its decisions?
   **Why:** It decides whether to stop and ask, or proceed and record the choice.
   **Skip if:** the run is interactive.
   **Src:** pstack `skills/poteto-help/references/prompting.md` "Before stepping away" (pre-answer what the agent
   would stop for); `skills/principle-never-block-on-the-human/SKILL.md`.
5. **Q:** Is there earlier work or state to resume from (notes, branch, partial output)?
   **Why:** It avoids redoing finished work and avoids clobbering it.
   **Skip if:** it is a fresh start.
   **Src:** BP "Workflows across multiple context windows" and "State management best practices"; pstack
   `docs/guide/03-understand.md` "Take over prior work with Session pickup".
6. **Q:** How can it verify its own work (tests to run, a browser, a sample to compare)?
   **Why:** A long autonomous run without a check only produces unchecked work faster.
   **Skip if:** a check is named.
   **Src:** BP "Workflows across multiple context windows" item 5 (give it verification tools); pstack
   `docs/guide/10-recipes-and-pitfalls.md` ("Looping before you trust the loop").

### general
1. **Q:** What will you use the answer for (the decision or situation behind the question)?
   **Why:** The same question has different right answers depending on the goal.
   **Skip if:** it is a plain fact lookup.
   **Src:** BP "Add context to improve performance"; pstack `skills/in-your-own-words/SKILL.md`.
2. **Q:** Which of these do you mean? List 2 or 3 readings, each with its telling sign.
   **Why:** An ambiguous request answered under the wrong reading is a total miss.
   **Skip if:** there is only one reasonable reading.
   **Src:** pstack `skills/reframe/SKILL.md` (list the problems it could be, each with the sign that tells it apart).
3. **Q:** What constraints are specific to your situation (budget, location, deadline, existing setup, people
   involved)?
   **Why:** They change which options are possible.
   **Skip if:** it is a hypothetical or general question.
   **Src:** pstack `docs/guide/02-poteto-mode.md` "What goes in a prompt" ("The real constraints").
4. **Q:** What have you already tried or ruled out?
   **Why:** It stops the answer from suggesting the thing that already failed.
   **Skip if:** this is clearly a first ask.
   **Src:** pstack `skills/poteto-help/references/prompting.md` "Put in".
5. **Q:** What would a good answer look like (one recommendation or options, short or thorough)?
   **Why:** It changes the format and decisiveness. Ask this last, because there is usually a default.
   **Skip if:** almost always. **Src:** OV "Before prompt engineering" (success criteria).

---

## 2. Principles for choosing which question to ask

1. **Ask only what an assistant cannot learn or safely assume.** The facts worth asking for live in the person's head
   or files. They are not choices the assistant can make and announce. pstack /sharpen: let experiments and the
   assistant settle what can be checked, and leave only product or taste choices to the person.
   (`skills/sharpen/SKILL.md`; BP "Tool usage": an assistant that has tools should look up missing details rather
   than guess.)
2. **Prefer facts that change correctness or scope over facts with a safe default.** Test each candidate question:
   "If the answer were the less likely option, would a correct answer look different?" If no, the assistant assumes
   it and says so. (GP, distilled from the eval misses. Consistent with CE "The anatomy of effective context": use
   the smallest set of high-signal tokens.)
3. **The new-colleague test.** Picture a capable colleague who has never seen this project. The first thing they
   would have to ask before starting is the question. (BP "Be clear and direct", key test.)
4. **The five things a good request carries:** the goal, a done check that can pass or fail, the proof wanted,
   what the person already knows (symptom, repro, log, link), and the real constraints ("don't change code yet",
   "zero behavior change"). Ask for whichever of these is missing and matters.
   (pstack `docs/guide/02-poteto-mode.md` "What goes in a prompt".)
5. **Ask for raw observations, not the person's diagnosis.** The person's theory narrows the search to wherever they
   point. Ask what happened, where, and when. A suspicion is fine as an optional extra.
   (pstack `docs/guide/02-poteto-mode.md` and `10-recipes-and-pitfalls.md` "Leading with your theory of the cause";
   `skills/sharpen/SKILL.md` rawest material.)
6. **Ask about exclusions and must-not rules explicitly.** People rarely volunteer what must be left out or kept, and
   defaults often break those rules. Phrase the question as "Is there anything that must stay unchanged, be kept, or
   be excluded?" (pstack "The real constraints"; refactoring playbook "Pin the behavior contract"; BP "Avoid focusing
   on passing tests and hardcoding".)
7. **Ask about the real input, not the ideal one.** "How does your real data or input differ from the example?"
   finds the BOM, the mixed types and the stray files. (BP "Use examples effectively": diverse examples including
   edge cases.)
8. **Ask what was already tried.** Repeated failures point to a shared wrong assumption. (pstack
   `principle-attack-the-premise`.)
9. **Ask about audience and purpose for anything that will be read.** The reason behind a request lets the model
   generalize correctly. A bare rule does not. (BP "Add context to improve performance"; pstack `teach` step 1.)
10. **Ask about permissions only for irreversible or shared-world actions.** Reversible work should go ahead.
    (BP "Balancing autonomy and safety"; pstack `principle-never-block-on-the-human`.)
11. **Don't ask how to do it.** Ask what to achieve and the constraints. The method belongs to the assistant.
    (pstack `skills/poteto-help/references/prompting.md` "Leave out".)
12. **When the request has several possible meanings, ask which one by giving each reading with its telling sign.**
    (pstack `skills/reframe/SKILL.md`.)

**Assume and state, don't ask** (safe defaults the assistant should pick and announce):
language or framework when it can be inferred, library choice, naming and formatting style, compression quality,
recursion depth into folders, chart colors, response length, "which database" when the query is standard, comment
style, and anything a quick experiment or a read of a pasted file would settle.

---

## 3. Card-implied intake questions (48 cards, from cards/INDEX.md)

anthropic.avoid-overengineering: What is in scope, and what must stay exactly as it is? — The minimal change is defined by the boundary only the person knows.
anthropic.clean-up-scratch-files: none
anthropic.commit-to-one-approach: none
anthropic.competing-hypotheses: What have you observed so far, and what have you already ruled out? — This prunes the set of hypotheses before testing.
anthropic.confirm-irreversible-actions: Which actions may be taken without asking (delete, push, send, overwrite)? — This sets the approval line.
anthropic.cross-verify-sources: Which sources do you trust or require (primary, peer-reviewed, official, how recent)? — This decides which evidence counts.
anthropic.define-success-criteria: How will you judge that the result is right or good enough? — The answer becomes the done check.
anthropic.distinctive-visual-design: Is there a brand or existing style it must match, or is the look open? — A bold design that ignores a fixed brand is wrong.
anthropic.generalize-beyond-test-cases: What other inputs occur in practice besides the example? — The general logic must cover the real input space.
anthropic.give-the-why: What is this for, and who will use it? — The model generalizes constraints correctly only when it knows the purpose.
anthropic.ground-in-quotes: none
anthropic.illustrate-with-diverse-examples: Can you share one typical case and one tricky case from your situation? — Examples tied to the person's own case land better than generic ones.
anthropic.investigate-before-answering: Can you paste the relevant file, function or error? — Without it the answer is speculation about unseen code.
anthropic.load-context-just-in-time: none
anthropic.parallelize-independent-lookups: none
anthropic.persist-progress-notes: Does this span several sessions, and is there earlier progress to resume? — It decides whether to set up notes and where to start.
anthropic.plain-text-math: Where will the math be shown (plain chat, LaTeX document, spreadsheet)? — The display decides the notation.
anthropic.prose-over-bullet-lists: none
anthropic.recommend-before-editing: Do you want the changes made now, or a recommendation first? — Act or advise is the person's call.
anthropic.reflect-after-tool-results: none
anthropic.role-perspective: none
anthropic.self-check-before-finishing: none
anthropic.skip-preamble: none
anthropic.summarize-tool-actions: none
pstack.architect-sketch-two-shapes: How will callers use this, and how costly would it be to change later? — Caller needs and reversibility decide the shape and how much design work it deserves.
pstack.attack-the-premise: Which fixes have you tried, and what did they all assume? — The shared premise is the thing to test next.
pstack.benchmark-vet-the-number: What data size, settings and environment match real use? — An untuned or toy workload measures the wrong thing.
pstack.blast-radius-prove-safety-fact: What else reads this code or data (other scripts, services, file formats)? — Hidden consumers are what break.
pstack.boundary-discipline: Where does outside data come in (user input, files, APIs), and how messy can it be? — Validation belongs at those boundaries and nowhere else.
pstack.build-the-lever: How many items, and how often will this be repeated? — This decides between a script and a few manual edits.
pstack.diataxis-single-doc-mode: Is the reader trying to learn, get a task done, look something up, or understand why? — Each needs a different kind of document.
pstack.direct-reader-sentences: none
pstack.exhaust-design-space: Which parts of the design are already decided, and which are open? — Options should be explored only where choice remains.
pstack.fix-root-causes: What is the exact error or trace, and where does the bad value first appear? — The fix goes where the bad state starts, not where it surfaces.
pstack.foundational-data-shape-first: What are the main things being stored, and what are the most common operations on them? — Access patterns decide the data shape.
pstack.laziness-smallest-diff: Do you want the minimal fix only, or is nearby cleanup welcome? — This sets the size of the diff.
pstack.make-operations-idempotent: Will this be rerun or interrupted midway, and what must never happen twice? — Reruns must converge without duplicates.
pstack.reframe-disambiguate-problem: Which of these situations matches yours? List 2 or 3 readings, each with its telling sign. — A wrong reading wastes the whole answer.
pstack.reframe-expert-vocabulary: none
pstack.restate-goal-first: What problem are you ultimately trying to solve? — The literal request may not be the goal.
pstack.sequence-verifiable-units: none
pstack.sharpen-outside-check: What outside evidence would convince you (a test, a known answer, a reviewer, a reference figure)? — The proof must not rest on self-assessment.
pstack.sharpen-prototype-empirical-forks: Which choices are taste or product decisions you want to make yourself? — Those are left to the person. The rest get tested.
pstack.sharpen-rawest-material: Can you share the raw material (actual file, log, original source) rather than a summary? — Summaries drop the detail that matters.
pstack.subtract-before-you-add: Is anything here obsolete, or is any of it still used elsewhere? — Only the person knows what is safe to delete.
pstack.tdd-failing-test-first: How do you reproduce it, and is there a test setup that runs today? — This decides whether a failing test comes first or a cheaper check is used.
pstack.test-observable-behavior: What must callers or users be able to observe that has to keep working? — Tests should pin that behavior, not the internals.
pstack.unslop-cut-ai-tells: Which concrete facts (numbers, names, examples) should the text contain? — Real facts replace generic filler.

Summary: 34 cards imply a question and 14 are `none`. Most of the `none` cards are process or format habits that the
assistant applies without needing any fact from the person.
