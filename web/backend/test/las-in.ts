import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/**
 * Läser in moduler som använder alias (@config, @services/...) så att tjänsterna kan testas som de körs.
 * Miljövariablerna läses när modulen laddas och måste därför vara satta innan.
 */
export function lasIn<T>(modul: string): T {
  const require = createRequire(import.meta.url);
  const projekt = fileURLToPath(new URL('../tsconfig.json', import.meta.url));
  process.env.TS_NODE_PROJECT = projekt;
  require('ts-node').register({ transpileOnly: true, project: projekt });
  require('tsconfig-paths/register');
  require('reflect-metadata');
  return require(`../src/${modul}`) as T;
}
