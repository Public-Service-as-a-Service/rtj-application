import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { RedisStore } from 'connect-redis';
import session from 'express-session';
import { createClient } from 'redis';
import createFileStore from 'session-file-store';

/**
 * Var inloggningarna sparas. Samma val som i kommunens övriga web-app-repon (SESSION_STORE):
 *  - file   : krypterade filer bredvid ANLAGGNING_DATA, på volymen. Standard i drift. Överlever omstart, för en instans.
 *  - redis  : för flera instanser. Kräver REDIS_HOST.
 *  - memory : standard lokalt. Omstart loggar ut alla.
 */
export type SessionStoreTyp = 'file' | 'redis' | 'memory';
type Env = Record<string, string | undefined>;
type Logg = (text: string) => void;

const TYPER: readonly string[] = ['file', 'redis', 'memory'];
const REDIS_TIMEOUT_MS = 30_000;
const RENSA_VAR_SEKUND = 300;
const MINNS_UTLOGGNING_MS = 60_000;

export interface SessionStoreVal {
  typ: SessionStoreTyp;
  katalog: string;
  redis: { host: string; port: number; password?: string };
}

export const sessionStoreVal = (env: Env = process.env): SessionStoreVal => {
  const varde = (namn: string): string => (env[namn] ?? '').trim();
  const typ = varde('SESSION_STORE').toLowerCase() || (env.NODE_ENV === 'production' ? 'file' : 'memory');
  if (!TYPER.includes(typ)) throw new Error(`SESSION_STORE måste vara file, redis eller memory (är "${typ}")`);
  if (typ === 'redis' && !varde('REDIS_HOST')) throw new Error('SESSION_STORE=redis kräver REDIS_HOST');
  return {
    typ: typ as SessionStoreTyp,
    katalog: path.join(path.dirname(varde('ANLAGGNING_DATA') || path.join(process.cwd(), 'data', 'x')), 'sessioner'),
    redis: { host: varde('REDIS_HOST'), port: Number(varde('REDIS_PORT') || 6379), password: varde('REDIS_PASSWORD') || undefined },
  };
};

/**
 * Inloggningarna innehåller personnummer och krypteras därför med en nyckel som härleds ur SECRET_KEY (AES-256-GCM).
 * session-file-store har egen kryptering, men den räknar om nyckeln vid varje anrop och kastar ett fel som ingen fångar
 * när en fil inte går att läsa. Här blir en oläsbar inloggning null, det vill säga utloggad.
 */
export const sessionskrypto = (hemlighet: string) => {
  const nyckel = Buffer.from(hkdfSync('sha256', hemlighet, '', 'rtj-sessioner', 32));
  return {
    kryptera: (data: unknown): string => {
      const iv = randomBytes(12);
      const chiffer = createCipheriv('aes-256-gcm', nyckel, iv);
      const text = Buffer.concat([chiffer.update(JSON.stringify(data), 'utf8'), chiffer.final()]);
      return Buffer.concat([iv, chiffer.getAuthTag(), text]).toString('base64');
    },
    dekryptera: (text: string): any => {
      try {
        const data = Buffer.from(text, 'base64');
        const dechiffer = createDecipheriv('aes-256-gcm', nyckel, data.subarray(0, 12), { authTagLength: 16 });
        dechiffer.setAuthTag(data.subarray(12, 28));
        return JSON.parse(Buffer.concat([dechiffer.update(data.subarray(28)), dechiffer.final()]).toString('utf8'));
      } catch {
        return null;
      }
    },
  };
};

const skapaFillager = (katalog: string, hemlighet: string, ttlSekunder: number): session.Store => {
  fs.mkdirSync(katalog, { recursive: true, mode: 0o700 });
  fs.accessSync(katalog, fs.constants.W_OK);
  const { kryptera, dekryptera } = sessionskrypto(hemlighet);

  const lager: session.Store = new (createFileStore(session))({
    path: katalog,
    ttl: ttlSekunder,
    retries: 0,
    reapInterval: RENSA_VAR_SEKUND,
    encoder: kryptera,
    decoder: dekryptera,
    logFn: () => undefined,
  });

  // touch läser filen och skriver tillbaka den. Utan spärren kan ett samtidigt anrop återskapa en utloggad session.
  const utloggade = new Set<string>();
  const taBort = lager.destroy.bind(lager);
  const fornya = lager.touch!.bind(lager) as (sid: string, data: session.SessionData, klar: (err?: any) => void) => void;

  lager.destroy = (sid, klar) => {
    utloggade.add(sid);
    setTimeout(() => utloggade.delete(sid), MINNS_UTLOGGNING_MS).unref();
    taBort(sid, klar);
  };
  lager.touch = (sid: string, data: session.SessionData, klar?: (err?: any) => void) => {
    fornya(sid, data, err => {
      if (utloggade.has(sid)) return taBort(sid, () => klar?.());
      klar?.(err?.code === 'ENOENT' ? undefined : err);
    });
  };
  return lager;
};

const skapaRedislager = async (val: SessionStoreVal['redis'], hemlighet: string, ttlSekunder: number, logg: Logg): Promise<session.Store> => {
  const client = createClient({
    socket: { host: val.host, port: val.port, reconnectStrategy: forsok => Math.min(forsok * 100, 3000) },
    password: val.password,
    // Tappas anslutningen svarar tjänsten med fel direkt, i stället för att låta anropen vänta.
    disableOfflineQueue: true,
  });
  client.on('error', err => logg(`Redis: ${(err as Error).message}`));

  // Klienten försöker ansluta för evigt. Vid start ska fel inställningar i stället stoppa tjänsten.
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      client.connect(),
      new Promise<never>((_, avbryt) => {
        timer = setTimeout(() => avbryt(new Error(`Redis på ${val.host}:${val.port} svarar inte`)), REDIS_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    client.destroy();
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const { kryptera, dekryptera } = sessionskrypto(hemlighet);
  return new RedisStore({ client, prefix: 'rtj:sess:', ttl: ttlSekunder, serializer: { stringify: kryptera, parse: dekryptera } });
};

export const skapaSessionStore = async (
  val: SessionStoreVal,
  { hemlighet, ttlSekunder, logg }: { hemlighet: string; ttlSekunder: number; logg: Logg },
): Promise<session.Store> => {
  if (val.typ === 'redis') return skapaRedislager(val.redis, hemlighet, ttlSekunder, logg);
  if (val.typ === 'file') return skapaFillager(val.katalog, hemlighet, ttlSekunder);
  return new session.MemoryStore();
};
