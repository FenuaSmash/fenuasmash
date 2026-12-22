-- Daily playing hours of a tournament (#128): no match starts before the start of the day
-- nor ends after its end, in the time zone of the venue.
CREATE TABLE schedule_playing_hours (
    tournament_id UUID        PRIMARY KEY REFERENCES tournament (id) ON DELETE CASCADE,
    day_start     TIME        NOT NULL,
    day_end       TIME        NOT NULL,
    time_zone     VARCHAR(50) NOT NULL,
    CONSTRAINT schedule_playing_hours_order_check CHECK (day_end > day_start)
);
