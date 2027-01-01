# Next in Line

**The booth game where you win by cutting the line.**

Stand in the line, scan the code, sneak up the hall on your phone. The person at the laptop fires T-shirts to send you back. Unhook the last belt and you play next.

![Maya, on a phone, gets past the last belt while the person at the laptop aims elsewhere](docs/play.jpg)

**Play it:** https://next-in-line.officialasishkumar.workers.dev

Click **Stop the line** to hold the spot, or hold **Space** to cut it. Your own phone can join with the code on screen. Bots fill the hall when you are alone.

![Three phones: waiting, running, and called up to play](docs/phones.jpg)

## Run a booth

Needs [Node](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/officialasishkumar/next-in-line.git
cd next-in-line
npm install
npm run booth
```

Open `http://localhost:4321` on the laptop. Phones join on the same Wi-Fi: a small router or the laptop's own hotspot is enough, and neither needs internet.

| Key | |
|---|---|
| `H` | Staff panel, with your own words for the belts |
| `B` | Second screen: the day's board |
| `N` | Skip |
| `E` | Export the scores |
| `Shift` `R` | Clear the day |
| `F` `M` | Full screen, sound |

![The second screen with the day's longest holds and best line cutters](docs/board.jpg)

In **JetBrains WebStorm**, open the folder and pick **Booth** in the run menu. `npm run inspect` runs WebStorm's inspections over the whole project.

## How a round goes

1. Three belts stand between the line and the spot. Hold your thumb down to run. Let go to duck.
2. The cannon holds one shirt. Every shot leaves it empty for half a second, and that is when everyone goes.
3. A hit sends one runner to the back of the hall. Each runner who gets through unhooks a belt.
4. Whoever takes the last belt is called up, gets a photo on their phone, and holds the spot next. Hold for 60 seconds and you have beaten the whole line.

Road cases stop shirts. Cardboard falls over. Catering carts move. In the last hall the lights go out, and the one at the laptop sees only where they point.

The longer you have waited, the faster you run, up to 30%.

**What it trains:** peeking when the other side is reloading, moving between cover, and choosing which target matters first. The scorecard shows your hit rate.

## What was measured

| What | Result | How |
|---|---|---|
| How long a bot holds the spot against 8, median by hall | new 17 to 19 s, average 34 to 39 s, good 37 to 51 s | `npm run balance` |
| 30 phones joined, 24 in the hall, 1920×1080 | 60 frames a second, 24 dropped connections all came back | `node tools/crowd.mjs` |
| Thumb to screen, on the laptop itself | 0.4 ms | `node tools/ping.mjs` |
| Thumb to screen, online from Bengaluru | 123 ms | `node tools/ping.mjs <address>` |
| 40 rounds in a row | no growth in memory used for graphics | `npm run e2e` |
| A whole round with the internet cut off | passes | `npm run e2e` |
| WebStorm inspections | 66 findings at first, now 0 | `npm run inspect` |

Measured on a MacBook on 1 January 2027.

## Limits

- The balance comes from bots. No crowd of real people has played it yet.
- Phones were tested in Chrome's phone mode, not on a shelf of real handsets.
- Online, each press takes a trip to the nearest server. At a booth it does not.

## More

[How it was built](docs/METHOD.md) · [The AI workflow](AI_SHOWCASE.md) · MIT licence

An entry for Cloud9 × JetBrains, Sky's the Limit 2026. Not made or endorsed by either.
