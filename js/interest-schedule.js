// BS calendar-based payout schedules for whole-term FD estimates.
// Monthly payouts follow each BS month-end. Quarterly payouts are at Ashadh,
// Ashwin, Poush, and Chaitra month-ends (not Gregorian quarter-ends).
(function (root, factory) {
    const api = factory(root);
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.FDInterestSchedule = api;
    root.calculateBSPayoutSchedule = api.calculateBSPayoutSchedule;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    const BS_MONTH_NAMES = [
        'Baishakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin',
        'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'
    ];
    const QUARTER_END_MONTHS = new Set([3, 6, 9, 12]);

    function parseISODate(value) {
        if (typeof value !== 'string') return null;
        const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!match) return null;
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
        return { year, month, day, ordinal: Math.floor(date.getTime() / 86400000) };
    }

    function roundToCents(value) {
        return Math.round((value + Number.EPSILON) * 100) / 100;
    }

    function calculateBSPayoutSchedule(principal, rate, startDate, maturityDate, frequency = 'monthly') {
        const amount = Number(principal);
        const annualRate = Number(rate);
        const start = parseISODate(startDate);
        const maturity = parseISODate(maturityDate);
        const calendar = root.BSCalendar;

        if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid principal amount.');
        if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) throw new Error('Enter a valid annual interest rate.');
        if (!start || !maturity || maturity.ordinal <= start.ordinal) throw new Error('The start and maturity dates must be valid, and maturity must be after the start date.');
        if (!calendar || typeof calendar.adToBs !== 'function') throw new Error('The offline BS calendar is not available.');
        if (!['monthly', 'quarterly'].includes(frequency)) throw new Error('Choose a BS monthly or BS quarterly payout schedule.');

        const startBS = calendar.adToBs(startDate);
        const maturityBS = calendar.adToBs(maturityDate);
        if (!startBS || !maturityBS) throw new Error('The selected period is outside the available BS calendar range (2000–2199).');

        const firstMonthIndex = startBS.year * 12 + (startBS.month - 1);
        const lastMonthIndex = maturityBS.year * 12 + (maturityBS.month - 1);
        const scheduledDates = [];

        for (let index = firstMonthIndex; index <= lastMonthIndex; index += 1) {
            const year = Math.floor(index / 12);
            const month = (index % 12) + 1;
            if (frequency === 'quarterly' && !QUARTER_END_MONTHS.has(month)) continue;
            const monthLength = calendar.getBSMonthLength(year, month);
            if (!monthLength) continue;
            const payoutDate = calendar.bsToAd(year, month, monthLength);
            const payout = payoutDate && parseISODate(payoutDate);
            if (payout && payout.ordinal > start.ordinal && payout.ordinal <= maturity.ordinal) {
                scheduledDates.push({
                    date: payoutDate,
                    ordinal: payout.ordinal,
                    year,
                    month,
                    day: monthLength,
                    monthName: BS_MONTH_NAMES[month - 1],
                    kind: 'scheduled'
                });
            }
        }

        const boundaries = scheduledDates.slice();
        if (!boundaries.length || boundaries[boundaries.length - 1].ordinal !== maturity.ordinal) {
            boundaries.push({
                date: maturityDate,
                ordinal: maturity.ordinal,
                year: maturityBS.year,
                month: maturityBS.month,
                day: maturityBS.day,
                monthName: BS_MONTH_NAMES[maturityBS.month - 1],
                kind: 'maturity'
            });
        }

        const rows = [];
        let previous = start;
        let totalInterest = 0;
        boundaries.forEach(boundary => {
            const days = boundary.ordinal - previous.ordinal;
            const interest = roundToCents(amount * annualRate / 100 * days / 365);
            totalInterest = roundToCents(totalInterest + interest);
            const bs = calendar.adToBs(boundary.date);
            rows.push({
                fromDate: previous.year ? `${previous.year}-${String(previous.month).padStart(2, '0')}-${String(previous.day).padStart(2, '0')}` : startDate,
                endDate: boundary.date,
                days,
                interest,
                cumulativeInterest: totalInterest,
                bs,
                monthName: boundary.monthName,
                boundaryLabel: boundary.kind === 'maturity'
                    ? `Maturity settlement · ${BS_MONTH_NAMES[boundary.month - 1]} ${boundary.year}`
                    : `${boundary.monthName} ${boundary.year} month-end`
            });
            previous = { ...maturity, ...parseISODate(boundary.date) };
        });

        // The first row's fromDate is always the user's exact ISO start date.
        if (rows.length) rows[0].fromDate = startDate;
        const startNotice = typeof calendar.getTierNotice === 'function' ? calendar.getTierNotice(startBS.year) : '';
        const maturityNotice = typeof calendar.getTierNotice === 'function' ? calendar.getTierNotice(maturityBS.year) : '';
        return {
            frequency,
            principal: amount,
            rate: annualRate,
            startDate,
            maturityDate,
            startBS,
            maturityBS,
            dayCountBasis: 365,
            interest: totalInterest,
            totalInterest,
            totalPayouts: rows.length,
            totalDays: maturity.ordinal - start.ordinal,
            totalValue: roundToCents(amount + totalInterest),
            calendarNotice: maturityNotice || startNotice || '',
            rows
        };
    }

    return { calculateBSPayoutSchedule, BS_MONTH_NAMES };
});
