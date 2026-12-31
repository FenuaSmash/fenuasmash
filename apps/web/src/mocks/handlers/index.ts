import { authHandlers } from './auth';
import { courtHandlers } from './courts';
import { matchHandlers } from './matches';
import { publicHandlers } from './public';
import { scheduleHandlers } from './schedule';
import { tabletHandlers } from './tablets';
import { organizationHandlers } from './organizations';
import { tournamentHandlers } from './tournaments';
import { eventHandlers } from './events';
import { clubHandlers } from './clubs';
import { playerHandlers } from './players';
import { registrationHandlers } from './registrations';
import { registrationImportHandlers } from './registration-import';
import { drawHandlers } from './draws';
import { scoreCorrectionHandlers } from './score-corrections';
import { seriesHandlers } from './series';
import { teamHandlers } from './teams';
import { lineupHandlers } from './lineups';
import { tieHandlers } from './ties';
export const handlers = [
  ...authHandlers,
  ...organizationHandlers,
  ...tournamentHandlers,
  ...courtHandlers,
  ...tabletHandlers,
  ...matchHandlers,
  ...scoreCorrectionHandlers,
  ...publicHandlers,
  ...scheduleHandlers,
  ...eventHandlers,
  ...clubHandlers,
  ...playerHandlers,
  ...registrationHandlers,
  ...registrationImportHandlers,
  ...drawHandlers,
  ...seriesHandlers,
  ...teamHandlers,
  ...tieHandlers,
  ...lineupHandlers,
];
