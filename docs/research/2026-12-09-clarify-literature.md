# Clarifying-question value: literature, eval pitfalls, prompt techniques

Compiled 2026-12-09. Every paper below was checked against arXiv / ACL Anthology / conference pages
(title, authors, year, id). "Checked" means the listing exists and the summary matches its abstract;
numbers marked (abs) come from abstracts, (paper) from the full text.

Our setting: 0-3 multiple-choice (MC) questions, answers appended to the prompt; recall of key hidden facts 21%;
asking beats the raw prompt 58-66%; giving all facts wins 100%.

---------------------------------------------------------------------------------------------------
## (a) Annotated papers

### A1. Picking high-value questions (EVPI / information gain / divergence)

1. **Rao & Daumé III, "Learning to Ask Good Questions: Ranking Clarification Questions using Neural Expected
   Value of Perfect Information"**, ACL 2018 (P18-1255; arXiv 1805.04655). https://aclanthology.org/P18-1255/
   - The EVPI framing: a question is worth asking if its *likely answers* would make the result more useful.
     Older than 2023 but it is where EVPI for clarification starts.
2. **Kobalczyk, Astorga, Liu, van der Schaar, "Active Task Disambiguation with LLMs"**, ICLR 2025
   (arXiv 2502.04485). https://arxiv.org/abs/2502.04485
   - Sample N candidate *solutions*, propose M=5 questions, have the LLM answer each question for each solution,
     and pick the question whose answers split the solutions most evenly (entropy = EIG). Reasoning over the
     solution space beats zero-shot "just ask a question" and best-of-5 question picking (paper). Gains shrink for
     stronger models. **This is the closest template for us.**
3. **Hu et al., "Uncertainty of Thoughts: Uncertainty-Aware Planning Enhances Information Seeking in LLMs"**
   (UoT), NeurIPS 2024 (arXiv 2402.03271). https://arxiv.org/abs/2402.03271
   - Simulate possible futures, reward questions by information gain. +38.1% average success over direct prompting
     on 20Q / diagnosis / troubleshooting, with fewer questions (abs).
4. **"BED-LLM: Intelligent Information Gathering with LLMs and Bayesian Experimental Design"**, ICLR 2026
   (arXiv 2508.21184; the author list differs between versions, so cite by the arXiv id).
   https://arxiv.org/abs/2508.21184
   - Sequential EIG selection with an explicit hypothesis pool. +37.4 pts on 20Q over direct prompting (abs).
     Note: when the model is prompted to "just guess the target", it often ignores earlier answers.
5. **Suri et al., "Structured Uncertainty guided Clarification for LLM Agents"** (SAGE-Agent), Findings ACL 2026
   (arXiv 2511.08798). https://arxiv.org/abs/2511.08798
   - EVPI per candidate question minus an aspect cost, to avoid redundant questions. 7-39% more coverage of
     ambiguous tasks with 1.5-2.7x *fewer* questions than prompting / uncertainty baselines (abs).
6. **Mu et al., "ClarifyGPT: Empowering LLM-based Code Generation with Intention Clarification"**, FSE 2024
   (arXiv 2310.10996). https://arxiv.org/abs/2310.10996
   - Detect ambiguity by sampling several programs and checking whether they behave differently on the same
     inputs. Ask only then, targeting the divergence. GPT-4/ChatGPT 62.4% -> 69.6% average (abs). Uses a simulated user.
7. **Baan, Aziz, Plank, Fernández, "Clarify, Abstain or Answer? Strategising in Conversation with Belief-Augmented
   Generation"** (BAG), INLG 2026 (arXiv 2605.25831). https://arxiv.org/abs/2605.25831
   - Put K of the model's own sampled answers *into the prompt* and let it decide whether to clarify, abstain or
     answer. Improves QA accuracy across 6 models. Its decisions follow the model's beliefs more closely than
     prompt-only baselines. A prompt-level version of "ask where the samples diverge".
8. **Kuhn, Gal, Farquhar, "CLAM: Selective Clarification for Ambiguous Questions with Generative Language
   Models"**, ICML 2023 (arXiv 2212.07769). https://arxiv.org/abs/2212.07769
   - A few-shot prompt that detects ambiguity, asks, then answers. +20 pts on ambiguous TriviaQA. Introduced the
     "simulated user with privileged info" evaluation that our setup reuses.
9. **Zhang & Choi, "Clarify When Necessary: Resolving Ambiguity Through Interaction with LMs"**, Findings NAACL
   2025 (arXiv 2311.09469). https://arxiv.org/abs/2311.09469
   - Splits the problem into *when* to ask, *what* to ask and how to use the answer. IntentSim (simulate the intents
     behind the request, estimate the gain from asking) is best at deciding *when* to ask. If only 10% of examples
     may be clarified, it doubles the gain over choosing them at random.
10. **Zhang, Knox, Choi, "Modeling Future Conversation Turns to Teach LLMs to Ask Clarifying Questions"**, ICLR
    2025 (arXiv 2410.13788). https://arxiv.org/abs/2410.13788
    - Judge a question by the *final answers* it leads to for each interpretation, not by the question alone.
      +5% F1 over the answer set (fine-tuning). The idea carries over to prompts: "what would I write differently?"
11. **Wu et al., "CollabLLM: From Passive Responders to Active Collaborators"**, ICML 2025 Outstanding Paper
    (arXiv 2502.00640). https://arxiv.org/abs/2502.00640
    - Multiturn-aware reward computed from simulated future conversations. User study (201 people): +17.6%
      satisfaction, -10.4% time (abs). Fine-tuning, but the reward idea is the same as #10.
12. **Andukuri, Fränken, Gerstenberg, Goodman, "STaR-GATE: Teaching Language Models to Ask Clarifying
    Questions"**, COLM 2024 (arXiv 2403.19154). https://arxiv.org/abs/2403.19154
    - The questioner is trained against a roleplayer that has hidden persona preferences (very close to our
      eval). After self-improvement, its answers are preferred 72% of the time over the base model's (abs).
13. **Li, Tamkin, Goodman, Andreas, "Eliciting Human Preferences with Language Models"** (GATE), ICLR 2025
    (arXiv 2310.11589). https://arxiv.org/abs/2310.11589
    - Asking open-ended questions captures preferences better than user-written prompts and takes users *less*
      effort. It also surfaces considerations users had not thought of.
14. **Qian et al., "Tell Me More! Towards Implicit User Intention Understanding of Language Model Driven
    Agents"** (IN3 / Mistral-Interact), ACL 2024 (arXiv 2402.09205). https://arxiv.org/abs/2402.09205
    - The closest benchmark to ours: missing details are labeled Lv3/2/1 by importance, and the assistant first
      writes an explicit thought ("vague? missing details? options") before asking one question with options per
      round. Lv3 recover rate (= the detail was *asked about*) is 72-75% for Mistral-Interact and GPT-4, but with
      about 4.5 details asked per task over 2.7-4.2 rounds (paper). That is far more asking than our 0-3 MC questions.
15. **Tang, Soulier, Guigue, "Clarifying Ambiguities: on the Role of Ambiguity Types in Prompting Methods for
    Clarification Generation"** (AT-CoT), SIGIR 2025 (arXiv 2504.12113). https://arxiv.org/abs/2504.12113
    - A prompt-only method: first predict the *ambiguity types*, then write the clarifications. It is evaluated
      with simulated users. Supports a "slot taxonomy first" step.
16. **Deng, Lei, Liao, Chua, "Prompting and Evaluating LLMs for Proactive Dialogues: Clarification,
    Target-guided, and Non-collaboration"** (ProCoT), Findings EMNLP 2023 (arXiv 2305.13626).
    https://arxiv.org/abs/2305.13626
    - Chat LLMs rarely clarify unless prompted. Reasoning about the next action first (ProCoT) fixes much of this.

### A2. Ambiguity / underspecification benchmarks and findings

17. **Min et al., "AmbigQA: Answering Ambiguous Open-domain Questions"**, EMNLP 2020 (arXiv 2004.10645).
    The standard dataset of ambiguous questions with multiple answers (pre-2023, the reference point).
18. **Zhang et al., "CLAMBER: A Benchmark of Identifying and Clarifying Ambiguous Information Needs in LLMs"**,
    ACL 2024 (arXiv 2405.12063). https://arxiv.org/abs/2405.12063
    - About 12K queries with a taxonomy of ambiguity types. CoT and few-shot help only a little and can make models
      *overconfident*. The clarifying questions produced are often low quality.
19. **Li et al., "QuestBench: Can LLMs ask the right question to acquire information in reasoning tasks?"**,
    NeurIPS 2025 D&B (arXiv 2503.22674). https://arxiv.org/abs/2503.22674
    - One missing variable per task. 40-50% accuracy on Logic-Q / Planning-Q. Being able to *solve* the fully
      specified task does not mean the model can find what is missing.
20. **Li et al., "MediQ: Question-Asking LLMs and a Benchmark for Reliable Interactive Clinical Reasoning"**,
    NeurIPS 2024 (arXiv 2406.00922). https://arxiv.org/abs/2406.00922
    - Hidden-fact patient simulator. Naive asking *lowers* accuracy by 11.3% compared with not asking. With
      abstention, the gap to full information is still 10.3% (abs). This is a warning that asking is not automatically good.
21. **Zhao, Fang, Cheng, "When and What to Ask: AskBench and Rubric-Guided RLVR for LLM Clarification"**,
    Findings ACL 2026 (arXiv 2602.11199). https://arxiv.org/abs/2602.11199
    - QA turned into multi-turn tasks with checkpoints. The LLM judge also simulates the user. Rubric rewards
      favor well-targeted questions and penalize answering too early.
22. **Su & Cardie, "Knowing but Not Showing: LLMs Recognize Ambiguity but Rarely Ask Clarifying Questions"**,
    arXiv 2605.25284 (2026). https://arxiv.org/abs/2605.25284
    - Models detect ambiguity when asked directly but seldom act on it. Retrieved context makes them ask even less.
23. **Yang et al., "What Prompts Don't Say: Understanding and Managing Underspecification in LLM Prompts"**,
    Findings ACL 2026 (arXiv 2505.13360). https://arxiv.org/abs/2505.13360
    - LLMs guess unstated requirements correctly only about 41% of the time. Underspecified prompts are 2x more
      likely to regress when the model changes. Piling on requirements can *hurt* (-19%) (abs). This is our
      exact problem space.
24. **Laban et al., "LLMs Get Lost In Multi-Turn Conversation"**, ICLR 2026 (arXiv 2505.06120).
    https://arxiv.org/abs/2505.06120
    - The same information split across turns gives -39% average. Models make early assumptions and then hold on
      to them. This argues for our design: gather facts *before* the call and merge them into one prompt.
25. **Liu et al., "Intent Mismatch Causes LLMs to Get Lost in Multi-Turn Conversation"**, arXiv 2602.07338 (2026).
    https://arxiv.org/abs/2602.07338
    - A mediator rewrites vague user input into explicit instructions before the assistant runs. This is
      essentially our product's architecture, and it reduces the multi-turn degradation (abs; no numbers there).
26. **Tix, "Follow-Up Questions Improve Documents Generated by LLMs"**, arXiv 2407.12017 (2024).
    - User study: documents built with Q&A were preferred. Users valued thought-provoking or open-ended questions
      more than plain information-gathering ones.
27. **Zheng, Zheng, Zhu, Ma, "Is That Clear? The Impacts of Clarifying Questions on Human-LLM Interaction"**,
    arXiv 2611.01087 (2026). N=180. Clarifying questions raise satisfaction and perceived understanding *but*
    users then scrutinize less and accept wrong answers more often, especially near the topics the questions covered.

### A3. Simulators and judges (for section b)

28. **Zhou et al., "Mind the Sim2Real Gap in User Simulation for Agentic Tasks"**, COLM 2026 (arXiv 2603.11245).
    31 LLM simulators compared against 451 humans on τ-bench. Simulators are "excessively cooperative", which
    makes an "easy mode" that inflates success. Their feedback is more positive than humans'. A stronger LLM is
    not a more faithful simulator.
29. **Seshadri et al., "Lost in Simulation: LLM-Simulated Users are Unreliable Proxies for Human Users in Agentic
    Evaluations"**, arXiv 2601.17087 (2026). Success rates move by up to 9 pts depending on which LLM plays the
    user. Simulators are miscalibrated by task difficulty.
30. **Zhu et al., "How Reliable is Your Simulator? An Analysis on the Limitations of Current LLM-based User
    Simulators for Conversational Recommendation"**, arXiv 2403.16416 (2024). Leakage from the simulator's hidden
    target into its replies inflates scores.
31. **Wang et al., "Large Language Models are not Fair Evaluators"**, ACL 2024 (arXiv 2305.17926). Position bias
    in pairwise judging. Fix: evaluate both orders and use balanced-position calibration.
32. **Panickssery, Bowman, Feng, "LLM Evaluators Recognize and Favor Their Own Generations"**, NeurIPS 2024
    (arXiv 2404.13076). Self-preference grows with self-recognition, so the judge should not share a family with the worker.
33. (Background, well-known) Zheng et al., "Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena", NeurIPS 2023
    D&B (arXiv 2306.05685): position, verbosity and self-enhancement biases. Dubois et al., "Length-Controlled
    AlpacaEval", arXiv 2404.04475 (2024): length bias and how to correct it.

---------------------------------------------------------------------------------------------------
## (b) Eval pitfalls that apply to our setup

1. **Recall definitions differ. Don't compare 21% with IN3's 72%.** IN3's "recover rate" counts a detail if it
   was *asked about*, over about 4.5 details and several rounds. Their details were also first *proposed by GPT-4*
   and only then edited by humans, so they are partly the model's own prior. Split our 21% into three stages:
   (i) a question targeted the fact's *slot*, (ii) an option, or a free-text field, could *express* the fact,
   (iii) the simulator actually *disclosed* it. Each stage needs a different fix (section c).
2. **MC options cap recall.** If the hidden fact is idiosyncratic ("I'm on a 2019 laptop with 8 GB") and no
   option fits, a simulator that answers "only from facts" either picks the nearest option, which *distorts* the
   fact, or abstains. Log which happened. Check that the simulator can write free text when an "Other" option exists.
3. **Simulator over-answering / leakage.** LLM simulators are over-cooperative (#28) and leak hidden targets
   (#30). A simulator that adds unasked facts inflates recall and win rate. Guards: give it the question plus
   facts and nothing else; tell it to answer *only the asked dimension*, with at most one fact per question;
   run at temperature 0; audit automatically (an LLM or string check: does the answer contain a fact the question
   did not target?). Report recall with and without leaked facts.
4. **Simulator under-answering.** The opposite failure: the simulator refuses a near-match option the real user
   would pick. Spot-check 20-30 transcripts by hand, and if possible measure simulator-human agreement on a small
   set (#28 and #29 show that simulator choice alone moves results by up to 9 pts).
5. **Judge bias.** (a) Position: judge both A/B orders and count a win only if it holds in both orders (#31).
   (b) Length/specificity: the asking arm's prompt is longer, so responses tend to be longer and more specific,
   and judges favor verbosity (#33). Report win rate controlled for length, or cap response length.
   (c) Self-preference: the judge model should not be the same family as the worker (#32).
   (d) Judges that see the hidden facts end up rewarding fact use. That is the intended signal, but it explains
   why "all facts" wins 100%. Add a **per-key-fact rubric score** (does the response satisfy fact k? 0/1) next to
   the pairwise win rate, so improvements show up as partial credit and not only as a saturated win.
6. **Missing controls, so you can't yet tell *why* asking wins:**
   - **Assumption-only arm:** the same model appends its own stated assumptions (no user answers). If this wins
     about 55% against the raw prompt, most of the gain is structure or explicitness, not elicited facts.
   - **Wrong-answer arm:** answers come from a *different* persona's facts. The gap to the real-answer arm is the
     value of correct facts.
   - **Oracle-question arm:** a question written directly from the key facts (one per key fact, MC with the true
     option). This is the ceiling for a 3-question budget, which is lower than "all facts" (100%).
7. **Cost of asking is not in the metric.** MediQ (#20) found naive asking *hurt*. Our win rate ignores the
   user's time and the "Is That Clear?" finding that users scrutinize less after being asked (#27). Track
   questions per prompt, the 0-question rate, and win rate *on prompts where 0 questions were asked* (did gating
   skip prompts that needed questions?).
8. **Statistics.** With 2 judges and maybe 50-100 prompts, a 58-66% win rate has wide CIs (about ±10 pts at n=100).
   Report bootstrap CIs, ties, and judge agreement (Cohen's κ). Tune on a dev split and report on held-out prompts:
   prompts tuned on the same hidden-fact set will overfit.
9. **Hidden facts must be things a model *could* ask about.** If many key facts are unguessable (e.g. "my boss
   hates bullet points"), no question strategy recovers them through MC. Tag each key fact
   *slot-predictable* or *idiosyncratic* and report recall for each group. Only the first group is a fair target
   for question-picking techniques. The second group needs a free-text catch-all (c4).

---------------------------------------------------------------------------------------------------
## (c) Prompt-level techniques (one call, about 4 s), ranked by expected payoff for us

Latency rule of thumb: keep the internal fields terse (about 150-250 output tokens before the questions). Put
reasoning fields *before* `questions` in the JSON so generation conditions on them, and drop them before
showing anything to the user.

### c1. Interpretation-divergence selection (in-context EIG): highest payoff
Evidence: Active Task Disambiguation (#2), BAG (#7), ClarifyGPT (#6), UoT/BED-LLM (#3, #4), IntentSim (#9).
Idea: reason over the *space of user intents*, not the space of questions. Write 3-4 maximally different
plausible users behind the prompt. Ask only questions whose options split those users apart.
Implementation:
```json
{
  "interpretations": [
    {"id":"I1","who_and_why":"<=20 words","key_assumptions":["..."]},
    {"id":"I2", ...}, {"id":"I3", ...}
  ],
  "questions": [
    {"q":"...", "options":[{"label":"...","fits":["I1"]},{"label":"...","fits":["I2","I3"]},
                           {"label":"Other (type)","fits":[]}],
     "split_score": 2}
  ]
}
```
Prompt rules: "interpretations must differ in what the ideal answer would contain, not only in tone". "Discard
any question where all interpretations pick the same option". "split_score = number of distinct option groups
among the interpretations". Choose questions by split_score and take ≤3.
Why it fits our numbers: low recall partly comes from questions about dimensions the model already guesses
correctly. Divergence pushes questions toward slots where the model is genuinely unsure.

### c2. Answer-impact (EVPI) self-check per question
Evidence: Rao & Daumé (#1), SAGE-Agent EVPI and cost (#5), future-turn modeling (#10), CollabLLM (#11).
Idea: generate about 5 candidates, and for each write *how the final response would change* depending on the
answer. Keep only questions with large, concrete differences.
Implementation: add to each candidate `"if_answers": {"<option>":"<=12 words on what changes"}`,
`"impact": 1|2|3` (3 = changes the content or structure of the answer; 1 = cosmetic), and
`"p_default": 0.0-1.0` (probability the user picks the most likely option). Selection: keep `impact>=2`, drop
`p_default>=0.7` (the model would assume that default anyway, so the answer adds little), then rank by
impact × (1 - p_default). This is a cheap entropy × value proxy for EVPI. Combine it with c1: the
interpretations give the `fits` mapping, and this gives the value.

### c3. Slot checklist with importance levels (coverage of key facts)
Evidence: IN3 Lv3/2/1 (#14), AT-CoT ambiguity types (#15), What Prompts Don't Say (#23), CLAMBER (#18).
Idea: before writing questions, fill a fixed checklist of slots that commonly hide key facts in rough prompts,
and mark each one `known | inferable | missing-Lv3 | missing-Lv2`. Ask only about `missing-Lv3`.
Suggested slots: goal / what success looks like; audience or recipient; the user's current state (what they
already have or tried, their environment and versions); hard constraints (length, format, tools, budget,
deadline, must-avoid); personal stance or preference.
Implementation: `"slots": {"goal":"known","audience":"missing-Lv3", ...}` before `interpretations`. Rule: every
question must cite a `slot` it resolves, with at most one question per slot (this stops duplicate questions that
waste the 3-question budget). This targets stage (i) in pitfall b1.

### c4. Option design for recall (MC options can express what they need to)
Evidence: IN3 option metrics (#14), Active TD finding that open questions are more informative but cost more
effort (#2), GATE (#13), Tix (#26).
Rules for the prompt:
- Options must be mutually exclusive and together cover the interpretations (from c1). 3-4 options plus
  `"Other: ___"` (free text) on every question, and `"Doesn't matter"` where it makes sense.
- Avoid a "both/all" option, which gets picked without giving information. Allow `multi:true` only for real lists.
- Options name *concrete* values ("Windows 10/11", "Mac", "Linux server"), not vague ones ("Depends").
- Optional catch-all as the *last* question, when the budget allows: `"Anything specific I should know? e.g.
  <2 examples drawn from missing-Lv2 slots>"` as a free-text question. It targets idiosyncratic facts (pitfall b9).
  **Eval caution:** a catch-all invites the simulator to dump every fact. Cap the simulator at one fact for this
  question, or the result is inflated.
This targets stage (ii). Measure separately how often "Other" is used.

### c5. Gate and assume-and-state for what goes unasked
Evidence: CLAM (#8), Clarify When Necessary (#9), Knowing but Not Showing (#22), MediQ (#20), Lost in
Conversation (#24), ProCoT (#16).
Idea: ask 0 questions when the interpretations do not diverge on any Lv3 slot. For slots that stay missing,
append `"assumptions":["Assuming X; say if not."]` to the final prompt so the worker states its defaults and
does not silently guess. Our win-rate metric may barely show this, but it lowers the cost of wrong guesses,
supports the 0-question path, and matches the "assumption-only" control (b6).

### c6. (Lower payoff / skip) Plain CoT, few-shot exemplars, "think about what's ambiguous"
CLAMBER (#18) finds that CoT and few-shot help only a little and can increase overconfidence. QuestBench (#19)
shows that solving ability ≠ asking ability. Use a few-shot example only to show the *JSON shape* of c1-c3.
Generic "be thoughtful" instructions add little. Multi-sample methods (sample N separate calls and cluster, as in
ClarifyGPT and BAG) work better but cost more than a single call within 4 s. c1 is the single-call approximation.

### Suggested first experiment
Run c3 + c1 + c2 together as one prompt (slots → interpretations → candidate questions with fits/impact/p_default
→ pick ≤3), with c4 option rules. A/B against the current prompt on held-out prompts. Report: key-fact recall
split into stages (i)/(ii)/(iii), win rate in both judge orders, the per-key-fact rubric score, the 0-question
rate and p50/p95 latency. Add the assumption-only and oracle-question control arms (b6) once, to calibrate how
much headroom there really is.
