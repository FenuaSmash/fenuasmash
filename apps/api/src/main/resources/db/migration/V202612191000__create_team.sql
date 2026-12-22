-- Team competitions (#116): team managers, team rules, teams and their players, ties between
-- two teams and the line-up each team enters for a tie.

ALTER TABLE user_account DROP CONSTRAINT user_account_role_check;
ALTER TABLE user_account ADD CONSTRAINT user_account_role_check
    CHECK (role IN ('ADMIN', 'ORGANIZER', 'CLUB', 'PLAYER', 'TEAM_MANAGER'));

-- The team rules of a tournament: team size and conditions, tie composition, line-up rules
CREATE TABLE team_rules (
    tournament_id           UUID    PRIMARY KEY REFERENCES tournament (id) ON DELETE CASCADE,
    min_players             INTEGER NOT NULL,
    max_players             INTEGER NOT NULL,
    min_women               INTEGER NOT NULL,
    min_men                 INTEGER NOT NULL,
    max_matches_per_player  INTEGER,
    strength_order          BOOLEAN NOT NULL,
    lineup_deadline_minutes INTEGER NOT NULL,
    CONSTRAINT team_rules_players_check CHECK (min_players >= 1 AND max_players >= min_players),
    CONSTRAINT team_rules_genders_check CHECK (min_women >= 0 AND min_men >= 0
        AND min_women + min_men <= max_players),
    CONSTRAINT team_rules_matches_check CHECK (max_matches_per_player IS NULL OR max_matches_per_player >= 1),
    CONSTRAINT team_rules_deadline_check CHECK (lineup_deadline_minutes >= 0)
);

-- The matches of a tie, in playing order: "2 MS, 1 MD, 2 WS…"
CREATE TABLE team_rules_slot (
    tournament_id UUID       NOT NULL REFERENCES team_rules (tournament_id) ON DELETE CASCADE,
    sort_order    INTEGER    NOT NULL,
    discipline    VARCHAR(2) NOT NULL,
    PRIMARY KEY (tournament_id, sort_order),
    CONSTRAINT team_rules_slot_discipline_check CHECK (discipline IN ('MS', 'WS', 'MD', 'WD', 'XD', 'OD'))
);

CREATE TABLE team (
    id                 UUID         PRIMARY KEY,
    tournament_id      UUID         NOT NULL REFERENCES tournament (id) ON DELETE CASCADE,
    event_id           UUID         NOT NULL REFERENCES event (id) ON DELETE CASCADE,
    name               VARCHAR(100) NOT NULL,
    club_id            UUID         REFERENCES club (id),
    manager_account_id UUID         REFERENCES user_account (id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ  NOT NULL
);

CREATE UNIQUE INDEX team_event_id_name_key ON team (event_id, lower(name));
CREATE INDEX team_tournament_id_idx ON team (tournament_id);
CREATE INDEX team_manager_account_id_idx ON team (manager_account_id);

-- A player plays for one team only in a tournament
CREATE TABLE team_member (
    team_id       UUID NOT NULL REFERENCES team (id) ON DELETE CASCADE,
    tournament_id UUID NOT NULL REFERENCES tournament (id) ON DELETE CASCADE,
    player_id     UUID NOT NULL REFERENCES player (id),
    PRIMARY KEY (team_id, player_id),
    CONSTRAINT team_member_tournament_id_player_id_key UNIQUE (tournament_id, player_id)
);

-- A tie (rencontre): two teams of an event meet, match after match
CREATE TABLE tie (
    id            UUID        PRIMARY KEY,
    tournament_id UUID        NOT NULL REFERENCES tournament (id) ON DELETE CASCADE,
    event_id      UUID        NOT NULL REFERENCES event (id) ON DELETE CASCADE,
    team_a_id     UUID        NOT NULL REFERENCES team (id) ON DELETE CASCADE,
    team_b_id     UUID        NOT NULL REFERENCES team (id) ON DELETE CASCADE,
    starts_at     TIMESTAMPTZ NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL,
    CONSTRAINT tie_teams_check CHECK (team_a_id <> team_b_id)
);

CREATE INDEX tie_event_id_idx ON tie (event_id);

-- The line-up a team enters for a tie, then validated or rejected by the organizer
CREATE TABLE tie_lineup (
    id               UUID         PRIMARY KEY,
    tie_id           UUID         NOT NULL REFERENCES tie (id) ON DELETE CASCADE,
    team_id          UUID         NOT NULL REFERENCES team (id) ON DELETE CASCADE,
    status           VARCHAR(10)  NOT NULL,
    submitted_at     TIMESTAMPTZ  NOT NULL,
    reviewed_at      TIMESTAMPTZ,
    rejection_reason VARCHAR(500),
    CONSTRAINT tie_lineup_tie_id_team_id_key UNIQUE (tie_id, team_id),
    CONSTRAINT tie_lineup_status_check CHECK (status IN ('SUBMITTED', 'VALIDATED', 'REJECTED'))
);

-- Who plays each match of the tie: one player in singles, two in doubles
CREATE TABLE tie_lineup_entry (
    lineup_id  UUID    NOT NULL REFERENCES tie_lineup (id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    slot       INTEGER NOT NULL,
    player_id  UUID    NOT NULL REFERENCES player (id),
    PRIMARY KEY (lineup_id, sort_order),
    CONSTRAINT tie_lineup_entry_slot_check CHECK (slot >= 1)
);
