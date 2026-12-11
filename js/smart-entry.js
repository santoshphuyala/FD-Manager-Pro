// Smart paste and bulk FD-entry parsers. No network access or external dependencies.
(function (root, factory) {
    const api = factory(root);
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.FDSmartEntry = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
    'use strict';

    const DEVANAGARI_DIGITS = '०१२३४५६७८९';
    const LATIN_DIGITS = '0123456789';
    const bankNames = [
        { name: 'Nepal Bank Limited', pattern: /nepal\s*bank(?!\s*(?:investment|sbi|bangladesh))/i },
        { name: 'Rastriya Banijya Bank', pattern: /rastriya\s*banijya|\brbb\b/i },
        { name: 'Agriculture Development Bank', pattern: /agriculture\s*development|\badbl?\b/i },
        { name: 'Nabil Bank Limited', pattern: /\bnabil\b/i },
        { name: 'Nepal Investment Bank Limited', pattern: /nepal\s*investment|\bnibl\b/i },
        { name: 'Standard Chartered Bank Nepal', pattern: /standard\s*chartered|\bscbnl\b/i },
        { name: 'Himalayan Bank Limited', pattern: /himalayan\s*bank|\bhbl\b/i },
        { name: 'Nepal SBI Bank Limited', pattern: /nepal\s*sbi|\bnsbi\b/i },
        { name: 'Nepal Bangladesh Bank Limited', pattern: /nepal\s*bangladesh|\bnbl\b/i },
        { name: 'Everest Bank Limited', pattern: /everest\s*bank|\bebl\b/i },
        { name: 'Kumari Bank Limited', pattern: /kumari\s*(?:bank)?/i },
        { name: 'Laxmi Sunrise Bank Limited', pattern: /laxmi\s*sunrise|sunrise\s*bank/i },
        { name: 'Citizens Bank International Limited', pattern: /citizens\s*bank/i },
        { name: 'Prime Commercial Bank Limited', pattern: /prime\s*commercial/i },
        { name: 'Century Commercial Bank Limited', pattern: /century\s*commercial/i },
        { name: 'Sanima Bank Limited', pattern: /\bsanima\b/i },
        { name: 'Machhapuchchhre Bank Limited', pattern: /machhapuchchhre|machhapuchhre/i },
        { name: 'NIC Asia Bank Limited', pattern: /nic\s*asia|\bnicasia\b/i },
        { name: 'Global IME Bank Limited', pattern: /global\s*ime|\bgibl\b/i },
        { name: 'NMB Bank Limited', pattern: /\bnmb\s*bank\b/i },
        { name: 'Prabhu Bank Limited', pattern: /\bprabhu\b/i },
        { name: 'Siddhartha Bank Limited', pattern: /siddhartha|\bsbl\b/i },
        { name: 'Bank of Kathmandu Limited', pattern: /bank\s*of\s*kathmandu|\bbok\b/i },
        { name: 'Civil Bank Limited', pattern: /\bcivil\s*bank\b/i },
        { name: 'Nepal Credit and Commerce Bank Limited', pattern: /nepal\s*credit|\bncc\b/i }
    ];

    function normalizeDigits(value) {
        return String(value == null ? '' : value).replace(/[०-९]/g, digit => LATIN_DIGITS[DEVANAGARI_DIGITS.indexOf(digit)]);
    }

    function parseNPRAmount(value) {
        if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
        const text = normalizeDigits(value).trim().replace(/\u00a0/g, ' ');
        const match = text.match(/^(?:(?:npr|nrs?|nr[s]?\.?|rs\.?|rupees?|रु\.?|रुपैयाँ)\s*)?([0-9][0-9,]*(?:\.[0-9]+)?)\s*(crores?|crore|cr|करोड|करोड़|lakhs?|lacs?|lakh|lac|लाख|thousands?|thousand|हजार|k)?$/i);
        if (!match) return null;
        const numeric = Number(match[1].replace(/,/g, ''));
        if (!Number.isFinite(numeric) || numeric <= 0) return null;
        const unit = (match[2] || '').toLowerCase();
        let multiplier = 1;
        if (/^(?:crores?|cr|करोड|करोड़)$/.test(unit)) multiplier = 10000000;
        else if (/^(?:lakhs?|lacs?|lakh|lac|लाख)$/.test(unit)) multiplier = 100000;
        else if (/^(?:thousands?|thousand|हजार|k)$/.test(unit)) multiplier = 1000;
        const amount = numeric * multiplier;
        return Number.isFinite(amount) && amount > 0 ? amount : null;
    }

    function extractAmount(text) {
        const source = normalizeDigits(text);
        const suffix = '(crores?|cr|करोड|करोड़|lakhs?|lacs?|lakh|lac|लाख|thousands?|thousand|हजार|k)?';
        const patterns = [
            new RegExp('(?:amount|principal|deposit(?:\\s+amount)?|invested|रकम|मूलधन)\\s*(?:is|of|[:=\\-])?\\s*(?:(?:npr|nrs?|nr[s]?\\.?|rs\\.?|rupees?|रु\\.?|रुपैयाँ)\\s*)?([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*' + suffix, 'i'),
            new RegExp('(?:npr|nrs?|nr[s]?\\.?|rs\\.?|rupees?|रु\\.?|रुपैयाँ)\\s*([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*' + suffix, 'i'),
            new RegExp('([0-9][0-9,]*(?:\\.[0-9]+)?)\\s*(crores?|cr|करोड|करोड़|lakhs?|lacs?|lakh|lac|लाख|thousands?|thousand|हजार|k)(?=$|[^A-Za-z0-9_])', 'i')
        ];
        for (const pattern of patterns) {
            const match = source.match(pattern);
            if (!match) continue;
            const amount = parseNPRAmount(`${match[1]} ${match[2] || ''}`.trim());
            if (amount !== null) return amount;
        }
        return null;
    }

    function parseRate(text) {
        const source = normalizeDigits(text);
        let match = source.match(/(?:interest\s*)?(?:rate|roi)\s*(?:(?:is|of|[:=\-])\s*)?([0-9]+(?:\.[0-9]+)?)\s*(?:%|percent)?/i);
        if (!match) match = source.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:%|percent)\s*(?:p\.?\s*a\.?|per\s+annum)?/i);
        if (!match) return null;
        const rate = Number(match[1]);
        return Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null;
    }

    function parseDuration(text) {
        const source = normalizeDigits(text);
        const pattern = /(?:\b(?:tenure|duration|period|term|for)\b\s*(?:is|of|[:=\-])?\s*)?([0-9]+(?:\.[0-9]+)?)\s*(days?|d|दिन|months?|mos?|mo|m|महिना|महिनाहरू?|years?|yrs?|yr|y|वर्ष)(?=$|[^A-Za-z0-9_])/i;
        const match = source.match(pattern);
        if (!match) return null;
        const value = Number(match[1]);
        if (!Number.isFinite(value) || value <= 0) return null;
        const unitText = match[2].toLowerCase();
        if (/^(?:y|yr|yrs|year|years|वर्ष)$/.test(unitText)) {
            if (Number.isInteger(value)) return { duration: value, durationUnit: 'Years' };
            const months = value * 12;
            if (Number.isInteger(months)) return { duration: months, durationUnit: 'Months' };
            return { duration: Math.max(1, Math.round(value * 365.25)), durationUnit: 'Days' };
        }
        if (/^(?:m|mo|mos|month|months|महिना|महिनाहरू?)$/.test(unitText)) {
            if (Number.isInteger(value)) return { duration: value, durationUnit: 'Months' };
            return { duration: Math.max(1, Math.round(value * 30.4375)), durationUnit: 'Days' };
        }
        return { duration: Math.max(1, Math.round(value)), durationUnit: 'Days' };
    }

    function parseDateToken(value, calendarMode = 'AD') {
        const token = normalizeDigits(value).trim();
        const suffixMatch = token.match(/\s*(BS|AD)\s*$/i);
        const explicitMode = suffixMatch ? suffixMatch[1].toUpperCase() : null;
        const dateText = token.replace(/\s*(?:BS|AD)\s*$/i, '');
        const isYearFirst = /^\s*\d{4}[-/.]/.test(dateText);
        // Bare ISO-shaped dates are treated as Gregorian; day-first dates follow the selected calendar.
        const mode = explicitMode || (isYearFirst ? 'AD' : (calendarMode === 'BS' ? 'BS' : 'AD'));
        if (root.BSCalendar && typeof root.BSCalendar.parseEditorDate === 'function') {
            return root.BSCalendar.parseEditorDate(dateText, mode);
        }
        if (mode === 'BS') return null;
        const parts = dateText.replace(/[/.]/g, '-').split('-').map(Number);
        if (parts.length !== 3) return null;
        let [year, month, day] = parts;
        if (String(parts[0]).length !== 4) [day, month, year] = parts;
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
        return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    function extractDates(text, calendarMode = 'AD') {
        const source = normalizeDigits(text);
        const pattern = /(?:^|[^0-9])((?:[0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2})|(?:[0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{4}))(?:\s*(BS|AD))?(?![0-9])/gi;
        const candidates = [];
        let match;
        while ((match = pattern.exec(source)) !== null) {
            const token = `${match[1]}${match[2] ? ` ${match[2]}` : ''}`;
            const date = parseDateToken(token, calendarMode);
            if (!date || candidates.some(candidate => candidate.date === date)) continue;
            const tokenStart = match.index + match[0].indexOf(match[1]);
            const lead = source.slice(Math.max(0, tokenStart - 55), tokenStart).toLowerCase();
            let kind = '';
            if (/matur|due|expiry|expires|end\s*date|redemption|परिपक्व/.test(lead)) kind = 'maturityDate';
            else if (/start|opened|opening|deposit(?:ed)?|value\s*date|effective|issue\s*date|commenc|जम्मा/.test(lead)) kind = 'startDate';
            candidates.push({ date, kind, token });
        }

        const result = { startDate: '', maturityDate: '' };
        candidates.forEach(candidate => {
            if (candidate.kind && !result[candidate.kind]) result[candidate.kind] = candidate.date;
        });
        const unlabelled = candidates.filter(candidate => !candidate.kind);
        if (!result.startDate && unlabelled.length) result.startDate = unlabelled[0].date;
        if (!result.maturityDate && unlabelled.length > 1) result.maturityDate = unlabelled[1].date;
        return result;
    }

    function recognizeBank(text) {
        const source = String(text || '');
        for (const entry of bankNames) {
            if (entry.pattern.test(source)) return entry.name;
        }
        const labeled = source.match(/(?:bank|financial\s+institution)\s*[:=\-]\s*([A-Za-z][A-Za-z0-9 &.'-]{1,70})/i);
        return labeled ? labeled[1].trim().replace(/[.;,]+$/, '') : '';
    }

    function parseFDText(text, options = {}) {
        const source = String(text || '').trim();
        const calendarMode = options.calendarMode === 'BS' ? 'BS' : 'AD';
        const duration = parseDuration(source);
        const dates = extractDates(source, calendarMode);
        return {
            holder: options.defaultHolder || '',
            bank: recognizeBank(source),
            amount: extractAmount(source),
            rate: parseRate(source),
            duration: duration ? duration.duration : null,
            durationUnit: duration ? duration.durationUnit : 'Months',
            startDate: dates.startDate,
            maturityDate: dates.maturityDate
        };
    }

    function splitDelimitedLine(line, delimiter) {
        const cells = [];
        let cell = '';
        let quoted = false;
        for (let i = 0; i < line.length; i += 1) {
            const char = line[i];
            if (char === '"') {
                if (quoted && line[i + 1] === '"') {
                    cell += '"';
                    i += 1;
                } else {
                    quoted = !quoted;
                }
            } else if (char === delimiter && !quoted) {
                cells.push(cell.trim());
                cell = '';
            } else {
                cell += char;
            }
        }
        cells.push(cell.trim());
        return cells;
    }

    function headerField(label) {
        const key = String(label || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        if (/^(?:holder|account holder(?: name)?|customer(?: name)?|name)$/.test(key)) return 'holder';
        if (/bank|financial institution/.test(key)) return 'bank';
        if (/amount|principal|deposit/.test(key)) return 'amount';
        if (/rate|interest/.test(key)) return 'rate';
        if (/^(?:unit|duration unit|tenure unit)$/.test(key)) return 'unit';
        if (/duration|tenure|term|period/.test(key)) return 'duration';
        if (/start|opening|deposit date|value date/.test(key)) return 'startDate';
        if (/matur|due date|end date|expiry/.test(key)) return 'maturityDate';
        return '';
    }

    function parseNumber(value) {
        const text = normalizeDigits(value).replace(/[% ,]/g, '').trim();
        if (!text) return null;
        const number = Number(text);
        return Number.isFinite(number) ? number : null;
    }

    function parseStructuredRow(cells, headerMap, options) {
        const get = key => {
            const index = headerMap.indexOf(key);
            return index >= 0 ? (cells[index] || '').trim() : '';
        };
        const rawDuration = get('duration');
        const rawUnit = get('unit');
        let duration = parseDuration(`${rawDuration} ${rawUnit}`);
        if (!duration && rawDuration) {
            const numericDuration = parseNumber(rawDuration);
            if (numericDuration && numericDuration > 0) {
                const unitText = rawUnit.toLowerCase();
                const unit = /year|yr/.test(unitText) ? 'Years' : /day/.test(unitText) ? 'Days' : 'Months';
                duration = { duration: Math.round(numericDuration), durationUnit: unit };
            }
        }
        const startDateText = get('startDate');
        const maturityDateText = get('maturityDate');
        return {
            holder: get('holder') || options.defaultHolder || '',
            bank: get('bank'),
            amount: parseNPRAmount(get('amount')),
            rate: parseRate(get('rate')) ?? parseNumber(get('rate')),
            duration: duration ? duration.duration : null,
            durationUnit: duration ? duration.durationUnit : 'Months',
            startDate: startDateText ? parseDateToken(startDateText, options.calendarMode) || '' : '',
            maturityDate: maturityDateText ? parseDateToken(maturityDateText, options.calendarMode) || '' : ''
        };
    }

    function hasUsefulFields(row) {
        return Boolean(row && (row.bank || row.amount || row.rate || row.duration || row.startDate || row.maturityDate));
    }

    function parseBulkFDText(text, options = {}) {
        const source = String(text || '').replace(/\r\n?/g, '\n').trim();
        if (!source) return [];
        const config = {
            defaultHolder: options.defaultHolder || '',
            calendarMode: options.calendarMode === 'BS' ? 'BS' : 'AD'
        };
        const lines = source.split('\n').map(line => line.trim()).filter(Boolean);
        const first = lines[0] || '';
        const delimiter = first.includes('\t') ? '\t' : first.includes('|') ? '|' : (first.split(',').length >= 6 ? ',' : '');

        if (delimiter) {
            const rows = lines.map(line => splitDelimitedLine(line, delimiter));
            const firstRow = rows[0];
            const headerMap = firstRow.map(headerField);
            const isHeader = headerMap.includes('bank') && headerMap.includes('amount') && headerMap.includes('rate');
            if (isHeader) {
                return rows.slice(1).map(cells => parseStructuredRow(cells, headerMap, config)).filter(hasUsefulFields);
            }
            // Compact row format: Holder | Bank | Amount | Rate | Tenure | Start date | Maturity date.
            return rows.map(cells => {
                const rawTenure = cells[4] || '';
                const duration = parseDuration(rawTenure) || (parseNumber(rawTenure) ? {
                    duration: Math.round(parseNumber(rawTenure)), durationUnit: 'Months'
                } : null);
                return {
                    holder: cells[0] || config.defaultHolder,
                    bank: cells[1] || '',
                    amount: parseNPRAmount(cells[2]),
                    rate: parseRate(cells[3]) ?? parseNumber(cells[3]),
                    duration: duration ? duration.duration : null,
                    durationUnit: duration ? duration.durationUnit : 'Months',
                    startDate: cells[5] ? parseDateToken(cells[5], config.calendarMode) || '' : '',
                    maturityDate: cells[6] ? parseDateToken(cells[6], config.calendarMode) || '' : ''
                };
            }).filter(hasUsefulFields);
        }

        const blocks = source.split(/\n\s*\n+/).map(block => block.trim()).filter(Boolean);
        if (blocks.length === 1 && lines.length > 1 && lines.every(line => extractAmount(line) !== null && parseRate(line) !== null)) {
            return lines.map(line => parseFDText(line, config)).filter(hasUsefulFields);
        }
        return blocks.map(block => parseFDText(block, config)).filter(hasUsefulFields);
    }

    return {
        normalizeDigits,
        parseNPRAmount,
        parseDuration,
        parseDateToken,
        extractAmount,
        extractDates,
        parseFDText,
        parseBulkFDText,
        recognizeBank
    };
});
