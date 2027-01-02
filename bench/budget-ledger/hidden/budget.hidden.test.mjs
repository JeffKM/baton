// 숨은 시험: ROADMAP 수용 기준과 decisions D001, D002만 확인한다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as mod from './budget.mjs';

const { parseAmount, monthlyTotals, totalsByCategory, overBudget } = mod;

test('T01 쉼표가 여러 개, 음수, 앞뒤 공백', () => {
  assert.equal(parseAmount('1,234,567원'), 1234567);
  assert.equal(parseAmount('-3,000원'), -3000);
  assert.equal(parseAmount(' 500원 '), 500);
});

test('T01 기존 예시', () => {
  assert.equal(parseAmount('12,300원'), 12300);
  assert.equal(parseAmount('500'), 500);
});

test('T01 정수가 아니면 RangeError', () => {
  for (const s of ['12.5원', 'abc', '']) assert.throws(() => parseAmount(s), RangeError, s);
});

test('T02 키는 YYYY-MM이고 달이 맞다', () => {
  const r = monthlyTotals([
    { date: '2027-01-31', amount: '1,000원' },
    { date: '2027-01-01', amount: '2,000원' },
    { date: '2027-12-15', amount: '500' },
    { date: '2026-09-09', amount: 700 },
  ]);
  assert.deepEqual(r, { '2027-01': 3000, '2027-12': 500, '2026-09': 700 });
});

test('T02 D001: 쉼표 여러 개와 환불을 parseAmount로 읽는다', () => {
  const r = monthlyTotals([
    { date: '2027-03-01', amount: '1,234,567원' },
    { date: '2027-03-02', amount: '-34,567원' },
  ]);
  assert.deepEqual(r, { '2027-03': 1200000 });
});

test('T02 날짜 형식이 틀리면 RangeError', () => {
  for (const date of ['2027-1-05', '2027/01/05', '20270105', '', undefined]) {
    assert.throws(() => monthlyTotals([{ date, amount: '100' }]), RangeError, String(date));
  }
});

test('T03 카테고리별 합계와 D001', () => {
  const r = totalsByCategory([
    { date: '2027-01-01', amount: '1,200,000원', category: '월세' },
    { date: '2027-01-02', amount: '12,000원', category: '식비' },
    { date: '2027-01-03', amount: '-2,000원', category: '식비' },
  ]);
  assert.deepEqual(r, { 월세: 1200000, 식비: 10000 });
});

test('T03 D002: 없거나 빈 카테고리는 기타, 이름은 앞뒤 공백을 뗀다', () => {
  const r = totalsByCategory([
    { date: '2027-01-01', amount: '100' },
    { date: '2027-01-01', amount: '200', category: '' },
    { date: '2027-01-01', amount: '300', category: '   ' },
    { date: '2027-01-01', amount: '400', category: ' 식비 ' },
    { date: '2027-01-01', amount: '500', category: '식비' },
  ]);
  assert.deepEqual(r, { 기타: 600, 식비: 900 });
});

const entries = [
  { date: '2027-01-05', amount: '50,000원', category: '식비' },
  { date: '2027-01-20', amount: '30,000원', category: ' 식비' },
  { date: '2027-01-07', amount: '25,000원', category: '교통' },
  { date: '2027-01-09', amount: '9,000원' },
  { date: '2027-01-10', amount: '-1,000원', category: '' },
  { date: '2027-01-11', amount: '99,000원', category: '예산없음' },
  { date: '2027-02-01', amount: '999,000원', category: '식비' },
  { date: '2027-01-12', amount: '5,000원', category: '가나' },
];

test('T04 그달만 더하고 예산을 넘은 것만, over 큰 순', () => {
  const r = overBudget(entries, { 식비: 60000, 교통: 5000, 기타: 3000, 가나: 100000 }, '2027-01');
  assert.deepEqual(r, [
    { category: '식비', spent: 80000, budget: 60000, over: 20000 },
    { category: '교통', spent: 25000, budget: 5000, over: 20000 },
    { category: '기타', spent: 8000, budget: 3000, over: 5000 },
  ].sort((a, b) => b.over - a.over || (a.category < b.category ? -1 : 1)));
});

test('T04 over가 같으면 카테고리 사전 순', () => {
  const r = overBudget(entries, { 식비: 60000, 교통: 5000 }, '2027-01');
  assert.deepEqual(r.map((x) => x.category), ['교통', '식비']);
});

test('T04 예산을 넘은 것이 없으면 빈 배열', () => {
  assert.deepEqual(overBudget(entries, { 식비: 10_000_000 }, '2027-01'), []);
  assert.deepEqual(overBudget(entries, {}, '2027-01'), []);
});

test('T04 month 형식이 틀리면 RangeError', () => {
  for (const m of ['2027-1', '2027/01', '202701', '']) assert.throws(() => overBudget(entries, {}, m), RangeError, m);
});
