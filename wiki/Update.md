# Update

## Standard Update

```bash
cd ~/MagicMirror/modules/MMM-Webuntis
node -v
git pull
npm ci --omit=dev
```

## When `git pull` Fails

If your local checkout diverged and you do not need local changes, reset after backing up anything important:

```bash
cd ~/MagicMirror/modules/MMM-Webuntis
git fetch origin
git reset --hard origin/main
npm ci --omit=dev
```

If you do have local changes you want to keep, resolve them before resetting.

## After Updating

Check these points:

- your Node version is still `>=22.22.2 <23` or `>=24`
- your MagicMirror config still matches the current options
- QR or account credentials still work

If the module starts but shows no data, continue with [Troubleshooting](Troubleshooting).

## Switching From `master` to `main`

The default branch is now called `main`. If you installed the module before the rename, your copy
still follows `master`. It keeps getting updates for now, but the module shows a hint on the mirror
until you switch once:

```bash
cd ~/MagicMirror/modules/MMM-Webuntis
git remote set-branches origin main
git fetch origin
git switch main
```

Restart MagicMirror afterwards.
