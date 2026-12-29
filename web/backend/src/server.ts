import App from '@/app';
import validateEnv from '@utils/validateEnv';
import { SECRET_KEY, SESSION_MAX_AGE_MS } from '@config';
import { logger } from '@utils/logger';
import { sessionStoreVal, skapaSessionStore } from '@utils/session-store';
import { seedMocks } from '@services/mock-seed.service';
import { HealthController } from '@controllers/health.controller';
import { ForbundController } from '@controllers/forbund.controller';
import { CitizenAuthController } from '@controllers/citizen-auth.controller';
import { AdminAuthController } from '@controllers/admin-auth.controller';
import { MeController } from '@controllers/me.controller';
import { EngagementController } from '@controllers/engagement.controller';
import { ErrandController } from '@controllers/errand.controller';
import { TillstandController } from '@controllers/tillstand.controller';
import { AnlaggningController } from '@controllers/anlaggning.controller';
import { TillsynController } from '@controllers/tillsyn.controller';
import { RemissController } from '@controllers/remiss.controller';
import { DemoController } from '@controllers/demo.controller';
import { AndringController } from '@controllers/andring.controller';
import { OverklaganController } from '@controllers/overklagan.controller';
import { ArbeteController } from '@controllers/arbete.controller';
import { BehorighetController } from '@controllers/behorighet.controller';
import { EgensotningController } from '@controllers/egensotning.controller';
import { FaktureringController } from '@controllers/fakturering.controller';
import { StatistikController } from '@controllers/statistik.controller';

process.on('uncaughtException', err => {
  console.error('[UNCAUGHT EXCEPTION]', err.stack || err);
});

process.on('unhandledRejection', reason => {
  console.error('[UNHANDLED REJECTION]', reason);
});

validateEnv();

const controllers = [
  HealthController,
  ForbundController,
  CitizenAuthController,
  AdminAuthController,
  MeController,
  EngagementController,
  ErrandController,
  TillstandController,
  AnlaggningController,
  TillsynController,
  RemissController,
  DemoController,
  AndringController,
  OverklaganController,
  ArbeteController,
  BehorighetController,
  EgensotningController,
  FaktureringController,
  StatistikController,
];

const start = async () => {
  const val = sessionStoreVal();
  const sessionStore = await skapaSessionStore(val, {
    hemlighet: SECRET_KEY || 'change-me',
    ttlSekunder: SESSION_MAX_AGE_MS / 1000,
    logg: text => logger.error(text),
  });
  logger.info(`Inloggningarna sparas i: ${val.typ === 'file' ? val.katalog : val.typ}`);

  const app = new App(controllers, sessionStore);

  // Seed the citizen/employee mocks in the background; never block boot.
  void seedMocks();

  app.listen();
};

start().catch(err => {
  console.error(`[START] ${(err as Error).message}`);
  process.exit(1);
});
