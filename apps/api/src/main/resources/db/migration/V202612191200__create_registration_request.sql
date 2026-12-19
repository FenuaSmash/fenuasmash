-- Online registrations (#125): a player, a pair or a team asks to enter an event, then the
-- organizer accepts the request (which creates the registration or the team) or rejects it.
CREATE TABLE registration_request (
    id                     UUID         PRIMARY KEY,
    tournament_id          UUID         NOT NULL REFERENCES tournament (id) ON DELETE CASCADE,
    event_id               UUID         NOT NULL REFERENCES event (id) ON DELETE CASCADE,
    kind                   VARCHAR(10)  NOT NULL,
    status                 VARCHAR(10)  NOT NULL,
    email                  VARCHAR(254) NOT NULL,
    first_name             VARCHAR(100),
    last_name              VARCHAR(100),
    gender                 VARCHAR(10),
    birth_date             DATE,
    club_id                UUID         REFERENCES club (id),
    phone                  VARCHAR(30),
    partner_first_name     VARCHAR(100),
    partner_last_name      VARCHAR(100),
    partner_gender         VARCHAR(10),
    partner_birth_date     DATE,
    partner_club_id        UUID         REFERENCES club (id),
    team_name              VARCHAR(100),
    submitted_at           TIMESTAMPTZ  NOT NULL,
    reviewed_at            TIMESTAMPTZ,
    rejection_reason       VARCHAR(500),
    registration_id        UUID         REFERENCES registration (id) ON DELETE SET NULL,
    team_id                UUID         REFERENCES team (id) ON DELETE SET NULL,
    CONSTRAINT registration_request_kind_check CHECK (kind IN ('PLAYER', 'PAIR', 'TEAM')),
    CONSTRAINT registration_request_status_check CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED')),
    CONSTRAINT registration_request_player_check CHECK ((kind = 'TEAM') = (first_name IS NULL)),
    CONSTRAINT registration_request_partner_check CHECK ((kind = 'PAIR') = (partner_first_name IS NOT NULL)),
    CONSTRAINT registration_request_team_check CHECK ((kind = 'TEAM') = (team_name IS NOT NULL))
);

CREATE INDEX registration_request_tournament_id_status_idx ON registration_request (tournament_id, status);
