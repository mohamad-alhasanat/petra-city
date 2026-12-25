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
  - **Payout details** (C4, 2026-12-01): the local API makes its own `PAYOUT_KEY` once, in `apps/api/.data/payout-key` (git-ignored), unless `apps/api/.env` sets one; tests use a fixed test key. Deleting that file makes the saved local payout details unreadable (enter them again).
  - **Google sign-in** (M1.4, 2026-12-02): the local API checks Google's tokens only with `GOOGLE_CLIENT_IDS` in `apps/api/.env` or the environment (the Web client ID of Petra City's Google Cloud project, the same as `extra.googleWebClientId` in `apps/mobile/app.json`; not a secret). Without it, "Continue with Google" answers `google_unavailable` and `/api/health` shows `"google": "not_configured"`. The tests sign their own tokens and never reach Google.
  - **Bookings** (C2.1, 2026-11-10): the local API switches booking on (`BOOKINGS_OPEN=false` in `apps/api/.env` turns it off), so test bookings can be made on the test phone; the live API keeps it off for everyone but the accounts in `BOOKING_TESTERS` (Q109, Q153 A).
  - **Paying in the sandbox** (Part 6, 2026-11-17): "Pay" opens the sandbox's page (`http://localhost:3000/api/pay/sandbox/…`) in the phone's browser, with Pay (test), The payment fails (test) and Cancel. Its "Back to Petra City" opens `petracity://pay/<booking>`; the app also looks again when it comes back to the front. On the Android test phone, Chrome first shows its own first-run screen (Google's Terms of Service), which is Mohamad's to accept or not; until then the page can be opened in Chrome on this computer and the result is seen on the phone. Receipts and other emails are printed in the API's terminal.
  - **Seeing what the local dashboard publishes on the phone** (2026-11-09): also set `EXPO_PUBLIC_MANIFEST_URL` to the local content list, for example `http://192.168.1.178:3000/content/manifest.json`. Without it the app reads the live content, so a listing published in the local dashboard does not appear. Start the app again without it to go back to the live content (the phone downloads the live files again).
- **Dashboard:** `pnpm --filter @petra-city/dashboard dev`.
- **App:** `pnpm --filter @petra-city/mobile start`, then open it in the **development build** on the phone (same Wi-Fi). Expo Go no longer works: the MapLibre map needs native code.
  - The development build already on Mohamad's phone (profile `development`, 2026-11-05) works with either Windows user. Since 2026-11-06 the app also has `expo-localization` (left to right only): that build runs the new code, and lays out left to right from its second launch; a new build does it from the first.
  - A new one is needed only when a native module or `app.json` changes: `eas build --profile development --platform android`.
  - **Continue with Google** (M1.4): shown only on Android, in a build that has the native module `react-native-nitro-google-signin` (made after M1.4; older builds show the email form only), with the Web client ID in `app.json` → `extra.googleWebClientId` or `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Google's sheet lists the Google accounts on the phone (on the emulator, Mohamad adds one himself), and Google answers only builds whose package and signing certificate (SHA-1) are listed in the project's Android OAuth client.
    - **The Google Cloud project** (made 2026-12-02 in Mohamad's Chrome): `petra-city` ("Petra City"), owned by Mohamad's own Google account, whose email is the user support email (Q276 B). Google Auth Platform: app name Petra City, External, no logo (a logo would need Google's verification), the `/legal/privacy/` and `/legal/terms/` links on `petracity.siqexperiance.com`, authorized domain `siqexperiance.com`. Clients: **Petra City web (app and server)** (Web application, no origins or redirects; its ID is `extra.googleWebClientId` in `app.json` and `GOOGLE_CLIENT_IDS` on the server; its client secret is never used) and **Petra City Android (Expo signing key)** (package `com.siqexperiance.petracity`, SHA-1 `B2:C8:ED:DD:D9:75:29:3B:91:62:B0:1B:CC:F1:E4:E1:CF:6B:13:E0`: the key Expo made on 2026-11-05 and signs every EAS build with, read from the APK's v2 signature). Builds from Google Play are signed with Play's own key: its SHA-1 (Play Console → App signing) needs a second Android client before the store release.
    - **Publishing status: Testing.** Only the test users can sign in (Mohamad's own Google account, added 2026-12-02; up to 100). "Publish app" (anyone with a Google account) waits for a home page link on Branding, and is Mohamad's step before visitors use it.
  - **Scanning booking codes** (C2.2, Q117): the app has the camera (`expo-camera`, its permission words in `app.json`). The development build of 2026-11-11 (EAS, profile `development`, Android, from `main` at f2a22f0; on the EAS project's Builds page) has it; builds made before it show no Scan button, and typing the code works there. Install it on the phone from that page to scan.
  - **The camera on the Android test phone (emulator):** start it with `-camera-back virtualscene -gpu host` to see a virtual room through the camera (with the software graphics, `-gpu swiftshader_indirect`, the picture stays black). `adb emu virtualscene-image wall|table <png>` puts a picture on a poster in that room, but turning the view to it needs the emulator's window, so a real QR code is read on a phone.

- **The preview app on Mohamad's phone** (Mohamad, 2026-12-12: "always open, without the IP address"): a build with its code inside (profile `preview`, an APK), so it opens like a normal app, anywhere, without this PC or Metro. It reads the **live** API and content, so it shows what is deployed. New versions of the code reach it through **EAS Update** (`expo-updates`, channel `preview`), free at our size.
  - Installed once from the build's page on Expo; it replaces the development build on the phone (same package, same signing key, so the sign-in and the phone's data stay).
  - After each deploy, the active account sends the update from a **fresh clone of `main`** (never the working clone: Metro's local settings such as `EXPO_PUBLIC_API_URL` would be built into the update): in its `apps/mobile`, `eas update --channel preview --environment preview --platform android --message "<what changed>"` (the preview app is Android only; run without prompts, eas-cli 27 needs `--environment`, and the EAS preview environment holds no variables, 2026-12-25). On the phone: open the app (it downloads the update in the background), close it fully, open it again.
  - An update carries only JavaScript and images. A change to native code (a new native package, or `app.json` plugins, permissions or native settings) needs a new build: first raise `expo.version` in `app.json` (the runtime version follows it, `runtimeVersion.policy: appVersion`), so phones with the old build never get an update they cannot run. Then `eas build --profile preview --platform android`, from a fresh clone of `main`.
  - Offline, the app opens with what it has: `fallbackToCacheTimeout: 0`, it never waits for Expo's server.
  - The app asks Expo's update service (`u.expo.dev`) for new versions when it opens, sending its platform, runtime version, channel and a random install ID. Before the store release: decide whether store builds also get updates this way (the Privacy Policy then names Expo), or turn updates off for them (Phase 6).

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

## 8. Claude Code on either account (2026-11-27)
Claude Code keeps its notes per Windows user, so a session on the other account doesn't know what the last one learned. These are Mohamad's standing instructions and the testing know-how both sessions follow.

**How a part goes** (Stage F): questions → a canvas of the screens (a Design artifact) → a short plan opening with a one-screen "READ THIS FIRST" → Mohamad's "approved" → a branch and a pull request → try-outs on the Android test emulator and in local Chrome → tick `docs/PHASES.md` → wait for "merge" → deploy only on "deploy", from the active account.
- Questions: numbered (the next number read from `origin/main`), each with lettered choices and the recommended one marked; he answers like "Q230,A Q231,B". Ask every unclear point instead of guessing; a question he skips goes on the canvas with the recommended choice, marked as such.
- "Do what you see right" (2026-11-24): when he says it, act on your own recommendations. Never put a deploy or cron question in a question dialog: ask those in plain words.
- Every test run (`pnpm test`, `typecheck`, `lint`, `format:check`) and every try-out (emulator, Chrome) runs in a subagent (2026-11-25); the main session builds and fixes. Give the subagent the rules below in its prompt, and ask it to report failures with exact words and screenshot paths.
- After a test, stop what was started (API, Metro, Vite, the emulator) and their leftover node children (stopping a background task leaves them). If Windows stops processes for low memory, say so and restart them only when he says "restart".
- Waiting for his clear yes: the daily cron line `documents-check.cjs` (`docs/HOSTING.md`).

**Local test accounts.** Their logins are only in `apps/api/.data/local-test-login.txt` (git-ignored, one per Windows user; lines `Label: email / password`). Never print that file or any part of it: not masked, not its length or shape. Scripts read it and print nothing secret. Use the logins only on the local API, dashboard and emulator.
- A fresh local database (the second user's has none of the main user's test data): the API prints a setup code, `POST /api/auth/setup` makes the dashboard owner; a phone account is `POST /api/account/signup`, then `/api/account/verify` with the code printed in the API's terminal; a provider applies with `POST /api/account/provider` and the owner approves with `POST /api/providers/:id/approve` and its `submitted_at` (shapes in `apps/api/src/testing/bookings.ts`). A script makes them and writes the logins file, printing nothing.
- Owner actions without Chrome: `POST /api/auth/login`, then for example `POST /api/content/places/<id>/publish` with the record's `revision`, both with the header `origin: http://localhost:3000` (the API refuses other origins).

**The Android test emulator** (`D:\Android`, shared by both users; only one can run it at a time):
- `JAVA_HOME=D:\Android\jdk\jdk-17.0.21.0.2+1`, `ANDROID_HOME=D:\Android\Sdk`, `ANDROID_AVD_HOME=D:\Android\avd`; start `emulator -avd petra-test -no-window -no-audio -no-boot-anim -no-snapshot -gpu host -memory 1536` and wait for `adb shell getprop sys.boot_completed` = 1. Its development build (`D:\Android\downloads\apk-f2a22f0\`) runs new code while no native module changes.
- Metro, in `apps/mobile`: `CI=1 EXPO_PUBLIC_API_URL=http://localhost:3000/api EXPO_PUBLIC_MANIFEST_URL=http://localhost:3000/content/manifest.json npx expo start --port 8082 --dev-client`; then `adb reverse tcp:8082 tcp:8082`, `adb reverse tcp:3000 tcp:3000`, and open `exp+petra-city://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8082`. Metro in CI mode never reloads: restart it after each change. Never point the emulator at the live API.
- Tap by text: `uiautomator dump` (Git Bash needs `MSYS_NO_PATHCONV=1`), never while a password is on screen. Sign in with a script that types from the logins file (`adb shell input text`). The development build's Tools gear (bottom-left) opens the developer menu: drag it away. New content shows after `adb shell am force-stop com.siqexperiance.petracity` and opening the link again. A Back on Change listing leaves without saving.
- The emulator's Chrome asks to accept Google's terms: never accept. Pay the sandbox with a script instead (sign in with `POST /api/account/signin`, `POST /api/account/bookings/<id>/pay`, post `outcome=paid` to its page with `origin: http://localhost:3000`), then open `petracity://pay/<id>` on the emulator.
- Dark theme: `adb shell cmd uimode night yes`; set it back to `no` afterwards (the emulator keeps it). Stop it with `adb emu kill`.

**Local Chrome** (the dashboard at `http://localhost:5173/admin/`): sign in by pasting (a script copies the email, then the password, from the logins file into `clip.exe`; clear the clipboard after). Check 390 px with an injected 390 px iframe of the same page rather than resizing his window. Guide screenshots: a Chrome screenshot turned into WebP with ffmpeg (`-c:v libwebp -quality 82`) in `apps/dashboard/public/guide/<name>.webp`.

**Small things:** new app screens need Expo's typed routes regenerated before `pnpm typecheck` (`regenerateDeclarations` from `@expo/router-server/build/typed-routes`, resolved from `expo-router`'s folder, with `EXPO_ROUTER_APP_ROOT` set to `apps/mobile/app`). In Git Bash, write scripts to files instead of inline commands with quotes or backticks: the shell eats them.

## Files that exist only in the main user's folder
These are git-ignored, so a new clone does not have them:
- `images/drafts/` (about 200 MB): the raw Gemini originals of the 28 approved images. Needed only to re-export an approved image; copy it through `C:\Users\Public` if so.
- `apps/api/.data/`: the main user's local test database.
- `SIQ Design System.zip`: already extracted in `brand/siq/source/`.
- `apps/api/.env` and `~/.ssh/petra_city_ed25519`: never copied.
