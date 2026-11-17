# Developer setup

How to work on Petra City from a new computer or a new Windows user. The rules for two accounts working on the repo are in `CLAUDE.md` → Two accounts.

## Who works where (Mohamad, 2026-11-06)
- **Main account:** GitHub `mohamad-alhasanat` (repo owner), Windows user `moham`, clone in `C:\Users\moham\Desktop\Projects\Claude\Petra app`. It pushes over SSH with the deploy key `~/.ssh/petra_city_ed25519` (set as `core.sshCommand` in that clone).
- **Second account:** a collaborator on the repo, in a second Windows user on the same PC, with its own clone. It pushes over HTTPS as itself.
- Each Windows user has its own home folder. These are **per user** and must be set up in each one: pnpm, eas-cli, the GitHub sign-in, git name and email, the Android SDK, the pmtiles tool, the Chrome profile (Claude in Chrome and site sign-ins), and Claude Code's own notes.
- Both users share the PC's network ports. If the other user left a dev server running (Metro 8081, the API, Vite), stop it or start yours on another port.

## 1. Tools (once per Windows user)
1. Check that `node -v` shows 26.x and `git --version` works. Node is installed for all users in `C:\Program Files\nodejs`; install what is missing.
2. pnpm (Node 26 ships without corepack): `npm install -g pnpm@12.16.1`
   - npm puts it in `%APPDATA%\npm`, which may not be on this user's PATH ("pnpm is not recognized"). Add it once, then open a new terminal (seen in the second user, 2026-11-06):
     `[Environment]::SetEnvironmentVariable('Path', [Environment]::GetEnvironmentVariable('Path','User') + ";$env:APPDATA\npm", 'User')`
   - Programs installed while terminals are open (pnpm, the GitHub CLI) are only found in terminals opened afterwards.
3. GitHub CLI: `winget install GitHub.cli`, then `gh auth login` (GitHub.com → HTTPS → sign in in the browser **as the second account**), then `gh auth setup-git`.
4. `git config --global core.longpaths true` (some paths under `node_modules` are longer than Windows allows by default).
5. Claude Code, signed in.
6. Only when needed:
   - **EAS CLI** (app builds): `npm install -g eas-cli` (25.3.0 or newer, see `apps/mobile/eas.json`). Sign-in: section 4.
   - **pmtiles tool** (only for `pnpm map:build`): the Windows release of github.com/protomaps/go-pmtiles, unzipped to `%LOCALAPPDATA%\petra-city\tools\go-pmtiles\`, or set `PMTILES_BIN`.
   - **Claude in Chrome** (cPanel, Cloudflare, Gemini, Expo, testing): install the extension in this user's Chrome. Mohamad signs in to each site in that profile himself.
   - **Android SDK** (`adb`): not needed to run the app; development builds are made in the cloud by EAS.

## 2. Clone (once)
Use a folder of this Windows user. Never work in the other user's clone: two sessions in one folder overwrite each other's files.

```
gh repo clone mohamad-alhasanat/petra-city "Petra app"
cd "Petra app"
git config user.name "<name>"
git config user.email "<the second account's email, or its GitHub no-reply address>"
git branch deploy origin/deploy
pnpm install
pnpm test
pnpm typecheck
```

`git branch deploy origin/deploy` matters: without it, `pnpm deploy:prepare` starts a new, unrelated `deploy` branch that GitHub refuses.

## 3. Run
- **API:** `pnpm --filter @petra-city/api dev`. Without MySQL settings in `apps/api/.env` it uses a local SQLite file in `apps/api/.data/` and prints a setup code for the first dashboard user. No secret is needed. Each Windows user has its own local database: content entered in one is not in the other.
  - It restarts when a file in `apps/api/src` or `packages/shared/src` changes, never for `node_modules`: a fresh `pnpm install` once restarted it while it was creating the database, which left the local database locked (2026-11-07). A lock left by a run that stopped while migrating is freed at the next start; if migrating then fails, the database was left half changed: move `apps/api/.data/dev.sqlite` aside and start again.
  - Visitor account emails (sign-up and password codes) are printed in this terminal, not sent.
  - **Trying accounts on the phone against this API** (step M1.3): start the API, then the app with its address, for example `$env:EXPO_PUBLIC_API_URL="http://192.168.1.178:3000/api"; pnpm --filter @petra-city/mobile start` (the PC's own address on the Wi-Fi, from `ipconfig`). The first time, let Windows allow Node.js on private networks. The codes appear in the API's terminal. Without `EXPO_PUBLIC_API_URL` the app uses the live API.
  - **Bookings** (C2.1, 2026-11-10): the local API switches booking on (`BOOKINGS_OPEN=false` in `apps/api/.env` turns it off), so test bookings can be made on the test phone; the live API keeps it off for everyone but the accounts in `BOOKING_TESTERS` (Q109, Q153 A).
  - **Paying in the sandbox** (Part 6, 2026-11-17): "Pay" opens the sandbox's page (`http://localhost:3000/api/pay/sandbox/…`) in the phone's browser, with Pay (test), The payment fails (test) and Cancel. Its "Back to Petra City" opens `petracity://pay/<booking>`; the app also looks again when it comes back to the front. On the Android test phone, Chrome first shows its own first-run screen (Google's Terms of Service), which is Mohamad's to accept or not; until then the page can be opened in Chrome on this computer and the result is seen on the phone. Receipts and other emails are printed in the API's terminal.
  - **Seeing what the local dashboard publishes on the phone** (2026-11-09): also set `EXPO_PUBLIC_MANIFEST_URL` to the local content list, for example `http://192.168.1.178:3000/content/manifest.json`. Without it the app reads the live content, so a listing published in the local dashboard does not appear. Start the app again without it to go back to the live content (the phone downloads the live files again).
- **Dashboard:** `pnpm --filter @petra-city/dashboard dev`.
- **App:** `pnpm --filter @petra-city/mobile start`, then open it in the **development build** on the phone (same Wi-Fi). Expo Go no longer works: the MapLibre map needs native code.
  - The development build already on Mohamad's phone (profile `development`, 2026-11-05) works with either Windows user. Since 2026-11-06 the app also has `expo-localization` (left to right only): that build runs the new code, and lays out left to right from its second launch; a new build does it from the first.
  - A new one is needed only when a native module or `app.json` changes: `eas build --profile development --platform android`.
  - **Scanning booking codes** (C2.2, Q117): the app has the camera (`expo-camera`, its permission words in `app.json`). The development build of 2026-11-11 (EAS, profile `development`, Android, from `main` at f2a22f0; on the EAS project's Builds page) has it; builds made before it show no Scan button, and typing the code works there. Install it on the phone from that page to scan.
  - **The camera on the Android test phone (emulator):** start it with `-camera-back virtualscene -gpu host` to see a virtual room through the camera (with the software graphics, `-gpu swiftshader_indirect`, the picture stays black). `adb emu virtualscene-image wall|table <png>` puts a picture on a poster in that room, but turning the view to it needs the emulator's window, so a real QR code is read on a phone.

## 4. Sign in to Expo (EAS)
Expo project: `@mohamadriyad/petra-city` (ID in `apps/mobile/app.json`). The Android signing key is kept by Expo.

`eas login --browser` fails from Claude Code (it needs an interactive terminal). Use the **device flow**:
1. `eas login --device --non-interactive` prints a link and a request ID.
2. Mohamad opens the link in a browser that is signed in to expo.dev (or types the code on the page that asks for it), clicks **Approve**, and sends back the number shown.
   - Second account (2026-11-07): eas-cli 27.5.0 installed with `npm install -g eas-cli`, signed in as `mohamadriyad` this way.
3. `eas login --device --non-interactive --resume <id> --match <number>`

The code expires within a few minutes: resume as soon as the number arrives. `expired_token` means start again.

## 5. Daily git flow (second account)
```
git switch main
git pull --ff-only
git switch -c feat/<short-name>
```
- Work and commit each task as usual (Conventional Commits, files staged by name).
- Before opening the pull request: `git fetch`, then `git rebase origin/main`, then `git push -u origin feat/<short-name>`, then `gh pr create --fill`.
- After a later rebase, push with `git push --force-with-lease`, only on your own task branch, never on `main` or `deploy`.
- Open every pull request against `main`, not on top of another task's branch: merging the first with `--delete-branch` closes the one stacked on it (seen 2026-11-06: #2 closed, reopened as #3). If a task needs an unmerged one, wait for that merge, or say so in the pull request.
- When Mohamad says "merge" (or merges it on GitHub himself): `gh pr merge --merge --delete-branch`, then `git switch main` and `git pull --ff-only`.

## 6. Deploying (the active account only, see `CLAUDE.md`)
1. Every task is merged; on `main`, `git pull --ff-only`.
2. `git fetch origin`, then bring the local `deploy` branch up to date with `origin/deploy`, so its new commit follows the last deploy:
   - if `.deploy/` exists: `git -C .deploy merge --ff-only origin/deploy`;
   - otherwise: `git branch -f deploy origin/deploy`.
3. `pnpm deploy:prepare`
4. Push: the main account runs `git push origin main deploy`; the second account runs `git push origin deploy` (its `main` is already on GitHub through the merged pull requests).
5. The cPanel step in `docs/HOSTING.md` → Deploying, then check `/api/health`.

## 7. Overpass (`pnpm paths:build`)
No single Overpass server is reliable from this PC. `scripts/paths/build.ts` sends a User-Agent and tries several servers in turn with waits; `--input <file>` rebuilds from a saved response.
- 2026-11-02: overpass-api.de returned 406 without a User-Agent, then 502 "at capacity"; overpass.private.coffee gave an empty response; maps.mail.ru worked.
- 2026-11-05: a `poly:` query on the district timed out (504). Query by bounding box and clip to the boundary locally. overpass-api.de answered in 27 s after first being at capacity.

## Files that exist only in the main user's folder
These are git-ignored, so a new clone does not have them:
- `images/drafts/` (about 200 MB): the raw Gemini originals of the 28 approved images. Needed only to re-export an approved image; copy it through `C:\Users\Public` if so.
- `apps/api/.data/`: the main user's local test database.
- `SIQ Design System.zip`: already extracted in `brand/siq/source/`.
- `apps/api/.env` and `~/.ssh/petra_city_ed25519`: never copied.
