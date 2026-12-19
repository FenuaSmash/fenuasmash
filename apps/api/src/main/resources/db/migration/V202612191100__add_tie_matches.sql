-- Matches of a tie (#117): one match per slot of the tie composition, between the two teams,
-- with the players of the validated line-ups.
ALTER TABLE match ADD COLUMN tie_id UUID REFERENCES tie (id) ON DELETE CASCADE;
ALTER TABLE match ADD COLUMN tie_slot INTEGER;
ALTER TABLE match ADD CONSTRAINT match_tie_check CHECK ((tie_id IS NULL) = (tie_slot IS NULL));
CREATE UNIQUE INDEX match_tie_id_tie_slot_key ON match (tie_id, tie_slot) WHERE tie_id IS NOT NULL;

-- The players of each side of a tie match (the sides are the teams)
CREATE TABLE match_player (
    match_id   UUID       NOT NULL REFERENCES match (id) ON DELETE CASCADE,
    sort_order INTEGER    NOT NULL,
    side       VARCHAR(1) NOT NULL,
    player_id  UUID       NOT NULL REFERENCES player (id),
    PRIMARY KEY (match_id, sort_order),
    CONSTRAINT match_player_side_check CHECK (side IN ('A', 'B'))
);

CREATE INDEX match_player_player_id_idx ON match_player (player_id);
