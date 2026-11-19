import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateTourAccommodation} from '../src/services/tourAccommodationAllocation.js';

test('primary fills tour before accommodation, secondary fills remaining amounts',()=>{
  const lines=[{source:'boat',amount:4600},{source:'tent',amount:3900}],result=allocateTourAccommodation(lines,{method:'เงินสด',amount:3000},{method:'โอน',amount:5500});
  assert.deepEqual(result,[{source:'boat',amount:3000,paymentMethod:'เงินสด'},{source:'boat',amount:1600,paymentMethod:'โอน'},{source:'tent',amount:3900,paymentMethod:'โอน'}]);
});
test('primary remainder covers the accommodation; missing allocation defaults to primary',()=>{
  const lines=[{source:'boat',amount:4600},{source:'tent',amount:3900}];
  const result=allocateTourAccommodation(lines,{method:'สด',amount:4600},{method:'โอน',amount:3900});
  assert.deepEqual(result,[{source:'boat',amount:4600,paymentMethod:'สด'},{source:'tent',amount:3900,paymentMethod:'โอน'}]);
  assert.deepEqual(allocateTourAccommodation([{source:'boat',amount:100}],{method:'สด',amount:30},{method:'โอน',amount:20}).map(line=>[line.amount,line.paymentMethod]),[[30,'สด'],[20,'โอน'],[50,'สด']]);
});
test('allocation uses cents exactly and skips zero-valued lines',()=>{
  const result=allocateTourAccommodation([{source:'boat',amount:0},{source:'boat',amount:0.11},{source:'tent',amount:0.12}],{method:'สด',amount:0.15},{method:'โอน',amount:0.08});
  assert.deepEqual(result,[{source:'boat',amount:0.11,paymentMethod:'สด'},{source:'tent',amount:0.04,paymentMethod:'สด'},{source:'tent',amount:0.08,paymentMethod:'โอน'}]);
});
