# During the judging weeks

The free plan pauses the database after seven days in which nobody used it. A visit does not wake it again. Until you resume it, Surprise me, moods, search and the map work as usual, and the site says that notes are unavailable.

## Check it, twice a week

```sh
node scripts/usage.ts
```

It prints whether the backend is `READY`, when it was last used, and how much of the month's allowances is gone. It only reads, and it says what to do when something is wrong.

Then open the live address, press Surprise me, and open one note.

## If it says PAUSED

```sh
aws amplifygen3 backend resume --app third-plaza
```

This runs in the background. Run `node scripts/usage.ts` again until it says `READY`. No data is lost. It is refused if the month's 100 BCU-hours (the database's allowance) are used up, or if there is more stored than the plan allows.

After only five quiet minutes the database is idle, not paused. It wakes by itself in a few seconds, and there is nothing to do.

## The other allowance

The plan has 5 vCPU-hours a month, and builds count. When they run out, the server stops making pages and new builds are refused. The count starts again on the first of the month. `node scripts/usage.ts` shows the server's share. Only the console adds the builds:
https://console.aws.amazon.com/amplifygen3/plan/usage

So do not deploy more than you need to while judges are looking. If it passes 4, stop deploying until the first.

Do not set up anything that visits the site by itself to keep it awake. That is artificial traffic.

## If a deploy breaks the live site

```sh
aws amplifygen3 deployment list -e production
aws amplifygen3 rollback --env production
```

The second command puts back the deployment before the one that is live. Nothing is built again, so it takes seconds and uses none of the allowance. We ran it on the preview on December 31, 2026: 2.1 seconds back and 1.6 seconds forward ([`docs/evidence/rollback-drill.txt`](evidence/rollback-drill.txt)). It does not undo a migration. The next deploy goes live over it, so fix the code before deploying again.
