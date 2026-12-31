export type IsoDate = string;

export type Discipline = 'MS' | 'WS' | 'MD' | 'WD' | 'XD' | 'OD';
export type CategoryType = 'OPEN' | 'AGE' | 'LEVEL';

export type Organization = {
  id: string;
  name: string;
  createdAt: IsoDate;
};

export type Tournament = {
  id: string;
  organizationId: string;
  name: string;
  startsAt: IsoDate;
  endsAt: IsoDate;
  minimumRestMinutes: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  competitionType?: CompetitionType;
  drawFormat?: DrawFormat;
  playMode?: PlayMode;
  scoring?: ScoringRules;
  disciplines?: Discipline[];
  forbiddenCombinations?: [Discipline, Discipline][];
  relayStep?: number | null;
  averageMatchMinutes?: number;
  convocationLeadMinutes?: number;
  warmupMinutes?: number;
  publicVisibility?: PublicVisibility;
};

export type PublicVisibility = 'ON_PUBLISH' | 'AT_START';

export type Gender = 'MALE' | 'FEMALE';

export type Club = {
  id: string;
  name: string;
  city: string;
  address: string | null;
  email: string | null;
  phone: string | null;
  logoUrl: string | null;
};

export type ClubSummary = Pick<Club, 'id' | 'name' | 'logoUrl'>;

export type Ranking = {
  points: number | null;
  position: number | null;
};

export type PlayerRankings = {
  singles: Ranking;
  doubles: Ranking;
  mixed: Ranking;
};

export type Player = {
  id: string;
  firstName: string;
  lastName: string;
  gender: Gender;
  birthDate: string;
  club: ClubSummary;
  licenseNumber: string | null;
  email: string | null;
  phone: string | null;
  rankings: PlayerRankings;
};

export type PlayerPage = {
  items: Player[];
  page: number;
  size: number;
  totalItems: number;
};

export type Event = {
  id: string;
  tournamentId: string;
  name: string;
  discipline: Discipline;
  categoryType: CategoryType;
  categoryLabel: string | null;
  plannedDate: IsoDate | null;
  plannedEndDate?: IsoDate | null;
  thirdPlaceMatch?: boolean;
  maxEntries: number | null;
  minBirthYear: number | null;
  maxBirthYear: number | null;
  poolCount: number | null;
  poolSize: number | null;
  qualifiersPerPool: number | null;
  parentEventId: string | null;
};
export type Entry = {
  id: string;
  eventId: string;
};

export type EntryWithPlayers = Entry & {
  players: { entryId: string; playerId: string; player: Player }[];
};

export type Court = {
  id: string;
  tournamentId: string;
  number: number;
  active: boolean;
};

export type CompetitionType = 'INDIVIDUAL' | 'TEAM';
export type DrawFormat = 'SINGLE_ELIMINATION' | 'POOLS_THEN_ELIMINATION' | 'SINGLE_POOL';
export type PlayMode = 'SETS' | 'RELAY';

export type TeamRosterRule = 'ANY_CLUB' | 'TEAM_CLUB';
export type TieMatchOrder = 'FIXED' | 'REST';
export type TieBreak =
  'HEAD_TO_HEAD' | 'MATCHES_DIFFERENCE' | 'GAMES_DIFFERENCE' | 'POINTS_DIFFERENCE';

export type TiePoints = { win: number; draw: number; loss: number; forfeit: number };

export type TieSlot = { slot: number; discipline: Discipline; label: string };

export type TeamRules = {
  tournamentId: string;
  minPlayers: number;
  maxPlayers: number;
  minWomen: number;
  minMen: number;
  maxWomen: number | null;
  maxMen: number | null;
  slots: TieSlot[];
  maxMatchesPerPlayer: number | null;
  strengthOrder: boolean;
  lineupDeadlineMinutes: number;
  rosterRule: TeamRosterRule;
  disciplineGenders: boolean;
  forbiddenCombinations: [Discipline, Discipline][];
  matchOrder: TieMatchOrder;
  simultaneousMatches: boolean;
  maxCourtsPerTie: number | null;
  tiePoints: TiePoints;
  tieBreaks: TieBreak[];
  locked: boolean;
};

export type TeamRulesRequest = Omit<TeamRules, 'tournamentId' | 'slots' | 'locked'> & {
  slots: Discipline[];
};

export type TeamIssueCode =
  | 'TEAM_SIZE'
  | 'NOT_ENOUGH_WOMEN'
  | 'NOT_ENOUGH_MEN'
  | 'TOO_MANY_WOMEN'
  | 'TOO_MANY_MEN'
  | 'PLAYER_NOT_IN_TEAM_CLUB';

export type LineupIssue = {
  code: string;
  slot: number | null;
  playerId: string | null;
  message: string;
};

export type CaptainStatus = 'INVITED' | 'ACTIVE';

export type TeamCaptain = {
  email: string;
  playerId: string | null;
  status: CaptainStatus;
  invitedAt: IsoDate;
};

export type Team = {
  id: string;
  tournamentId: string;
  eventId: string;
  name: string;
  clubId: string | null;
  clubName: string | null;
  managerAccountId: string | null;
  captain: TeamCaptain | null;
  playerCount: number;
  strength: number | null;
  strengthOverride: number | null;
  issues: LineupIssue[];
  players: PlayerSummary[] | null;
  createdAt: IsoDate;
};

export type TeamRequest = {
  name: string;
  clubId: string | null;
  strengthOverride?: number | null;
};

export type CaptainRequest = { playerId: string | null; email: string | null };

export type ScoringRules = {
  gamesToWin: number;
  pointsToWin: number;
  twoPointLead: boolean;
  pointCap: number | null;
};

export type RegistrationStatus = 'CONFIRMED' | 'PENDING_PARTNER' | 'LOOKING_FOR_PARTNER';

export type PlayerSummary = Pick<
  Player,
  'id' | 'firstName' | 'lastName' | 'gender' | 'birthDate' | 'licenseNumber' | 'rankings'
> & { clubName: string };

export type Registration = {
  id: string;
  tournamentId: string;
  eventId: string;
  status: RegistrationStatus;
  player: PlayerSummary;
  partner: PlayerSummary | null;
  registeredAt: IsoDate;
  createdAt: IsoDate;
};

export type DrawStatus = 'DRAFT' | 'PUBLISHED';

export type DrawEntry = {
  registrationId: string;
  seed: number | null;
  points: number | null;
  player: PlayerSummary | null;
  partner: PlayerSummary | null;
  team?: TeamRef | null;
};

export type Pool = {
  name: string;
  qualifiers: number;
  entries: DrawEntry[];
};

export type PoolQualifier = { pool: string; rank: number };

export type BracketSlot = {
  position: number;
  entry: DrawEntry | null;
  qualifier: PoolQualifier | null;
  bye: boolean;
};

export type Bracket = {
  size: number;
  slots: BracketSlot[];
};

export type PoolStandingRow = {
  rank: number;
  registrationId: string;
  played: number;
  won: number;
  lost: number;
  gamesWon: number;
  gamesLost: number;
  pointsWon: number;
  pointsLost: number;
  decidedByLot: boolean;
  drawn?: number;
  tiePoints?: number;
  matchesWon?: number;
  matchesLost?: number;
};

export type PoolStanding = {
  pool: string;
  qualifiers: number;
  complete: boolean;
  rows: PoolStandingRow[];
};

export type Draw = {
  eventId: string;
  status: DrawStatus;
  seedCount: number;
  pools: Pool[];
  bracket: Bracket | null;
  excludedRegistrationIds: string[];
  createdAt: IsoDate;
  publishedAt: IsoDate | null;
};

export type DrawSettings = {
  poolCount: number | null;
  qualifiersPerPool: number | null;
  seedCount: number | null;
};

export type DrawSlotRef = { pool: string; index: number } | { position: number };

export type SeriesSplit = { label: string; registrationIds: string[] };
export type SeriesSplitRequest = { series: SeriesSplit[] };
export type SeriesSplitResult = { events: Event[] };

export type UserRole = 'ADMIN' | 'ORGANIZER' | 'CLUB' | 'PLAYER' | 'TEAM_MANAGER';
export type LoginRequest = { email: string; password: string };
export type LoginResponse = { accessToken: string; tokenType: 'Bearer'; expiresAt: IsoDate };
export type CurrentUser = {
  id: string;
  email: string;
  role: UserRole;
  organizationId: string | null;
};

export type PairingCode = { code: string; courtId: string; expiresAt: IsoDate };
export type Tablet = {
  id: string;
  courtId: string;
  courtNumber: number;
  deviceName: string | null;
  pairedAt: IsoDate;
  lastSeenAt: IsoDate;
  revokedAt: IsoDate | null;
};
export type PairTabletResponse = {
  tabletId: string;
  accessToken: string;
  tokenType: 'Bearer';
  court: Court;
};

export type MatchStatus =
  | 'SCHEDULED'
  | 'READY'
  | 'CALLED'
  | 'WARMUP'
  | 'IN_PROGRESS'
  | 'AWAITING_SCORE'
  | 'FINISHED'
  | 'CANCELLED'
  | 'WALKOVER';
export type MatchSide = 'A' | 'B';
export type MatchOutcome = 'NORMAL' | 'RETIRED' | 'WALKOVER';
export type Match = {
  id: string;
  tournamentId: string;
  eventId: string;
  round: number | null;
  sideA: string | null;
  sideB: string | null;
  courtId: string | null;
  status: MatchStatus;
  winner: MatchSide | null;
  outcome: MatchOutcome | null;
  stateVersion: number;
  startedAt: IsoDate | null;
  endedAt: IsoDate | null;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  number?: number | null;
  bracketPosition?: number | null;
  phase?: MatchPhase | null;
  pool?: string | null;
  sourceA?: MatchSource | null;
  sourceB?: MatchSource | null;
  plannedStartAt?: IsoDate | null;
  plannedCourtId?: string | null;
  score?: MatchScore | null;
  calledAt?: IsoDate | null;
  umpire?: string | null;
  serviceJudge?: string | null;
  tieId?: string | null;
  tieSlot?: number | null;
  relayStart?: GameScore | null;
  relayTarget?: number | null;
  playersA?: string[] | null;
  playersB?: string[] | null;
};
export type GameScore = { a: number; b: number };
export type MatchScore = { games: GameScore[]; winner: MatchSide | null };
export type PublicPlayer = { firstName: string; lastName: string; clubName: string };
export type PublicEntry = { registrationId: string; eventId: string; players: PublicPlayer[] };
export type MatchPhase = 'POOL' | 'KNOCKOUT' | 'THIRD_PLACE';
export type MatchSource =
  | { kind: 'POOL_RANK'; pool: string; rank: number }
  | { kind: 'WINNER'; matchId: string }
  | { kind: 'LOSER'; matchId: string };
export type CorrectScoreRequest = {
  stateVersion: number;
  games: GameScore[];
  outcome: 'NORMAL' | 'RETIRED';
  winner?: MatchSide | null;
  reason?: string | null;
};
export type MatchResult = {
  games: GameScore[];
  winner: MatchSide;
  outcome: 'NORMAL' | 'RETIRED';
};
export type ScoreCorrection = {
  id: string;
  matchId: string;
  author: { id: string; email: string };
  correctedAt: IsoDate;
  reason: string | null;
  before: MatchResult;
  after: MatchResult;
};
export type QueuedMatch = { match: Match; available: boolean };
export type CourtAssignment = { court: Court; match: Match | null };
export type CreateMatchRequest = {
  round: number | null;
  sideA: string | null;
  sideB: string | null;
};
export type ChangeMatchStatusRequest = {
  status: MatchStatus;
  stateVersion: number;
  winner?: MatchSide | null;
  outcome?: 'NORMAL' | 'RETIRED' | null;
  games?: GameScore[];
};
export type MatchOfficialsRequest = {
  stateVersion: number;
  umpire: string | null;
  serviceJudge: string | null;
};

export type ScheduleStatus = 'NOT_GENERATED' | 'DRAFT' | 'PUBLISHED';
export type ScheduleWarning =
  | { code: 'NO_SLOT'; eventId: string }
  | { code: 'OUTSIDE_SLOT'; eventId: string; count: number }
  | { code: 'REST_TOO_SHORT'; matchId: string }
  | { code: 'ORDER'; matchId: string }
  | { code: 'UNSCHEDULED'; count: number };
export type ScheduleStage = 'KNOCKOUT' | 'QUARTER' | 'SEMI' | 'FINAL';
export type ScheduleStageStart = { stage: ScheduleStage; at: IsoDate };
export type ScheduleEventSetting = {
  eventId: string;
  offsetSlots: number;
  startAt?: IsoDate | null;
  stageStarts?: ScheduleStageStart[];
};
export type ScheduleEvent = ScheduleEventSetting & {
  matchCount: number;
  firstStartAt: IsoDate | null;
  lastEndAt: IsoDate | null;
};
export type ScheduleGenerateRequest = { events?: ScheduleEventSetting[] };
export type Schedule = {
  tournamentId: string;
  status: ScheduleStatus;
  events: ScheduleEvent[];
  generatedAt: IsoDate | null;
  publishedAt: IsoDate | null;
  firstStartAt: IsoDate | null;
  lastEndAt: IsoDate | null;
  warnings: ScheduleWarning[];
};
export type ScheduleMoveRequest = { matchId: string; plannedStartAt: IsoDate; courtId: string };

export type TeamRef = { id: string; name: string; clubName?: string | null };

export type TieSource =
  { kind: 'POOL_RANK'; pool: string; rank: number } | { kind: 'WINNER' | 'LOSER'; tieId: string };

export type TieStatus = 'SCHEDULED' | 'READY' | 'IN_PROGRESS' | 'FINISHED' | 'LEVEL';
export type TieOutcome = 'WIN' | 'DRAW' | 'WALKOVER' | 'DECIDED';
export type LineupStatus = 'DRAFT' | 'SUBMITTED' | 'VALIDATED' | 'REJECTED';
export type TieOrderWarning = { slot: number; playerId: string; restMinutes: number };

export type Tie = {
  id: string;
  tournamentId: string;
  eventId: string;
  number: number | null;
  teamA: TeamRef | null;
  teamB: TeamRef | null;
  sourceA: TieSource | null;
  sourceB: TieSource | null;
  round: number | null;
  pool: string | null;
  bracketPosition: number | null;
  phase: MatchPhase | null;
  status: TieStatus;
  startsAt: IsoDate | null;
  plannedCourtIds: string[];
  maxCourts: number | null;
  lineupDeadline: IsoDate | null;
  lineupA: LineupStatus | null;
  lineupB: LineupStatus | null;
  lineupsPublishedAt: IsoDate | null;
  order: number[];
  orderWarnings: TieOrderWarning[];
  matchCount: number;
  pointsA: number;
  pointsB: number;
  winner: MatchSide | null;
  outcome: TieOutcome | null;
  matchesWonA: number;
  matchesWonB: number;
  gamesWonA: number;
  gamesWonB: number;
  rallyPointsA: number;
  rallyPointsB: number;
  createdAt: IsoDate;
};

export type LineupPlayer = Pick<Player, 'id' | 'firstName' | 'lastName' | 'gender'>;

export type TieMatch = {
  slot: number;
  discipline: Discipline;
  label: string;
  match: Match;
  playersA: LineupPlayer[];
  playersB: LineupPlayer[];
};

export type LineupSlot = TieSlot & { players: LineupPlayer[] };

export type Lineup = {
  tieId: string;
  teamId: string;
  status: LineupStatus;
  slots: LineupSlot[];
  submittedAt: IsoDate | null;
  reviewedAt: IsoDate | null;
  rejectionReason: string | null;
  reopenedUntil: IsoDate | null;
  updatedBy: 'CAPTAIN' | 'ORGANIZER' | null;
};

export type LineupRequest = {
  slots: { slot: number; playerIds: string[] }[];
  submit?: boolean;
};

export type UpdateTieRequest = {
  startsAt?: IsoDate;
  maxCourts?: number | null;
  plannedCourtIds?: string[];
};
