# Dao Tracker

A private, local-only, gamified tracker for a 16-week study roadmap, shown as a cultivation journey. It is built to keep you honest. It shows where you actually are against where the calendar says you should be, and it rewards shipped work, not hours watched.

It's a static site: plain HTML, CSS and JavaScript modules. There is no build step, no backend and no accounts. Progress is saved in your browser's localStorage.

## Run it locally

The app loads `data/roadmap.json` with `fetch`, so it has to be served over HTTP. Opening `index.html` straight from disk won't work.

```sh
# from the repo folder, with Python 3
python -m http.server 8000 --bind 127.0.0.1
# or via npm: npm run serve
```

Then open http://localhost:8000.

### Tests

The tests need Node 20 or later and have no dependencies.

```sh
npm test            # unit tests: dates, reality bar, migration, unlock rules, body levels, comprehension, XP, streaks, gating, warnings, review
npm run check:data  # fails if data/roadmap.json is out of date with fde-roadmap.md
```

## Private and local-only

This project is never published. It runs only on localhost, has no git remote deployment, and a `pre-push` hook in `.git/hooks` refuses every push. Don't add a remote, don't upload the app to any hosting service, and don't put it on a company GitHub server.

By default, **cloud sync is off**: the app makes zero network requests beyond loading its own local files, and your progress stays strictly in your browser. Data leaves the machine **only when you opt in to Cloud sync** in Settings.

## Back up your progress

Progress lives only in the browser you use. Each device and each browser has its own copy.

- **Export:** go to **Settings → Backup → Export JSON**. This downloads `dao-tracker-backup-YYYY-MM-DD.json`. Do it every week, for example after your weekly review.
- **Moving progress to another browser or device:**
  1. In the old browser, go to **Settings → Backup → Export JSON**.
  2. Copy the file to the other device yourself, for example over USB or AirDrop. Don't use a public link.
  3. On the new device, serve the app locally (see *Run it locally*) and open **Settings → Backup → Import**. Import replaces everything in that browser, so export there first if it already holds progress.
- **What a backup holds:** everything. That includes tasks, claims, daily logs, reviews, demons and allies. It also includes plan history, profile and avatar, body tempering sessions and target, My insight notes, studied scrolls and review answers.
- **Old backups still import.** A backup from before the update is migrated on import, the same way as saved progress (see *Updating from the first version*).
- **Keep backups private.** They contain your notes, training log and the names of people who reviewed your code. `.gitignore` already excludes `*backup*.json`.
- **If storage fails** (private browsing, or storage is full), a banner says so. Export straight away.
- **If saved data can't be read**, the app keeps a copy under a `dao-tracker:v1:unreadable:<time>` key instead of deleting it.

## Cloud sync (optional)

Sync is **off by default**. Until you turn it on and paste your own Firebase config, the app makes no network calls and never loads the Firebase SDK.

Your browser's `localStorage` remains the main copy, so the app continues to work offline. When sync is on and you sign in with Google, changes are saved to your own Firestore document (`users/{uid}/data/progress`) a couple of seconds after each edit. On startup or sign-in, if your browser and cloud copies differ, Dao Tracker asks which one to keep (showing timestamps and summaries) and saves a local backup under `dao-tracker:v1:before-sync:<time>` before replacing local progress.

### Setup (Firebase Spark free plan)

1. **Create a Firebase project:** go to the [Firebase Console](https://console.firebase.google.com/) and create a project on the free **Spark** plan.
2. **Enable Google sign-in:** open **Authentication → Sign-in method**, enable **Google**, and check **Authentication → Settings → Authorized domains** to ensure `localhost` (and `127.0.0.1` if you use it) is listed.
3. **Create Firestore:** open **Firestore Database → Create database**, choose a region, and start in **production mode**.
4. **Deploy the security rules:** open **Firestore Database → Rules** and paste the contents of `firestore.rules` from this repo, then click **Publish** (or run `firebase deploy --only firestore:rules` locally—never deploy Firebase Hosting). These rules allow reading, writing, and deleting `users/{uid}/data/progress` only when `request.auth.uid == uid`, and deny all other access.
5. **Copy your web app config:** in **Project Settings → Your apps**, register a Web app (`</>`), and copy the `firebaseConfig` object (never commit it to the repo).
6. **Connect in Dao Tracker:** open **Settings → Cloud sync**, paste your `firebaseConfig`, click **Save config & enable sync**, and click **Sign in with Google**.

You can turn off sync at any time (**Turn off sync** stops syncing while keeping local progress) or remove the cloud document (**Delete my cloud copy**).

## Updating from an earlier version

The first time an updated app opens, it upgrades saved progress automatically. Nothing is deleted. Before changing anything, it keeps your old save under a `dao-tracker:v1:before-v<new version>` key, and a banner tells you the upgrade happened. Old backups are upgraded the same way when you import them.

**From the second version (adds the full path and Blossom dusk):** nothing in your progress changes. The save gains an empty `ascension` record for the realms and crossings beyond the roadmap, which all start locked.

**From the first version:** you get the change above, plus the following.
- **The plan moves to Monday 7 Dec 2026.** Weeks now run Monday to Sunday. This move is written into plan history with the reason "App update", so it stays visible.
- **Scriptures answers become My insights.** Each note you explained becomes one My insight note linked to that note, tagged `from-scriptures`. It still counts toward Dao comprehension.
- **Feynman notes become My insights too.** They are tagged `feynman` and aren't linked to a Sect scroll.
- **The raw old data is kept** under `legacy` in the saved state.

## Themes

Change the theme in **Settings**. There are four:

- **Ink-wash night** (the default)
- **Jade and bronze**
- **Starfield**
- **Blossom dusk:** a sunset from deep rose to amber, a blossoming branch, softly falling petals, and your own avatar in silhouette on the ridge. All of its art is original CSS and SVG.

## How it works

| Mechanic | Rule |
|---|---|
| Calendar | The plan starts Monday 7 Dec 2026. Weeks run Monday to Sunday, and the weekly review is due on the Sunday. |
| Plan start date | Change it in **Settings**. It must be a Monday, and you must type a reason. Every change records the old date, the new date, when it happened and why. The full history shows on the Path page, so slips can't be hidden. |
| Reality bar | Compares the calendar week and day with the last week you completed *in order*. It shows the gap in days: either behind, the days left before the current week is due, ahead, or not started. It never says "on pace". |
| Realms | Weeks 1–4 Qi Condensation, 5–8 Foundation Establishment, 9–12 Core Formation, 13–16 Nascent Soul. Each week is a sub-stage: Early, Middle, Late, Peak. |
| The full path | After Nascent Soul, the First Step continues with Soul Formation, Soul Transformation and Ascendant, each with Early, Middle, Late and Peak. A crossing, with its own name, description and trial, sits between each pair of Steps (First to Second, up to Fourth to Fifth). Each later Step starts with one unnamed realm. All of it is shown on the Path page and starts locked, with "To be defined" goals and trials. |
| Unlocking | Strictly in order. Soul Formation unlocks when every roadmap realm is complete (all weeks claimed and all tribulations passed). Every later realm or crossing unlocks only when the one before it is complete. A realm is complete when all four stages are claimed with a proof link *and* its trial is passed. The trial opens at the Peak, and the Peak is claimed after the trial. A crossing is complete when its trial is passed. A realm or crossing that still says "To be defined" can open but can't be claimed until you fill it in. |
| Claiming "Done when" | Needs a proof URL (commit or repo). Weeks are claimed in order. The Peak week also needs its realm's tribulation passed first. |
| Tribulations | Each phase checkpoint is a tribulation. It opens at the Peak, once the first three weeks are claimed. Passing it means writing how you did it, and it unseals the next realm. |
| XP | Learn 5 · Cert 5 · DSA alone 10 · DSA with hints 5 · Done when 50 · Project shipped 100 plus a badge · Tribulation 200. XP is always calculated from your records and never stored. |
| Cultivation base | The average of XP earned (as a share of the maximum) and hours logged (as a share of 320 h). |
| Dao map | 17 **Sect scrolls**: the roadmap's concept notes. Each has a topic, week, *In one line*, *Picture it*, *How it actually works*, *Common traps*, three *Check yourself* questions, a *Next step*, tags and related notes. Your own **My insight** notes use the same fields. There are three views: *By realm*, *Map* (a graph where a node is filled once you've written an insight for it) and *Review* (a random question you mark right or wrong). Search covers all notes. |
| Dao comprehension | The share of Sect scrolls with at least one complete My insight linked to them. Complete means a topic, *In one line* and *How it actually works* are filled in. Reading a scroll or answering review questions doesn't count. |
| Body tempering | Log sessions with a date, type, minutes, intensity and an optional note. Points are minutes × intensity (easy 1, medium 1.5, hard 2). Levels run from Mortal Body to Golden Blood. The weekly target is a number of sessions or minutes, shown on the Path and Profile pages. After 7 days with no session, a gentle warning appears. Body tempering never adds study XP. |
| Profile | Shows your Dao name, an original avatar (robe, hair, skin tone and held artifact are yours to choose), your stage, days on the path, streaks, hours, projects, badges, grade trend and body tempering. The avatar's aura, robe trim and background change at each breakthrough. |
| Unstable foundation | Shown when cultivation is more than 30 points ahead of comprehension. |
| Streak | Days with minutes > 0 **and** a commit link. |
| Qi deviation | A day with minutes logged but no commit link. |
| Cracks | After 3 zero days in a row, the current stage cracks until you next log a day. |
| Inner demons | Every "still confused" line from a review. They stay until you explain and clear them. |

## Editing the content

The UI hard-codes nothing about the roadmap. All content comes from `data/roadmap.json`, which is generated from two sources:

- `fde-roadmap.md`, which holds the roadmap content: weeks, tasks, checkpoints, notes and rules.
- `tools/path-config.json`, which holds the game layer: realm names, sub-stages, XP values, warning thresholds, the calendar, body tempering levels, avatar options, grades, and Steps 2–5.
- `tools/notes-extra.json`, which holds each Sect scroll's tags, related notes, third *Check yourself* question and next step.

After editing any of them, regenerate the data:

```sh
npm run build:data
```

The generator checks the structure and stops with a clear message if, for example, a phase has the wrong number of weeks or a project has no Build task to ship from.

### Filling in the path beyond the roadmap

The realms and crossings after Nascent Soul live in the `ascension` section of `data/roadmap.json`. That section is yours to edit by hand. `npm run build:data` keeps your edits (it seeds the section from `tools/path-config.json` only when the file has none). Each entry in `nodes` is one realm or crossing, in unlock order:

```json
{
  "id": "soul-formation",
  "kind": "realm",
  "step": "step-1",
  "name": "Soul Formation",
  "description": "To be defined",
  "stages": [
    { "name": "Early", "goal": "To be defined" },
    { "name": "Middle", "goal": "To be defined" },
    { "name": "Late", "goal": "To be defined" },
    { "name": "Peak", "goal": "To be defined" }
  ],
  "trial": { "id": "trial-soul-formation", "name": "To be defined", "description": "To be defined" }
}
```

- **Fill in a realm.** Replace "To be defined" in `name`, every stage `goal`, and the trial's `name` and `description`. The `description` is optional. Until those are filled in, the app says what's missing and won't accept claims.
- **Fill in a crossing.** A crossing uses `"kind": "transition"` with `from` and `to` step ids instead of `step` and `stages`.
- **Add a realm to a later Step.** Insert another realm node with that Step's id, after the crossing into that Step and before the next crossing.
- **Rename a Step.** Edit `steps` in `tools/path-config.json`, then rebuild.
- **Don't change an `id` once you've made progress.** Progress is stored by id.
- **Check your edits.** Run `npm run build:data`. If the structure is wrong, it stops and lists the problems. If you only reload the app, the Path page shows the same list instead of the path, and your progress stays safe.

Task IDs are positional (for example `w3-learn2`). If you reorder tasks inside a week, the ticks you've already made follow the position, not the text.

## Project layout

```
index.html              page shell
css/                    themes, layout, effects (seal, lightning, cracks, the dusk scene)
js/engine/              pure game logic, no DOM (tested)
js/ui/                  DOM helpers, components, the avatar and one module per view
js/store.js             localStorage, export, import and pre-sync backups
js/sync.js              optional Firebase sync controller (dynamically loaded on opt-in)
firestore.rules         Firestore security rules (per-user read/write)
data/roadmap.json       generated content
tools/                  generator, game-layer config and scroll extras
tests/                  node:test unit tests
```

## Accessibility

- Every control has a label and works with the keyboard.
- Focus stays in place when something is saved.
- Status changes are announced to screen readers.
- Text meets 4.5:1 contrast in all four themes.
- In Blossom dusk, every piece of text sits on an opaque plum surface, never directly on the sunset gradient. Its text colours measure at least 8.4:1, on phones and desktops alike.
- Charts have text or table equivalents.
- With `prefers-reduced-motion`, there are no animations or flashes, and Blossom dusk's falling petals stop and rest in place. Without it, the lightning still stays below 3 flashes per second.
- In Windows high-contrast mode (`forced-colors`), the dusk scene is hidden.

## Privacy

It runs only on localhost. There are no analytics or tracking, and no keys or tokens are stored in the repository. Data leaves your machine **only when optional cloud sync is turned on** (using your own Firebase project and credentials stored only in your browser's `localStorage`). The allies list stores reviewer names only in your saves and backups.

---

Built with AI assistance (Claude Code). Every commit is reviewed by the repo owner.
