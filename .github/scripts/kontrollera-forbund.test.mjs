import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hitta, ordFor } from './kontrollera-forbund.mjs';

const ord = ordFor('medelpad', `namn: Räddningstjänsten Medelpad
formelltNamn: Medelpads Räddningstjänstförbund
kortnamn: MRF
vardkommun: "2281"
avsandare: noreply@sundsvall.se
polisensEpost: registrator.nord@polisen.se
kommuner:
  - namn: Sundsvall
    lansstyrelseKortnamn: Länsstyrelsen Västernorrland
  - namn: Upplands Väsby
    lansstyrelseKortnamn: Länsstyrelsen Stockholm
`);
const ordI = text => hitta(text, ord).map(f => f.ord);

test('uppgifter om ett förbund hittas', () => {
  for (const [rad, traff] of [
    ['const k = "Sundsvall";', 'Sundsvall'],
    ['"Sundsvalls kommun"', 'Sundsvall'],
    ['beteckning: "UPPLANDS VÄSBY VILUNDA 1:1"', 'Upplands Väsby'],
    ['Länsstyrelsen i Västernorrlands län', 'Västernorrland'],
    ['https://rtjmedelpad.se', 'medelpad'],
    ['till: "miljonamnden@sundsvall.se"', 'sundsvall.se'],
    ["const MUNI = '2281';", '2281'],
    ['<p>registrator.nord@polisen.se</p>', 'registrator.nord@polisen.se'],
    ['const kategori = "MRF";', 'MRF'],
  ]) assert.deepEqual(ordI(rad), [traff], rad);
});

test('raden pekas ut', () => {
  assert.deepEqual(hitta('a\nb = "Sundsvall"', ord), [{ rad: 2, ord: 'Sundsvall', text: 'b = "Sundsvall"' }]);
});

test('paketnamn, kommentarer, exempel och demodata släpps igenom', () => {
  for (const text of [
    'package se.sundsvall.rtjmanagement;',
    'import x from "@sundsvallskommun/bibliotek";',
    '// Som i Sundsvall',
    '/**\n * Som i Sundsvall\n */',
    '<!-- Sundsvall\n och Medelpad -->',
    'const a = 1; // Sundsvall',
    '@Schema(description = "Ort", examples = "Sundsvall")',
    'throw new Error("Ange FORBUND, till exempel medelpad");',
    'forbund: medelpad',
    '// demodata: start\nconst ort = "Sundsvall";\n// demodata: slut',
    'const id = 122810;',
  ]) assert.deepEqual(ordI(text), [], text);
});

test('text efter en kommentar eller demodata kontrolleras', () => {
  assert.deepEqual(ordI('/* a */\nconst ort = "Sundsvall";'), ['Sundsvall']);
  assert.deepEqual(ordI('// demodata: start\n// demodata: slut\nconst ort = "Sundsvall";'), ['Sundsvall']);
  assert.deepEqual(ordI('@Schema(description = "Sundsvall", examples = "x")'), ['Sundsvall']);
  assert.deepEqual(ordI('url: "https://sundsvall.se" # adress'), ['sundsvall.se']);
});

test('demodata som aldrig avslutas och en fil utan kommuner ger fel', () => {
  assert.deepEqual(ordI('// demodata: start\nconst ort = "Sundsvall";'), ['demodata: start']);
  assert.throws(() => ordFor('ny', 'namn: Ny\n'), /inga kommuner i forbund\/ny\.yml/);
});
