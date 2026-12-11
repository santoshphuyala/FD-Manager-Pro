const test = require('node:test');
const assert = require('node:assert/strict');

require('../js/bs-calendar-data.js');
const calendar = require('../js/nepali-calendar.js');
const { calculateBSPayoutSchedule } = require('../js/interest-schedule.js');

test('monthly payouts land on BS month-ends and include a maturity stub when needed', () => {
    const start = calendar.bsToAd(2083, 1, 5);
    const maturity = calendar.bsToAd(2083, 4, 15);
    const schedule = calculateBSPayoutSchedule(100000, 10, start, maturity, 'monthly');
    const expectedMonthEnds = [1, 2, 3].map(month => {
        const length = calendar.getBSMonthLength(2083, month);
        return calendar.bsToAd(2083, month, length);
    });
    assert.deepEqual(schedule.rows.slice(0, 3).map(row => row.endDate), expectedMonthEnds);
    assert.deepEqual(schedule.rows.slice(0, 3).map(row => row.bs.day), [
        calendar.getBSMonthLength(2083, 1),
        calendar.getBSMonthLength(2083, 2),
        calendar.getBSMonthLength(2083, 3)
    ]);
    assert.equal(schedule.rows.at(-1).endDate, maturity);
    assert.match(schedule.rows.at(-1).boundaryLabel, /Maturity settlement/);
    const exactDays = Math.round((Date.parse(`${maturity}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000);
    assert.equal(schedule.totalDays, exactDays);
    assert.equal(schedule.rows.reduce((sum, row) => sum + row.days, 0), exactDays);
});

test('quarterly schedule uses Ashadh, Ashwin, Poush and Chaitra rather than Gregorian quarters', () => {
    const start = calendar.bsToAd(2083, 1, 1);
    const maturity = calendar.bsToAd(2084, 1, 1);
    const schedule = calculateBSPayoutSchedule(100000, 10, start, maturity, 'quarterly');
    const payoutRows = schedule.rows.slice(0, 4);
    assert.deepEqual(payoutRows.map(row => row.bs.month), [3, 6, 9, 12]);
    assert.deepEqual(payoutRows.map(row => row.bs.year), [2083, 2083, 2083, 2083]);
    assert.ok(payoutRows.every(row => row.bs.day === calendar.getBSMonthLength(row.bs.year, row.bs.month)));
    assert.equal(schedule.rows.at(-1).endDate, maturity);
    assert.match(schedule.rows.at(-1).boundaryLabel, /Maturity settlement/);
    assert.ok(Math.abs(schedule.totalInterest - 10000) < 0.05);
    assert.equal(schedule.dayCountBasis, 365);
});

test('a maturity on a BS quarter boundary is not duplicated', () => {
    const start = calendar.bsToAd(2083, 1, 1);
    const monthLength = calendar.getBSMonthLength(2083, 9);
    const maturity = calendar.bsToAd(2083, 9, monthLength);
    const schedule = calculateBSPayoutSchedule(250000, 8, start, maturity, 'quarterly');
    assert.equal(schedule.rows.length, 3);
    assert.deepEqual(schedule.rows.map(row => row.bs.month), [3, 6, 9]);
    assert.equal(schedule.rows.at(-1).endDate, maturity);
});

test('invalid periods and dates outside the supplied BS calendar are rejected', () => {
    assert.throws(() => calculateBSPayoutSchedule(1000, 8, '2026-04-14', '2026-04-14', 'monthly'), /maturity must be after/i);
    assert.throws(() => calculateBSPayoutSchedule(1000, 8, '1800-01-01', '1801-01-01', 'monthly'), /calendar range/i);
});
