import App from '@/app';
import validateEnv from '@utils/validateEnv';
import { seedMocks } from '@services/mock-seed.service';
import { HealthController } from '@controllers/health.controller';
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

const app = new App([
  HealthController,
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
]);

// Seed the citizen/employee mocks in the background; never block boot.
void seedMocks();

app.listen();
