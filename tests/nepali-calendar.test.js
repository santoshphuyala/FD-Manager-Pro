const test = require('node:test');
const assert = require('node:assert/strict');

require('../js/bs-calendar-data.js');
const calendar = require('../js/nepali-calendar.js');

test('BS and AD anchor dates convert in both directions', () => {
    assert.equal(calendar.bsToAd(2000, 1, 1), '1943-04-14');
    assert.deepEqual(calendar.adToBs('1943-04-14'), {
        year: 2000,
        month: 1,
        day: 1,
        tier: 'attested',
        ad: '1943-04-14'
    });
    assert.equal(calendar.bsToAd(2082, 1, 1), '2025-04-14');
    assert.equal(calendar.bsToAd(2083, 1, 1), '2026-04-14');
});

test('conversion round-trips every month boundary in the supplied range', () => {
    for (let year = 2000; year <= 2199; year += 1) {
        for (let month = 1; month <= 12; month += 1) {
            const lastDay = calendar.getBSMonthLength(year, month);
            const dates = [1, lastDay];
            for (const day of dates) {
                const ad = calendar.bsToAd(year, month, day);
                const bs = calendar.adToBs(ad);
                assert.deepEqual([bs.year, bs.month, bs.day], [year, month, day], `${year}-${month}-${day}`);
            }
        }
    }
});

test('invalid and out-of-range dates are rejected without normalization', () => {
    assert.equal(calendar.bsToAd(1999, 12, 30), null);
    assert.equal(calendar.bsToAd(2200, 1, 1), null);
    assert.equal(calendar.bsToAd(2083, 13, 1), null);
    assert.equal(calendar.bsToAd(2083, 1, 32), null);
    assert.equal(calendar.adToBs('1943-04-13'), null);
    assert.equal(calendar.adToBs('2143-04-16'), null);
    assert.equal(calendar.adToBs('2026-02-30'), null);
});

test('Nepali digits and both common date-entry orders are parsed', () => {
    assert.equal(calendar.parseEditorDate('२०८३-०१-०१', 'BS'), '2026-04-14');
    assert.equal(calendar.parseEditorDate('2083/01/01', 'BS'), '2026-04-14');
    assert.equal(calendar.parseEditorDate('2083-01-01 BS', 'BS'), '2026-04-14');
    assert.equal(calendar.parseEditorDate('14/04/2026 AD', 'AD'), '2026-04-14');
    assert.equal(calendar.parseEditorDate('14/04/2026', 'AD'), '2026-04-14');
    assert.equal(calendar.parseEditorDate('2026-04-14', 'AD'), '2026-04-14');
    assert.equal(calendar.parseEditorDate('2083-13-01', 'BS'), null);
});

test('calendar tier metadata distinguishes attested years from projections', () => {
    assert.equal(calendar.getYearTier(2083), 'attested');
    assert.equal(calendar.getYearTier(2084), 'corroborated_projection');
    assert.equal(calendar.getYearTier(2085), 'projection');
    assert.equal(calendar.getYearTier(2100), 'extrapolation');
    assert.match(calendar.getTierNotice(2100), /indicative only/i);
});

test('Nepal fiscal years run from 1 Shrawan through the end of Ashadh', () => {
    const fiscalYear = calendar.getNepaliFiscalYear('2026-12-11');
    assert.equal(fiscalYear.label, '2083/84 BS');
    assert.equal(calendar.adToBs(fiscalYear.startDate).month, 4);
    assert.equal(calendar.adToBs(fiscalYear.startDate).day, 1);
    assert.equal(calendar.adToBs(fiscalYear.endDate).year, 2084);
    assert.equal(calendar.adToBs(fiscalYear.endDate).month, 3);
});

test('date display follows the selected calendar preference', () => {
    calendar.setCalendarMode('BS');
    assert.equal(calendar.formatDateForCalendar('2026-04-14'), '2083-01-01 BS');
    calendar.setCalendarMode('AD');
    assert.equal(calendar.formatDateForCalendar('2026-04-14'), '14/04/2026');
});
