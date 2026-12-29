import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kommunForFastighet } from '../src/utils/kommun.ts';

const KOMMUNER = ['Upplands Väsby', 'Upplands-Bro', 'Knivsta', 'Ånge'];

test('kommunen är början av fastighetsbeteckningen, även med flera ord', () => {
  assert.equal(kommunForFastighet('UPPLANDS VÄSBY VILUNDA 1:1', KOMMUNER), 'Upplands Väsby');
  assert.equal(kommunForFastighet('  upplands   väsby\tVilunda 1:1', KOMMUNER), 'Upplands Väsby');
  assert.equal(kommunForFastighet('Upplands-Bro Kungsängen 1:1', KOMMUNER), 'Upplands-Bro');
  assert.equal(kommunForFastighet('ÅNGE ÅNGE 4:67', KOMMUNER), 'Ånge');
  assert.equal(kommunForFastighet('Knivsta', KOMMUNER), 'Knivsta');
});

test('en del av ett kommunnamn räcker inte', () => {
  for (const b of ['UPPLANDS VILUNDA 1:1', 'KNIVSTABY 1:1', 'BYN KNIVSTA 1:1', '', '  ', undefined, null]) {
    assert.equal(kommunForFastighet(b, KOMMUNER), undefined);
  }
});
