# During the judging weeks

The free plan pauses the database after seven days in which nobody used it. A visit does not wake it again. Until you resume it, Surprise me, moods, search and the map work as usual, and the site says that notes are unavailable.

## Check it, twice a week

```sh
aws amplifygen3 app get --app third-plaza
```

Look for this line under `Backend`:

```
  Status:  READY
```

Then open the live address, press Surprise me, and open one note.

## If it says PAUSED

```sh
aws amplifygen3 backend resume --app third-plaza
```

This runs in the background. Run the first command again until it says `READY`. No data is lost. It is refused if the month's 100 BCU-hours (the database's allowance) are used up, or if there is more stored than the plan allows.

After only five quiet minutes the database is idle, not paused. It wakes by itself in a few seconds, and there is nothing to do.

## The other allowance

The plan has 5 vCPU-hours a month, and builds count. When they run out, the server stops making pages and new builds are refused. The count starts again on the first of the month. Only the console shows the exact number:
https://console.aws.amazon.com/amplifygen3/plan/usage

So do not deploy more than you need to while judges are looking. If it passes 4, stop deploying until the first.

Do not set up anything that visits the site by itself to keep it awake. That is artificial traffic.
