# Team Competitions

Design of team tournaments in FenuaSmash, from creation to match day, on the model of the French interclubs (FFBaD). The rules themselves are in [`competition-rules.md`](competition-rules.md) ("Relay Scoring" and "Team Competitions"); the routes and fields are in [`contracts/openapi.yaml`](../contracts/openapi.yaml) (tag `Teams`, `x-status: planned`). This document explains how the pieces fit together and who does what.

## What Exists

| Where | What |
|---|---|
| Contract (`dev`, `web`) | Before this work: `CompetitionType` `TEAM` and `PlayMode` `RELAY` with `relayStep`, marked phase 2. |
| API (`origin/backend`, not merged into `dev` yet) | Team rules, teams with players and a `TEAM_MANAGER` account, ties created by hand, line-ups with organizer validation, tie matches created once both line-ups are validated, `Match.tieId`, `tieSlot`, `playersA`, `playersB`, `GET /ties/{id}/matches`. |
| Mobile | Reads `Match.tieId`, then `GET /ties/{id}/matches` to show the slot label (`MS1`, `XD`) and the players. No relay scoring. |
| Web | Individual tournaments only. |

The contract of the web branch takes the routes, schemas and names of `origin/backend` and extends them (all planned), so that both meet without renaming when the branches are merged, and the mobile app keeps working.

## Entities

```mermaid
flowchart LR
    T[Tournament<br/>team rules] --> E[Event<br/>division or series]
    E --> TM[Team<br/>club, strength, captain]
    TM --> R[Roster<br/>players]
    E --> D[Draw<br/>pools, bracket]
    D --> TI[Tie<br/>team A vs team B]
    TI --> L[Line-up<br/>one per team]
    TI --> M[Tie matches<br/>one per slot]
    L -->|published| M
```

| Entity | Contract | Role |
|---|---|---|
| Team rules | `TeamRules`, `saveTeamRules` | Team size, roster rule, tie composition, match order, courts, deadline, line-up rules, tie points, tie-breaks. Locked by the first published draw. |
| Team | `Team`, `createTeam`, `updateTeam` | The entry of a team event, in place of a registration: series, draws, ties and standings use its id. |
| Roster | `addTeamMember`, `removeTeamMember` | The players of a team. |
| Captain | `TeamCaptain`, `inviteCaptain`, role `TEAM_MANAGER` | Often a player of the team. An existing account gets access at once; otherwise an email with a link and a temporary password. Manages the roster and the line-ups of their teams. |
| Tie | `Tie`, created by `publishDraw` | Two teams (or their sources), round, pool or bracket position, number, start, courts, order, score and result. |
| Tie match | `Match` with `tieId`, `tieSlot`, `playersA`, `playersB`, `relayStart`, `relayTarget`; `TieMatch` | A normal match between the two teams, created with the tie. |
| Line-up | `Lineup`, `saveLineup`, `validateLineup`, `rejectLineup`, `reopenLineup`, `publishLineups` | Draft, sent, validated or rejected; published by the organizer. |

## Line-up Life Cycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT: captain saves
    DRAFT --> SUBMITTED: captain sends (checked)
    SUBMITTED --> SUBMITTED: captain changes and sends again, before the deadline
    SUBMITTED --> VALIDATED: organizer validates
    SUBMITTED --> REJECTED: organizer rejects, with a reason
    REJECTED --> SUBMITTED: captain sends again
    VALIDATED --> Published: organizer publishes both line-ups of the tie
```

After the deadline, the captain is locked out. If a line-up is missing or incomplete, the captain talks with the organizer, who either enters it or reopens it for the captain until a given time (`reopenLineup`). The organizer can change any line-up until the match concerned is called (in relay, until the tie starts).

## How the Team Flow Reuses the Individual One

| Step | Individual | Team |
|---|---|---|
| Creation | Competition type, format, scoring | Competition type "team", then the team rules |
| Events | Discipline × category | A division or a series of teams; the disciplines come from the tie composition |
| Entries | Registrations | Teams, with their roster |
| Ranking of entries | Ranking points in the discipline | Team strength, or the organizer's override |
| Series | Split the entries by ranking | Same screen and route, with teams |
| Draw | Pools, knockout, seeds, club separation, draft then published | Same screens and algorithm, with teams |
| Publishing the draw | Creates the matches | Creates the ties, each with its matches |
| Advancement | The winner fills the next match | The winner of a tie fills the next tie; the team standings fill "1st of pool A" |
| Schedule | Places matches | Places ties on one or more courts; numbers ties and their matches in schedule order |
| Control desk | Matches to play, drag and drop, busy and resting players, warm-up | Same, grouped by tie, with the tie score |
| Score entry | Games of a match | Games of a match, or the running score up to the step target (relay) |
| Tablets | The match of the court | The same, with the players of the published line-ups |
| Public pages, venue screen | Matches, pools, bracket | Ties and their score, line-ups once published, team standings and bracket |

## Decisions

Confirmed by the organizer side:

- Team size: 3 to 6 women and 3 to 6 men; the tie composition MS, WS, MD, WD, XD.
- Strength: per player, the average of their three rankings; per team, the average over its players; the organizer can override it.
- Roster: free, or only players of the team's club, by a team rule.
- Captain: can be a player of the team; with an account, access at once, otherwise an email with a link and a temporary password. Drafts and changes the line-up as often as needed, then sends it; the organizer validates or rejects it.
- The opponent's line-up stays hidden until the organizer publishes the line-ups of the tie.
- Missing or incomplete line-up: the captain talks with the organizer, who can reopen it for the captain for a while.
- Strength order: with two singles, singles 1 is the stronger of the two players; with two doubles or two mixed, the pair with more points (added up) is number 1.
- Forbidden combinations: anything the organizer sets, including the same discipline twice; the rules cannot change once the tournament's first draw is published.
- Matches at the same time: allowed or not, up to the number of courts; in relay, one at a time.
- Match order from rest times: the most rest for the player with the least, with a warning against the minimum rest.
- Scoring: the scoring rules of the tournament. In relay, the line-ups are entered before the tie and do not change; the organizer chooses "first to the target" or "win by 2 with a maximum" for the final target.
- Walkover of a match: 1 point to the other team; in relay, the other team gets the points of the step (e.g. 7–0).

Assumed, to confirm:

- The captain also manages the roster (as in `origin/backend`).
- Steps of a relay are "first to the step"; the 2-point lead and the cap only apply to the final target.
- A knockout tie that ends level goes to the games difference, then the points difference, then the organizer decides.
- Head-to-head between three or more teams uses only the ties between them.
- A team that forfeits a whole tie gets the forfeit tie points and stays in the standings.
- Ties are numbered in schedule order, and their matches too.
- Team events keep `Event.discipline` (the first slot of the composition), since the existing schema requires it; it is not used.

## Changes to the Backend Branch

| Area | `origin/backend` | Contract (planned) |
|---|---|---|
| Captain | The admin creates the `TEAM_MANAGER` account | The organizer names the captain (`inviteCaptain`, optionally a player of the roster); the account is created with a temporary password sent by email; `Team.captain` |
| Line-up | Saved = `SUBMITTED` | `DRAFT` with `submit: false`; `submit: true` (default) keeps today's behaviour |
| Opponent line-up | Visible after the deadline | Visible once the organizer publishes the line-ups (`publishLineups`) |
| Late line-up | — | `reopenLineup`, `Lineup.reopenedUntil` |
| Tie matches | Created when both line-ups are validated | Created with the tie; players placed by `publishLineups` |
| Ties | Created by hand, own start time | Created by `publishDraw` (round, pool, bracket position, sources, number), placed by the schedule; `createTie` stays for ties out of a draw |
| Team rules | Size, minimum women and men, slots, matches per player, strength order, deadline | Also maximum women and men, roster rule, genders, forbidden combinations, match order, matches at the same time, courts per tie, tie points, tie-breaks, `locked` |
| Team | Name, club, manager, players, issues | Also captain, strength, strength override |
| Tie result | `pointsA`, `pointsB` (matches won) | Also the running score in relay, status, winner, outcome, matches, games and points won, `forfeitTie`, `decideTie`, `setTieOrder` |
| Standings | Individual rows | Team rows with ties drawn, tie points, matches won and lost |
| Relay | — | `Match.relayStart`, `Match.relayTarget`, a relay match finished with its running score |

## What the Mobile App Needs

- Nothing for match points: a tie match is a normal match, and the tablet already shows its label and players. The players are empty until the line-ups are published.
- Relay: start the match at `relayStart`, show `relayTarget`, end the match as soon as a team reaches it (2-point lead and cap only on the last match, when the tournament uses them), and send the running score as the single game.

## Web Plan

1. Design and questions.
2. Contract and rules.
3. Creation and settings, MSW handlers, a demo team tournament.
4. Teams: rosters, strength and override, captain invitation.
5. Series and draws of teams; publishing creates the ties.
6. Line-ups: captain screen and organizer screen.
7. Schedule and match order.
8. Match day and results.
