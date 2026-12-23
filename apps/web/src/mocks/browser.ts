import { setupWorker } from 'msw/browser';
import { handlers } from './handlers';
import { loadDb, saveDb, watchOtherTabs } from './persist';

loadDb();
watchOtherTabs();

export const worker = setupWorker(...handlers);

worker.events.on('response:mocked', () => saveDb());
