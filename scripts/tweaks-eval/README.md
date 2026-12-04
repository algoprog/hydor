# Change this site… measured

Twelve made-up pages in the shapes of real ones (`pages/`: a video site, a news site, a mail list, a forum, a shop and a documentation
site, a home page and an inner page of each) and twenty requests (`requests.json`). `node scripts/tweaks-eval.mjs` asks the helper model
for each as the app does and then asks the page whether the request was met (`run.ts` says how). The target in
`docs/plans/browser-features/5-your-web.md`: at least 80 % met at the first try, 90 % after the second call.

## 4 December 2026, Claude Haiku (`claude-haiku-5-5`), Sonnet for a second call

| | Met at the first try | After the second call | Second calls | Calls | Cost |
| --- | --- | --- | --- | --- | --- |
| The pages as they are now | 19/20 (95 %) | 19/20 (95 %) | 0 | 20 | $0.0097 |
| The first run, with the shop's home page broken | 19/20 (95 %) | 19/20 (95 %) | 0 | 20 | $0.0097 |

- The miss now: "make the text a bit bigger" on the documentation page (with hiding its table of contents, which it did). The text came out
  6 % taller, where the check asks 10 %.
- In the first run the shop's home page had broken tags (its sponsored carousel sat inside half a card) and the sponsored products were
  missed; the page was fixed and everything run again. The text request was met in that run, so answers vary from run to run.
- The second call is made only when nothing of the first matched anything, which happened to none: in these runs it was not measured.
- The largest page map was 3,224 bytes.
