# Competition Rules

How a FenuaSmash tournament works: the rules set by the organizer, the events, players and registrations, the import of the current registration form, and the draw. This document explains **what** the application does and **why**; [`contracts/openapi.yaml`](../contracts/openapi.yaml) describes **how**, field by field.

## Summary

- **Format and scoring rules belong to the tournament**, not to each event: all the events of a tournament follow the same rules.
- **Events are created before registrations open**: a player always registers in an event that exists. Only their pool structure is set afterwards, based on the number of entries.
- **In the MVP, registrations are imported** from the registration form export (CSV or Excel), and the organizer can add or correct them by hand. Player accounts with online registration come in phase 3.

## Tournament Lifecycle

```mermaid
flowchart LR
    R["1. Rules<br/>format, scoring,<br/>disciplines"] --> E["2. Events<br/>discipline × category,<br/>planned day, max entries"]
    E --> I["3. Registrations<br/>in an event,<br/>with an eligible partner"]
    I --> M["4. Matches<br/>pools, draw,<br/>scores"]
```

Tournament rules are locked once an event has started; the structure of an event is locked once its draw is done.

## Tournament Rules

The organizer sets these rules once, when creating the tournament. They can be changed until an event starts.

| Group | Content | Example |
|---|---|---|
| General | Name, dates, minimum rest between two matches of the same player, number of courts | Papeete Open, Nov 14–15, 20 min, 6 courts |
| Competition type | Individual (singles and doubles) or team | Individual |
| Disciplines offered | Among men's singles (MS), women's singles (WS), men's doubles (MD), women's doubles (WD), mixed doubles (XD) and open doubles (OD) | MS, WS, XD |
| Event format | Single elimination, pools then knockout, or single pool | Pools then knockout |
| Play mode | Games (sets), or relay with steps | Games |
| Forbidden combinations | Optional: disciplines a player cannot enter together | No singles and mixed doubles |

**Open doubles** (OD): a doubles event where pairs are free (two men, two women or a mixed pair play each other). Some competitions use it instead of separate MD, WD and XD events.

**Single pool**: everyone plays everyone in the pool. In team competitions this is called a *ronde à l'italienne* (round robin): each team plays all the other teams of its pool.

**Courts** are numbered from 1 to the number of courts, with no free names, so they are displayed as "Court 3" in every language. Only the last court can be removed; a broken court is disabled instead, and then receives no new match.

### Scoring in Games

| Setting | Values | Examples |
|---|---|---|
| Games to win | 1 to 3 | 2 (best of 3) |
| Points per game | 1 to 50 | 21, 15, 11 |
| End of a game | Win by 2 points, or first to the score | Win by 2 |
| Cap (only when winning by 2) | Points per game to 50 | 30 |

The official rules are the default: best of 3 games to 21 points, win by 2, capped at 30.

### Relay Scoring (Phase 2)

Used by team tournaments (*rondes à l'italienne*): the matches of a tie take turns on one running score. At each step, the match stops and the next one resumes at the score reached.

| Setting | Example |
|---|---|
| Step | Every 7 points (7, 14, 21…) |
| Final target | 35 (the points to win of the tournament scoring rules) |
| End of the final target | First to the target, or win by 2 points with a maximum (cap) |
| Games | 1: the tie is a single running game |

- Match *n* ends as soon as a team reaches *n* × step (first to the step, no 2-point lead); the last match ends at the final target, with the end rule chosen by the organizer.
- Both line-ups are entered before the tie and do not change once its first match is called.
- One match of a relay tie is played at a time.
- A match lost by walkover gives the other team the points of its step: from 7–6, a walkover of the second match makes it 14–6 for the other team.
- A retirement ends the match the same way: the other team gets the points of the step, the retiring team keeps its score.
- A relay match is ready once the line-ups are published and the previous match is over; it starts at the score where the previous one ended. Its score cannot go below that start, nor above its step (except the last match, with the 2-point lead and the cap).
- A relay score can be corrected until the next match starts; the next matches then start from the corrected score.

Example: team A leads 7–6, the first match stops. The second match starts at 7–6 and is played up to 14, and so on. With a 2-point lead and a cap at 50, the last match can go through 47–46 or 49–49: the first team to reach 50 wins.

## Team Competitions (Phase 2)

Team tournaments follow the French interclubs (FFBaD). The design and the split of work between the web, the backend and the mobile app are in [`team-competition.md`](team-competition.md).

### Team Rules

Set by the organizer in the tournament settings when the competition type is "team". They cannot change once the first draw of the tournament is published.

| Group | Content | Default |
|---|---|---|
| Team size | Mixed teams: women min / max and men min / max. Single-gender tournament: players min / max | 3 to 6 women, 3 to 6 men |
| Roster | Any player, or only players of the team's club | Players of the team's club |
| Tie composition | The matches of a tie, by discipline, in order | MS, WS, MD, WD, XD |
| Match order | Fixed order of the composition, or an order proposed from the rest times | Fixed |
| Matches at the same time | Allowed or not, and at most how many courts per tie (relay: always one) | Allowed, every free court |
| Line-up deadline | Minutes before the start of the tie | 30 |
| Matches per player | At most N matches per player in a tie | 2 |
| Forbidden combinations | Disciplines a player cannot combine in a tie, the same discipline twice included (e.g. not two men's singles) | None |
| Genders | Women play women's matches, men play men's, one man and one woman in mixed | On (always in mixed teams) |
| Strength order | When a discipline appears several times, number 1 is the strongest on paper | On |
| Tie points | Win, draw, loss, forfeit | 3, 2, 1, 0 |
| Tie-breaks | After the tie points, in order | Head-to-head, matches difference, games difference, points difference |

The scoring of a match (games or relay, points, 2-point lead, cap, relay step) is the scoring of the tournament.

### Teams

- A team belongs to an event (a division or a series), with a name, a club, a roster of players and a captain.
- A player is on the roster of one team of the tournament, within the birth years of the event, and from the team's club when the roster rule asks for it. The roster cannot go over the maximum size; a team below the minimum shows what is missing and cannot send a line-up.
- **Strength**: for each ranked player of the roster, the average of their ranking points in singles, doubles and mixed (the rankings they have); the team strength is the average over those players. The organizer can override it for any team (wrong or missing rankings). The strength sorts the teams for the series and the seeding, like ranking points sort registrations.
- **Captain**: named by the organizer, often a player of the team (role `TEAM_MANAGER`). A captain who already has an account gets access to the team at once; otherwise the application creates the account and emails the captain a link with a temporary password, to log in and enter the line-ups. A captain can have several teams, manages the roster of their teams and enters their line-ups.

### Line-ups

For each tie, each captain enters the line-up of their team: the players of each match, one in singles, two in doubles.

1. The captain can save a draft and change it as many times as needed, then sends it to the organizer. Until the deadline, a line-up sent can still be changed and sent again.
2. Sending checks every rule and lists every problem, next to the match or the player concerned; the form checks them while it is filled in:

   | Rule | Example |
   |---|---|
   | Every match filled, one player in singles, two in doubles | |
   | Roster players only, once per match | |
   | Genders | A man cannot play WS; XD is one man and one woman |
   | Matches per player | At most 2 matches in the tie |
   | Forbidden combinations | Not MS1 and MS2 |
   | Strength order | MS1 has at least as many singles points as MS2; the pair of MD1 at least as many doubles points (added up) as the pair of MD2; the same for XD with mixed points |
   | Team conditions | The roster meets the team size |

3. The organizer validates the line-up, or rejects it with a reason; the captain then changes it and sends it again. A validated line-up is locked for the captain.
4. After the deadline, the captain can no longer change it. A captain whose line-up is missing or incomplete talks with the organizer: the organizer can enter it themselves, or reopen it for the captain until a given time.
5. The organizer **publishes** the two line-ups of a tie once both are validated. Until then, each captain only sees their own line-up; after, both teams and the public see who plays each match, and the players are placed in the matches.

The organizer can enter or change any line-up at any time, until the match concerned is called; in relay, until the first match of the tie is called.

### Ties

- **Series and draw**: like individual events, with the teams instead of the registrations, sorted by strength. Only the teams that meet the team conditions are drawn, like confirmed registrations; the others are listed as left out. Club separation uses the club of the team.
- Publishing the draw of a team event creates its **ties** (pools, then knockout, like matches) and, for each tie, one match per slot of the composition, without players until the line-ups are published.
- In a team pool, every team meets every other once in a plain round robin, pools of 3 and 4 included: the two teams of every pool tie are known when the draw is published, so that the captains can prepare their line-ups. The fixed orders of individual pools of 3 and 4, where later matches depend on results, do not apply.
- **Order**: fixed, or proposed from the rest times when the line-ups are published: the order that gives the most rest to the player with the least, with a warning for each player below the minimum rest. The organizer can change the order; in relay, the order is the composition.
- **Match points**: each match is a normal match and gives 1 point to its winner (a walkover too). The team with more points wins the tie. A draw is possible with an even number of matches; in a knockout tie, a draw is decided by the games difference, then the points difference, then by the organizer.
- **Relay**: see Relay Scoring. The team that reaches the final target wins the tie.
- A team that forfeits the whole tie loses every match by walkover and gets the forfeit tie points.
- A team that forfeits the whole tie loses every match by walkover and gets the forfeit tie points. The organizer declares it from the tie, as long as the tie is not over; matches already played keep their score.
- **Tie score**: the matches won (match points), or the running score (relay), shown with the tie on the control desk, the court tiles, the public pages and the venue screen. A match lost by walkover counts for its winner as won in straight games at the points to win, for the games and points totals.
- A knockout tie still level on match points, games and points is shown as level; the organizer picks its winner. The winner (and the loser, for a 3rd place) then goes to the next tie, and the pool ranks fill the knockout once every tie of the pool is over.
- **Schedule**: the schedule places ties, not matches. A tie takes as many courts as it may use at the same time (one in relay), for about the number of its matches divided by its courts, times the average match length. A team plays one tie at a time, and its players rest the minimum rest between two ties. Ties are numbered in schedule order (Tie 1 is the first one played), and so are their matches; a match of a tie is shown as "Tie 3 · MS1". Within a tie, each match in order goes to the court of the tie that is free first, once its players are off court, and never starts before the previous match in the order; before the line-ups are published, the matches simply follow one another on the courts of the tie. In the schedule grid the organizer moves a whole tie: it starts at the chosen time on the chosen court and the next active courts, and cannot overlap another match. Moving a tie or changing its order plans its matches again. Computing the schedule again keeps a tie that has started (and its matches) where it is.
- **Match day**: the matches of a tie appear on the control desk like other matches, grouped by tie, with the tie score; a match is ready once the line-ups are published and its players are free and rested.

### Team Standings

In a pool, teams are ranked by tie points, then by the tie-breaks of the team rules (head-to-head between the teams still level, then matches, games and points difference over the pool), then by lot. When a tie-break separates some of the level teams, the teams still level start again from the first tie-break among themselves. Each row shows the ties played, won, drawn and lost, the tie points, and the matches, games and points won and lost.

## Events

The organizer creates the events **before** opening registrations, so that each player registers directly in the right one. An event is a discipline and a category.

| Setting | Required | Example |
|---|---|---|
| Discipline | Yes | Mixed doubles |
| Category | Yes | Open to all, Cadet U17, Veteran |
| Name | Yes, pre-filled from the discipline and category | Mixed Doubles Cadet U17 |
| Planned day or slot | No, shown to players at registration | Saturday 8:00 |
| Maximum entries | No (players, pairs or teams) | 16 pairs |

Example of a club competition in pools then knockout:

| Event | Day | Maximum entries |
|---|---|---|
| Youth Singles | Saturday | Unlimited |
| Adult Singles | Saturday | 24 |
| Doubles (all) | Sunday morning | 16 pairs |
| Mixed Doubles (all) | Sunday afternoon | 16 pairs |

### Categories

| Category type | For whom | Examples |
|---|---|---|
| Age | Youth up to juniors, from the birth year | Benjamin U13, Minime U15, Cadet U17, Junior U19 |
| Age | Veterans, from 35 years old | Veteran |
| Level | Ranking level | Series 1, Series 2 |
| Open | Everyone | Men's Doubles |

### Age Categories

A player's age category is **computed from the birth year, never stored**, so it changes by itself every season. The season starts on September 1st; the reference year is the year in which the season ends (season 2026–2027 → 2027).

`age = reference year − birth year`

| Category | Age in the reference year | Season 2026–2027 (born in) |
|---|---|---|
| Minibad (U9) | 8 and under | 2019 and after |
| Poussin (U11) | 9–10 | 2017–2018 |
| Benjamin (U13) | 11–12 | 2015–2016 |
| Minime (U15) | 13–14 | 2013–2014 |
| Cadet (U17) | 15–16 | 2011–2012 |
| Junior (U19) | 17–18 | 2009–2010 |
| Senior | 19–34 | 1993–2008 |
| Veteran V1 to V8 | 35–39 (V1), then every 5 years, 70 and over (V8) | 1992 and before |

The web app and the backend compute it with the same rule. To confirm with the federation: the season start date in French Polynesia.

**Playing up**: the age category comes from the birth year. A player can always play in an older category (a Minime in Cadet, Junior or Senior), never in a younger one. Nobody plays in Veteran without being old enough. An age event therefore has a single useful bound: the oldest birth year allowed (youth, seniors), or the most recent one (veterans).

**Birth-year bounds**: each age event stores `minBirthYear` (oldest year allowed, youth) and `maxBirthYear` (most recent year allowed, veterans). The web app fills them from the category label and the season of the tournament (Minime U15 in 2026–2027 → born in 2013 or later; Veteran V2 → born in 1987 or earlier), and the organizer can change them. Registrations, the import and moves between events all check them. Seniors have no bound.

**Level series**: there are no ranking series (D, R, N…) in French Polynesia. Players register in the event of their discipline (e.g. Men's Singles), and the organizer splits them into series at the draw.

For teams, level or age events are optional: all teams can register in the same place, and the organizer assigns them to series by hand.

## Players

Local needs come first: the database holds the players of the federation, each with a profile linked to their license number. International tournaments (players without a local license, profiles from another database) will come later.

| Data | Required | Notes |
|---|---|---|
| Last name, first name | Yes | |
| Gender | Yes | To offer the right events and partners |
| Birth date | Yes | Age categories |
| Club | Yes | Must exist (see Clubs below) |
| License number | Yes (optional in the MVP) | Unique. The registration form does not ask for it, so a player is recognized by name and birth date |
| Age category | Computed | From the birth year, see Age Categories |
| Ranking | No (for now) | French Polynesia ranking, **one per discipline**: singles, doubles, mixed doubles, each with points and position. Will be used for seeding and to balance levels, and imported from the federation database later |
| Phone, email | No | |

The organizer and club managers can see all this information.

### Clubs

| Data | Required | Notes |
|---|---|---|
| Name | Yes | Unique, case and accent insensitive |
| City | Yes | |
| Address | No | Street address or gym |
| Email, phone | No | |
| Logo | No | PNG, JPEG or WebP, 1 MB maximum (no SVG: it can contain scripts) |

Since the city is required, a club that does not exist yet during an import is created with the city the organizer gives in the mapping step.

## Registrations

A player can only register in an event that exists:

1. The player opens the tournament and chooses one or more events.
2. For doubles, they choose their partner from the list of eligible players; singles have no partner.
3. They confirm, and the application checks the rules below.

In the MVP, the organizer enters or imports registrations. Players registering themselves from their account is phase 3 ("Online registrations").

| Checked rule | Example |
|---|---|
| Gender matches the discipline | No woman in Men's Doubles; a man and a woman in Mixed Doubles; anything goes in Open Doubles |
| Partners offered only if eligible | Right gender, right category, not already registered in the event |
| Age category | Cadet event: birth year within the bound |
| Maximum entries | Full event: registration rejected |
| Forbidden combinations | No singles and mixed doubles |
| Teams | Team size and conditions |

### Registration Status

| Status | When |
|---|---|
| Confirmed | Singles, or a pair confirmed by both players (or entered by the organizer) |
| Pending partner | The partner has not confirmed yet |
| Looking for a partner | Doubles registration without a partner; the organizer or another player can complete the pair |

### Order and Registration Date

Every registration keeps its **registration date** (`registeredAt`): the form timestamp for an import, otherwise the moment it was entered. It is kept when the registration moves to another event, so it can order a future waiting list.

Registrations of an event are listed by ranking points in the discipline (singles, doubles or mixed ranking; a pair = the sum of both players' points), then by registration date when points are equal. Unranked entries come last.

### Moving Registrations

The organizer can select registrations and move them to another event of the **same discipline** in the same tournament: Minime U15 to Cadet U17, Senior to Series 2. Each one is checked against the target event (gender, birth years, already registered, maximum entries) and moved or rejected on its own, with the reason.

## Importing the Registration Form (MVP)

Today, registrations go through a Google Form. The MVP automates this step:

1. The organizer imports the file (CSV or Excel) exported from the form.
2. The application finds or creates each player and their club, then creates the registrations.
3. It shows a summary: imported rows, and rows to fix by hand (unknown event, player not eligible, partner not found).

Around the import, the organizer can add a player by hand, edit a profile, and create or edit a club.

### The Current Form

Example: entry form of the French Polynesia Doubles Championship (November 21–22, 2026). Each player fills the form for themselves, so a pair appears on two rows, one per player.

| Form question | Type | Use at import |
|---|---|---|
| Email address | text | Player email |
| Club | list | Club, created if it does not exist yet |
| Last name First name | text (single field) | Last and first name, to split (editable preview) |
| Birth date | date | Birth date, age category |
| Gender | Man / Woman | Gender |
| Youth DOUBLES events | No, Benjamin U13, Benjamine U13, Minime U15 G, Minime U15 F, Cadet U17, Cadette U17, Junior U19 G, Junior U19 F | Event |
| Youth DOUBLES partner | free text | Partner |
| Youth MIXED DOUBLES events | No, Benjamin U13, Minime U15, Cadet U17, Junior U19 | Event |
| Youth MIXED DOUBLES partner | free text | Partner |
| SENIOR doubles event | No, Men's Doubles Seniors, Women's Doubles Seniors | Event |
| SENIOR doubles partner | free text | Partner |
| SENIOR mixed doubles | Yes / No | Event ("Yes" = the Senior Mixed Doubles event) |
| SENIOR mixed partner | free text | Partner |

Special values in partner columns: "Non" (no) = not registered in this event; "En recherche de partenaire" = looking for a partner. The Google Sheets export also adds a "Horodateur" column (submission time).

### What This Means for the Import

- **Columns change from one tournament to another**: the import starts with a mapping step (which column is the name, the birth date…; which pair of columns is an event and its partner), suggested automatically from the headers.
- **So do values**: each distinct value of an event column ("Minime U15 G", "Oui") is mapped to an event of the tournament, or ignored.
- **The partner is a free-text name**: it is matched against the other rows of the file, then against existing players (case and accent insensitive). Not found = the player is registered as looking for a partner, and the organizer adds the partner by hand.
- **The name is a single field**: the web app splits it into last and first name ("Last First" by default, a word in capitals is taken as the last name), and the organizer can fix each row before the preview.
- **Confirmation comes from the file**: if A names B and B names A in the same event, the pair is confirmed; if only A names B, the registration is pending the partner.
- **Rules are checked** as for any registration (gender, age, maximum entries), and issues are listed in the summary.
- **Dates in every format** are recognized: `21/11/2010` (day first), `11/21/2010` (month first), `2010-11-21`, dates followed by a time, and Excel date numbers. When a column is ambiguous (every value could be day first or month first), day first is assumed and shown in the mapping step, where the organizer can change it.

### Matching Players with Existing Profiles

Players do not always know their license number, but their profile already exists in the database. When reading the file, the application looks for each row's profile from the name, birth date and club, and classifies the result:

| Result | Example | What happens |
|---|---|---|
| Exact | Same name and same birth date | Associated automatically, shown for checking |
| Probable | Close name (accent, typo) and same birth date | Suggested, the organizer confirms |
| Ambiguous | Several possible profiles (namesakes), or same name with another birth date | The organizer picks one of the suggested profiles, or "new player" |
| None | No close profile | New profile created, license to complete later |

### Split of Work

The web app reads the file and handles column and value mapping with the organizer. It then sends the backend an already normalized list of players and registrations. The backend matches players and partners, checks the rules and returns the summary. A preview mode (`dryRun`) returns the summary without saving anything, so the organizer can resolve doubts before confirming. In the MVP, matching uses the FenuaSmash database; later, the same matching will use the federation database.

## Pools and Draw

Once registrations are closed, the organizer sets the structure of each event based on its entries, then runs the draw.

**Level series**: adults register in the event of their discipline (e.g. Men's Singles). Before the draw, the organizer splits it into series:

1. The confirmed entries are sorted by ranking points in the discipline (sum for a pair), then by registration date.
2. The organizer chooses the number of series and the size of each one, from the strongest to the weakest (e.g. 21 entries: the 5 best in Series 1, the next 7 in Series 2, the last 9 in Series 3).
3. Each series becomes an event of its own (`LEVEL`, e.g. "Simple Homme Série 1"), linked to the original event, with its own pools, draw and winner.
4. Until the draw of a series is published, a player can still be moved from one series to another.

| Ranking | 1–5 | 6–12 | 13–21 |
|---|---|---|---|
| Series | Série 1 (5) | Série 2 (7) | Série 3 (9) |

**Minimum entries**: an event needs at least 3 confirmed entries to be drawn. For a smaller event, the organizer either brings in every entry of another event they can play in (e.g. all the players of the category below into the category above), or sends its entries to other events (age, gender and discipline checked).

**Distribution before the draws**: the organizer sees every event with its entries sorted by ranking and can move a player to the series or category above or below, or to any event they can play in, until the draw of that event is published.

**Structure adapted to the number of entries**: the format comes from the tournament; the organizer sets the **number of pools** per event and the draw distributes the entries as evenly as possible (3 to 8 per pool, at most 16 pools). Only `CONFIRMED` registrations are drawn.

| Planned | Actual entries | Switch to |
|---|---|---|
| 2 pools of 3 (6 players) | 4 players | 1 single pool of 4 |
| 4 pools of 4 (16 players) | 13 players | 3 pools (5, 4, 4) or 4 pools (4, 3, 3, 3), chosen by the organizer |

Suggested number of pools: entries / 4, rounded. One pool means a single pool (round robin) with no final phase.

**Seeds**: entries are sorted by ranking points in the discipline (sum for a pair), then by registration date. The number of seeds depends on the size of the bracket and can be changed by the organizer:

| Bracket | Seeds |
|---|---|
| Up to 8 | 2 |
| Up to 16 | 4 |
| Up to 32 | 8 |
| Beyond | 16 |

**Single elimination**:

1. Seed 1 is on the first line, seed 2 on the last line.
2. Seeds 3 and 4 are drawn into the two remaining quarters, seeds 5 to 8 into the remaining eighths, and so on.
3. When the number of entries is not a power of 2, byes go to the best seeds, facing the line where each one was drawn; with more byes than seeds, the remaining byes go to the best lines of the bracket.
4. The other entries are placed by random draw, separating players of the same club in the first round when possible.

**Pools then knockout**:

1. Pools are filled by rows of the ranking, one entry per pool per row. The first two rows follow a snake, so the best entries are spread and the first two never meet in pools; the following rows are drawn at random (a full snake would be too predictable).

   | Row | Pool A | Pool B | Pool C |
   |---|---|---|---|
   | 1 (snake) | 1 | 2 | 3 |
   | 2 (snake) | 6 | 5 | 4 |
   | 3 and more | random | random | random |

   With 2 pools: 1 and 4 in pool A, 2 and 3 in pool B, then random.
2. Players of the same club are put in different pools when possible.
3. The qualifiers (`qualifiersPerPool`, fewer than the smallest pool) go into a knockout bracket: pool winners are placed like seeds, and the other qualifiers are drawn into the opposite half from the winner of their pool, so two players of the same pool can only meet in the final.

**Reproducible draw**: every random choice of the draw comes from a seed (`randomSeed`), kept with the draw. The same confirmed entries, settings and seed always give the same draw, so a draw can be checked or replayed.

**Draft, then published**: the draw is first a **draft**. The organizer can run it again, change the settings or swap two entries (in pools or in the bracket). Remaining same-club conflicts are shown as a warning. Once **published**, the draw is locked, and so are the registrations of the event (`DRAW_PUBLISHED`): no addition, change, withdrawal or move.

## Schedule

The schedule gives the order of matches and their planned time, from the published draws. It is computed by the backend, checked and adjusted by the organizer, then published.

**Settings (tournament)**:

| Setting | Default | Use |
|---|---|---|
| Average match length | 25 min (best of 3 games to 15, warm-up included) | Length of a slot on a court |
| Minimum rest | 20 min (rules), editable | Between two matches of the same player |
| Call time | 30 min (usually 30 to 60) | Players are called this long before their first match |
| Public visibility | As soon as published | Or only from the first day of the tournament (players still get their call time) |

**Settings (event)**: planned slot (start and end, e.g. youth singles on Saturday, doubles on Sunday morning, mixed on Sunday afternoon) and whether the third place match is played.

**Capacity**: with *n* active courts and matches of *d* minutes, about *n × 60 / d* matches per hour (6 courts, 25 min → 14 matches per hour).

**Match generation** (when a draw is published):

1. Pools (also a single pool): every entry plays every other entry of its pool, in rounds. Entries are numbered in the pool by ranking (1 = best). The order depends on the size of the pool:

   | Pool | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 |
   |---|---|---|---|---|---|
   | 3 | 2 – 3 | 1 – loser of round 1 | 1 – winner of round 1 | | |
   | 4 | 1 – 3, 2 – 4 | winner (1 – 3) – loser (2 – 4), winner (2 – 4) – loser (1 – 3) | the two winners of round 1, the two losers of round 1 | | |
   | 5 | 2 – 4, 3 – 5 | 1 – 3, 4 – 5 | 1 – 4, 2 – 5 | 1 – 5, 2 – 3 | 1 – 2, 3 – 4 |
   | 6 and more | circle method | | | | |

   In pools of 3 and 4, the sides of the later rounds depend on the results: they are filled when the previous match ends. In a pool of 5, entry 1 rests in round 1 and entry 5 rests in the last round (to check against the federation table).
2. Knockout: one match per pair of bracket lines; a line facing a bye goes straight to the next round. Sides not known yet point to their source: "1st of pool A", "winner of #12", "loser of #13".
3. Third place match when the event plays it: losers of the two semi-finals.
4. Matches are numbered in the tournament: pools round by round, then the knockout rounds.

**Placing matches** (computing the schedule):

1. Time is cut into slots of the average match length, from the first event start. In each slot, every active court takes the first match that can be played, in this order: event slot start (with its shift), event order, pools before knockout, round, number.
2. A match can be played when:
   - its event slot has started;
   - each player has finished their previous match and rested the minimum time;
   - the matches it depends on (its pool for a pool rank, the source match for a winner or loser) are planned to end at least the rest time before.
3. Matches already on a court or over keep their place; their players are busy in the first slot.
4. The end of an event slot is a target, not a limit: matches past it are placed anyway and reported.
5. **Numbering**: once placed, the matches are numbered in schedule order, so that match 1 is the first one played: by planned start time, then planned court number. Matches already on a court, waiting for their score or over keep their number; the others are numbered after the highest of them (matches without a planned time last). Sides waiting for a match ("winner of #12") follow the new numbers.

| Warning | Meaning |
|---|---|
| No slot | The event has no planned start: its matches start with the tournament |
| Outside slot | Some matches of the event start before or end after its slot |
| Rest too short | A player of the match does not get the minimum rest |
| Order | The match is placed before a match it depends on ends |
| Unscheduled | Matches to play have no planned time (e.g. a draw published after the computation) |

**Event order, shifts and stages**: everything computed is a proposal the organizer can change; nothing is blocked, problems are only reported.
- Order: the first event gets the courts first (e.g. Series 2 before Series 1).
- Start: an event can start at another time than its slot (e.g. the next day).
- Shift: an event can move by whole rotations (+3 rotations = 3 × the average match length later).
- Stages: later stages can be held back, e.g. semi-finals and final not before 9:00 the next day. Stages: whole knockout stage, quarters and later, semis and final, final; the third place match follows them.

The whole event moves when the schedule is computed again; these settings are kept for the next computations. Each event has its own colour in the grid.

**Adjusting and publishing**: the organizer moves a match by picking it then a cell; if a match not started is there, they swap. Warnings are shown, not blocking. Publishing makes the times and call times public (see public visibility) and does not change the numbers; computing again sets the schedule back to draft and, once published, warns first that the numbers of the matches not played yet will change. Everywhere matches are listed (control desk, schedule, public pages, venue screen), they come in schedule order: planned start time, then planned court number, then match number. On match day, the queue of the control desk follows the schedule order.

**Advancement**: when a match ends, its winner (and loser, for the third place match) fills the matches that wait for it. When every match of a pool is over, the pool ranking fills the "1st / 2nd of pool" sides. A match whose two sides are known becomes ready.

**Control desk** (match day): the courts are tiles, green when free, grey when disabled, orange during the warm-up (from the call, for the warm-up time of the tournament, 3 minutes by default, with the time left), then red once the warm-up time is over, whatever the status of the match. A tile shows the warm-up time left, then the time played. A match on a court (called, in warm-up or in progress) can be moved to a free court, from its menu or by dragging its tile: it keeps its call time and start time, so its warm-up and the time played go on. A tile has no buttons: its actions (enter the score, played with the score to enter later, move, back to the queue, walkover, cancel, umpire and service judge) are in a menu, and those that remove a match from its court or end it without a score ask first. Below, the matches to play in schedule order. A player is shown red when resting (until their last match ended at least the minimum rest ago) or on another court, green when ready, black when not known yet. The organizer drags a match onto a court, or picks the match then the court, to call it there: the application never calls a match by itself. A match with a player on a court cannot be called elsewhere; a match with a resting player can, after a warning. Dropping a match on an occupied court asks first; on confirmation, the match on the court is marked "played, score to enter": it leaves the court, its players start their rest, and its score is entered later, which finishes it and moves its winner on. The umpire and the service judge of a match are names typed by the organizer.

**Match times**: a match records when it was called to a court (start of the warm-up), when play started (the start sent by the tablet, or else the end of the warm-up) and when it ended (finished, or left its court with its score to enter). Its duration is the time between the start of play and the end; it is shown with the finished matches and the results.

**Score entry** (match day): one circle per court; a tap opens the last match of the court without a score (a match played with its score to enter, else the match on the court, else a finished match without its games). The score is typed game by game, the other score of a game being suggested when the typed one can only be the loser's (at most the points to win minus 2: the winner has the points to win); it is checked with the scoring rules, shown again from the winner's side, then confirmed. The grid works with the keyboard alone: the arrows and Tab move between the boxes, entering a box selects its content, a suggestion is kept when moving on to another game, and Enter on the last box shows the recap. The match is then finished, its court free, and its winner moves on.

**Pool ranking** (BWF General Competition Regulations, on all the matches of the pool):
1. most matches won;
2. two entries tied: the winner of their match;
3. three or more tied: best difference of games won and lost, then of points; whenever two of them remain tied, the winner of their match;
4. still tied: by lot. The order of the draw is kept and the rows are marked, so that the organizer can draw lots and swap if needed.

A walkover counts as won in straight games to zero (games to win × points per game); a result entered without points counts as won in straight games, without points. Until every match of the pool is over, the ranking is provisional and no tie is shown as decided by lot.

## Public Pages

**Live page** (`/live/{tournament}`, for phones):
- find a player by name or club: their call time (first planned match minus the call time setting) and their matches;
- courts: the match on each court with its live score;
- upcoming matches in schedule order, with planned time and court; results, newest first; filter by event.
- draws, per event: each pool with its ranking (played, won, lost, games and points won and lost with their difference, qualifying places highlighted, ties decided by lot marked) and the knockout bracket with the score of each match, the sides still to come ("1st of pool A", "winner of match 7") and the third place match.

The admin Draws tab shows the same rankings and bracket below a published draw.

**Venue screen** (`/display/{tournament}`, big screen in the hall): every active court with the match and the live score, called matches flashing with "players are called to court N", the next matches, and the clock.

**Visibility**: with "as soon as published", draws, matches and times are public once published; with "when the tournament starts", the pages only show the player search and the call time until the first day. Public data never includes birth dates, licences or contacts.

Scores refresh every few seconds until live updates (WebSocket, #108) are available.

## Data Model

The full definition of each entity is in [`contracts/openapi.yaml`](../contracts/openapi.yaml). Main entities:

| Entity | Main fields | Role |
|---|---|---|
| `Tournament` | Dates, minimum rest, average match length, call time, public visibility, rules (competition type, format, play mode, scoring, relay step, disciplines, forbidden combinations) | A competition and its rules |
| `Event` | Discipline, category type and label, birth year bounds, planned date, maximum entries, pool structure, source event (series) | An event, created before registrations |
| `Court` | Number, active | A court of a tournament |
| `Club` | Name, city, address, contact, logo | A player's club |
| `Player` | Name, gender, birth date, club, license, rankings (singles, doubles, mixed), contact | A player profile; the age category is computed |
| `Registration` | Event, player, partner, status | A player (or pair) entered in an event |
| `TeamRules` (phase 2) | Team size, roster rule, tie composition, line-up rules, tie points, tie-breaks | The rules of a team tournament |
| `Team`, `TeamMember` (phase 2) | Event, name, club, captain, strength and override; team, player | A team and its roster |
| `Tie` (phase 2) | Event, two teams or their sources, round, pool, number, start, courts, order, score, result | A meeting of two teams |
| `Lineup` (phase 2) | Tie, team, slot → players, status | A team's line-up for a tie |

## Scope

The model plans for everything, but the MVP (December 20) only implements individual tournaments.

| Feature | Phase 1 — MVP | Later |
|---|---|---|
| Competition type | Individual | Team (phase 2) |
| Format | Single elimination, pools then knockout, single pool | — |
| Play mode | Games (win by 2 or first to the score) | Relay with steps (phase 2) |
| Events | Created before registrations; planned day; maximum entries | Waiting list |
| Categories | Age (birth year bounds) or open; level series set at the draw | — |
| Registrations | Import of the form export, manual entry by the organizer | Player accounts and online registration (phase 3) |
| Players | FenuaSmash database | Connection to the federation database and rankings |
| Draw | Ranking, seeds, random draw with club separation, draft then published | — |
| Team line-ups | — | Line-up rules (phase 2) |

## Open Questions

- **Club manager**: is it a new role (seeing and registering the players of their club)?
- **Waiting list**: when an event is full, is the registration rejected, or is the player put on a waiting list?
- **Events per player**: is there a limit (e.g. 2 events maximum per player)?
