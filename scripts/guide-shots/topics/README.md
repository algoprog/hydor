# Each topic's section pictures

One file per guide topic, `<topic>.mjs` (the topic's id: `web`, `library`, `apps`…), for the pictures inside its
sections (`docs/guide/images/<topic>-<part>.webp`). Its default export takes the helpers `shots.mjs` passes and returns
the topic's shots:

```js
export default ({ settingsShot, sessionPart, around, button, last, sleep }) => [
  settingsShot('web-providers', 'search'),
  // …
];
```

`node scripts/guide-shots/run.mjs --root <built worktree> --only web-providers,web-tabs` takes some of them. The
Sessions topic's are still in `shots.mjs` itself (`SESSIONS_SHOTS`), where they were first written.
