const test = require('node:test');
const assert = require('node:assert/strict');

require('../js/bs-calendar-data.js');
const calendar = require('../js/nepali-calendar.js');
const smartEntry = require('../js/smart-entry.js');

test('NPR amount parser accepts lakh, crore, grouped numbers and Nepali numerals', () => {
    assert.equal(smartEntry.parseNPRAmount('5 lakh'), 500000);
    assert.equal(smartEntry.parseNPRAmount('1.5 crore'), 15000000);
    assert.equal(smartEntry.parseNPRAmount('NPR 5,00,000'), 500000);
    assert.equal(smartEntry.parseNPRAmount('रु. १.५ करोड'), 15000000);
    assert.equal(smartEntry.parseNPRAmount('५ लाख'), 500000);
    assert.equal(smartEntry.parseNPRAmount('१,२५,०००'), 125000);
    assert.equal(smartEntry.parseNPRAmount('not an amount'), null);
    assert.equal(smartEntry.parseNPRAmount('5 લાખ'), null); // mixed numeral scripts are rejected
});

test('bank SMS parser extracts bank, amount, rate, tenure and explicit BS dates', () => {
    const parsed = smartEntry.parseFDText(
        'Nabil Bank FD deposit amount NPR 5 lakh at interest rate 9.5% p.a. for 1 year. Start date: 2083-01-01 BS. Maturity date: 2084-01-01 BS.',
        { calendarMode: 'AD', defaultHolder: 'Sita' }
    );
    assert.equal(parsed.holder, 'Sita');
    assert.equal(parsed.bank, 'Nabil Bank Limited');
    assert.equal(parsed.amount, 500000);
    assert.equal(parsed.rate, 9.5);
    assert.equal(parsed.duration, 1);
    assert.equal(parsed.durationUnit, 'Years');
    assert.equal(parsed.startDate, calendar.bsToAd(2083, 1, 1));
    assert.equal(parsed.maturityDate, calendar.bsToAd(2084, 1, 1));
});

test('bank SMS parser handles Nepali numerals and day-first dates in BS mode', () => {
    const parsed = smartEntry.parseFDText(
        'Nabil FD amount रु ५ लाख, rate ९.२५%, tenure १२ महिना, start date ०१/०१/२०८३ BS',
        { calendarMode: 'BS' }
    );
    assert.equal(parsed.amount, 500000);
    assert.equal(parsed.rate, 9.25);
    assert.equal(parsed.duration, 12);
    assert.equal(parsed.durationUnit, 'Months');
    assert.equal(parsed.startDate, calendar.bsToAd(2083, 1, 1));
});

test('bulk parser reads header-based CSV and separates individual messages', () => {
    const table = smartEntry.parseBulkFDText(
        'Account Holder Name,Bank,Amount,Rate,Tenure,Duration Unit,Start Date,Maturity Date\nSita,Nabil Bank,5 lakh,9.5%,1,Years,2083-01-01 BS,2084-01-01 BS\nRam,NIC Asia,1.5 crore,8.5%,12,Months,2083-02-03 BS,2084-02-03 BS',
        { calendarMode: 'AD' }
    );
    assert.equal(table.length, 2);
    assert.deepEqual([table[0].holder, table[0].amount, table[0].durationUnit], ['Sita', 500000, 'Years']);
    assert.equal(table[0].startDate, calendar.bsToAd(2083, 1, 1));
    assert.equal(table[1].amount, 15000000);
    assert.equal(table[1].maturityDate, calendar.bsToAd(2084, 2, 3));

    const messages = smartEntry.parseBulkFDText(
        'Nabil FD amount NPR 2,50,000; rate 8.5%; tenure 12 months; start date 2026-04-14\n\nNIC Asia FD amount Rs. 3 lakh; rate 9%; for 1 year; start date 2026-05-14',
        { defaultHolder: 'Sita' }
    );
    assert.equal(messages.length, 2);
    assert.equal(messages[0].holder, 'Sita');
    assert.equal(messages[0].amount, 250000);
    assert.equal(messages[1].bank, 'NIC Asia Bank Limited');
    assert.equal(messages[1].amount, 300000);
});
