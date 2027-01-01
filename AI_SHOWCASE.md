# The agent does not grade itself

How *Next in Line* was made with Claude Code and JetBrains WebStorm.

## Who did what

| | |
|---|---|
| **Asish Kumar** | Chose the category and the idea from three, chose WebStorm, directs the work and enters it |
| **Claude Code** | Wrote the rules, the relay, the three screens, the sound, the tests and the film |
| **WebStorm** | Holds the project, inspects every file, and starts every part from a run configuration |

## WebStorm as the second reader

A coding agent is good at writing code that passes its own tests. It is less good at seeing what it left behind. So WebStorm's inspections read the whole project, and the agent has to answer each finding.

`npm run inspect` starts WebStorm without a window, runs the [project's inspection profile](.idea/inspectionProfiles/Project_Default.xml) over everything and fails if anything is found.

The first run found 66 things. All tests were passing at the time. It now finds none.

| WebStorm said | What it turned out to be | What changed |
|---|---|---|
| Three message types are never used | The messages between phone, relay and big screen were written down as types, but nothing held the code to them | The connection now carries its message types at both ends, so a wrong message no longer compiles |
| A property, a method and a function are never used | Leftovers from earlier versions, and a "leave" message no phone ever sent | Removed from both ends |
| A private member is not accessible | The test robot was reaching inside the camera to aim | The camera has a proper way to ask where something is on screen |
| A custom property cannot be resolved | A badge had no colour until the script gave it one | It starts with one |
| Nine fields can be read-only | They were never meant to change | Locked |
| An attribute is not allowed here | The reload ring used an attribute the page format does not list | Drawn without it |

24 of the 66 were noise. Three inspections are switched off for that, each with its reason next to it in the profile: class names written by TypeScript, plain HTTP on a booth's own Wi-Fi, and British spelling. The few lines WebStorm cannot follow carry a comment that says why.

## Run configurations

![WebStorm with the connection file open, no problems found, and the run menu loaded](docs/webstorm.jpg)

Open the folder in WebStorm and the run menu holds every part, saved in [`.run`](.run): **Booth**, **Dev**, **Rules and relay tests**, **Booth with the internet cut off**, **Balance** and **Inspect**. The agent and the person start the same things the same way.

## The rest of the loop

**Rules before pictures.** The game runs without a screen, so the agent could play thousands of rounds with bots before drawing anything. That is how it found that two runners can never beat even a beginner, and why bots fill the hall to eight.

**Play it, don't read it.** `npm run e2e` opens a booth in real browsers, joins with two phones, cuts the internet off, plays until somebody wins, reloads the laptop in the middle of the day and then plays 40 rounds watching memory. That last part caught pieces of the hall piling up.

**Look at it.** Every screen was photographed and looked at, at booth, laptop and phone sizes. That is how we saw that the card covered the person it was calling.

## What did not work

- The agent cannot click through a desktop app, so a person had to activate WebStorm.
- WebStorm's command remembered files it had read before, so a fixed line was still reported. Each check now starts with an empty memory.
- WebStorm runs one copy at a time. `npm run inspect` needs the editor closed.
- Bots are not people. They set the balance; a real line still has to confirm it.
