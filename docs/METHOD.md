# How it was built

Asish Kumar chose the category and the idea, and directed the work. Claude Code wrote the code, the art and the film. JetBrains WebStorm holds the project and inspects it.

## The idea

The brief says twice that a booth game should suit people waiting in line. Most booth games ignore the line: one person plays, twenty look at their phones. Here the line is the other team.

Three ideas were on the table: this one, a two-person callout trainer, and a tool for reading an opponent's sniper. This one was picked because every person who arrives makes the game better.

Close relatives, read before starting: Pack Attack (a headset player against phone players), RUKH Booth (a queue held on phones), Busy Cat (stop before you are seen), and the playground game statues.

## The order

1. **Rules with no screen.** The whole game is plain TypeScript that runs without a browser: same seed, same round. Bots played thousands of rounds before anything was drawn.
2. **The relay.** One room class, used twice: by the booth server on a laptop, and by a Cloudflare Durable Object online.
3. **The screens.** Big screen, phone, second screen. Every picture, sound and animation is made in code. The only file brought in is the typeface, Archivo.
4. **Breaking it.** A test plays a booth with real browsers while the internet is cut off.

## What testing changed

| Found | Changed |
|---|---|
| Against two runners, even a beginner bot held the spot for the full 60 seconds | Bots fill the hall to eight |
| An average bot held 60 seconds against 12 runners and 18 against 24 | Running speed, reload and recovery change with the size of the line; a search over the bots picked the values |
| After 40 rounds the hall's old pieces piled up in memory | Each of the four halls is built once and kept |
| Phones on a booth network have no HTTPS, and a browser function the game used needs it | Replaced, and tested over plain HTTP on a local address |
| The name of the person called next could run off the card | Names are measured and sized to fit, checked in Hindi too |
| A laptop reload at a booth would lose the line | The line lives in the relay; a reload keeps every name |

## How a booth stays up

- The laptop is the server. Phones need only its Wi-Fi.
- A phone that loses the network returns as the same person.
- If nobody takes the spot, the cannon guards itself and the line keeps playing.
- Scores are saved to a file on the laptop as they happen.
