# Mockups of the Umpire App

The screens of the umpire tablet for #74: the match of the court (the list of matches a tablet umpires) and the score entry. They are captures of the app itself, landscape tablet (1280 × 800), in French, so they stay true to what umpires see. The flow between the screens is in [Match Flow](match-flow.md).

To review with the team: wording, order of the fields, what the umpire must type, and the size of the buttons on a real tablet.

## 1. Home: the match of the court

![Home with the match called to the court](mockups/1-accueil-match-appele.png)

- Once the tablet is paired to a court, the card shows the match the organizer called there, by itself (no list to browse: one court, one match at a time).
- Status (called, warm-up, in progress), event, slot of the tie ("XD") or round, and score known by the server.
- For a match of a tie, the players of the validated line-ups (#120). Otherwise, the umpire types the names on the next screen.
- Offline, the last match read stays shown, marked as such.
- "Nouveau match" stays available for a match out of the tournament; "Historique" lists the matches played on the tablet.

## 2. Match setup

![Setup screen filled in from the match of the court](mockups/2-configuration-du-match.png)

- Filled in with what the server knows: tournament, court, discipline, category, round or tie slot, and the players for a tie.
- The umpire adds their name (and the service judge), checks the players, then starts.
- Next screen (court setup): sides of the court, server and receiver, colours of the players.

## 3. Score entry

The match screen (`MatchPage`), landscape:

```
┌───────────────────────────────────────────────────────────────────────┐
│ Court 3 · Open de Papeete · Mixed doubles             Time 00:12:40 ⋯ │
├──────┬──────────────────────────────────────────┬──────┬──────────────┤
│      │                    │                     │      │   7  —  5    │
│  +   │   TEVA (receiver)  │                     │  +   │ Games: 0 — 0 │
│ Teva │   HINANO           │                     │ Manu │              │
│Hinano│────────────────────┼─────────────────────│ Vaea │ ↶ Undo point │
│      │                    │   MANU (server)     │      │              │
│      │                    │   VAEA              │      │ Shuttles ─1+ │
│      │                    │                     │      │   ⋯ Actions  │
└──────┴──────────────────────────────────────────┴──────┴──────────────┘
```

- Two large buttons, one per side, add the rally to that side: score, service and positions follow the rules (`MatchController`).
- The court shows who serves and who receives; the score of the serving side is green, a game or match point red.
- "Annuler le dernier point" undoes the last rally; the actions menu holds warnings, faults, retirement and position corrections.
- Intervals (mid-game, between games) and the end of the match come as banners and overlays.
- Each rally is saved on the tablet and sent to the server; the header shows whether the score is sent.
