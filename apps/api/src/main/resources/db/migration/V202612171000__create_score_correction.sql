-- Corrections of the score of finished matches: who, when, and the values before and after.
-- Rows are only ever added.

CREATE TABLE score_correction (
    id             UUID         PRIMARY KEY,
    match_id       UUID         NOT NULL REFERENCES match (id) ON DELETE CASCADE,
    author_id      UUID         NOT NULL REFERENCES user_account (id),
    corrected_at   TIMESTAMPTZ  NOT NULL,
    reason         VARCHAR(500),
    before_games_a INTEGER[]    NOT NULL,
    before_games_b INTEGER[]    NOT NULL,
    before_winner  VARCHAR(1)   NOT NULL,
    before_outcome VARCHAR(20)  NOT NULL,
    after_games_a  INTEGER[]    NOT NULL,
    after_games_b  INTEGER[]    NOT NULL,
    after_winner   VARCHAR(1)   NOT NULL,
    after_outcome  VARCHAR(20)  NOT NULL,
    CONSTRAINT score_correction_games_check CHECK (cardinality(before_games_a) = cardinality(before_games_b)
        AND cardinality(after_games_a) = cardinality(after_games_b)),
    CONSTRAINT score_correction_winner_check CHECK (before_winner IN ('A', 'B') AND after_winner IN ('A', 'B')),
    CONSTRAINT score_correction_outcome_check
        CHECK (before_outcome IN ('NORMAL', 'RETIRED') AND after_outcome IN ('NORMAL', 'RETIRED'))
);

CREATE INDEX score_correction_match_id_idx ON score_correction (match_id, corrected_at);
