// Smart-entry UI workflows: review-before-save, duplicate checks, and repeatable quick/bulk entry.
(function (root) {
    'use strict';

    const state = {
        previousFD: null,
        bulkRows: [],
        bulkExistingRecords: []
    };

    function normalizeKey(value) {
        return String(value || '').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
    }

    function amountValue(value) {
        return root.FDSmartEntry ? root.FDSmartEntry.parseNPRAmount(value) : null;
    }

    function duplicateMatchesIn(candidate, records, excludeId) {
        const holder = normalizeKey(candidate.accountHolder || candidate.holder);
        const bankText = String(candidate.bank || '').trim();
        const recognizedBank = root.FDSmartEntry?.recognizeBank(bankText) || bankText;
        const bank = normalizeKey(recognizedBank);
        const amount = amountValue(candidate.amount) ?? Number(candidate.amount);
        const startDate = String(candidate.startDate || '').slice(0, 10);
        if (!holder || !bank || !Number.isFinite(amount) || !startDate) return [];
        return (records || []).filter(record => {
            if (!record || (excludeId && record.id === excludeId)) return false;
            const existingAmount = amountValue(record.amount) ?? Number(record.amount);
            const existingBank = root.FDSmartEntry?.recognizeBank(record.bank) || record.bank;
            return normalizeKey(record.accountHolder || record.holder) === holder &&
                normalizeKey(existingBank) === bank &&
                Number.isFinite(existingAmount) && Math.abs(existingAmount - amount) < 0.01 &&
                String(record.startDate || '').slice(0, 10) === startDate;
        });
    }

    async function findLikelyDuplicates(candidate, excludeId) {
        const [active, matured] = await Promise.all([
            root.getCachedData('records', 'fd_records'),
            root.getCachedData('maturedRecords', 'fd_matured_records')
        ]);
        return duplicateMatchesIn(candidate, [...(active || []), ...(matured || [])], excludeId);
    }

    function duplicateDescription(record) {
        const date = typeof root.formatDate === 'function' ? root.formatDate(record.startDate) : record.startDate;
        const amount = typeof root.formatCurrency === 'function' ? root.formatCurrency(record.amount) : String(record.amount);
        return `${record.accountHolder || 'Holder'} · ${record.bank || 'Bank'} · ${amount} · ${date}`;
    }

    function confirmLikelyDuplicate(candidate, matches) {
        const summary = (matches || []).slice(0, 4).map(duplicateDescription).join('\n');
        const more = matches && matches.length > 4 ? `\n…and ${matches.length - 4} more` : '';
        return root.confirm(`This looks like a possible duplicate (same holder, bank, amount and start date):\n\n${summary}${more}\n\nSave another record anyway?`);
    }

    root.findLikelyDuplicates = findLikelyDuplicates;
    root.findLikelyDuplicatesIn = duplicateMatchesIn;
    root.confirmLikelyDuplicate = confirmLikelyDuplicate;

    function setText(id, value) {
        const element = root.document.getElementById(id);
        if (element) element.textContent = value == null ? '' : String(value);
    }

    function readField(id) {
        return root.document.getElementById(id)?.value || '';
    }

    async function refreshAfterSave(tasks) {
        for (const [name, callback] of tasks) {
            if (typeof callback !== 'function') continue;
            try { await callback(); }
            catch (error) { console.warn(`Post-save ${name} refresh failed:`, error); }
        }
    }

    function describeDuration(duration, unit) {
        return duration ? `${duration} ${unit || 'Months'}` : 'tenure not detected';
    }

    function dateRangeDays(from, to) {
        if (!from || !to || typeof root.calculateDurationFromDates !== 'function') return 0;
        return root.calculateDurationFromDates(from, to);
    }

    function deriveDuration(startDate, maturityDate) {
        if (!startDate || !maturityDate || String(maturityDate) <= String(startDate)) return null;
        const days = dateRangeDays(startDate, maturityDate);
        if (days <= 0) return null;
        if (days <= 999) return { duration: days, durationUnit: 'Days' };
        const months = Math.round(days / 30.4375);
        if (months <= 999) return { duration: Math.max(1, months), durationUnit: 'Months' };
        return null;
    }

    function extractAndReviewFDText() {
        const paste = readField('fdPasteText').trim();
        const review = root.document.getElementById('fdPasteReview');
        if (!paste) {
            if (review) review.textContent = 'Paste a bank message or receipt first.';
            return;
        }
        if (!root.FDSmartEntry) {
            if (review) review.textContent = 'Smart-entry parser is not available. Refresh the page and try again.';
            return;
        }

        const details = root.FDSmartEntry.parseFDText(paste, {
            calendarMode: typeof root.getCalendarMode === 'function' ? root.getCalendarMode() : 'AD',
            defaultHolder: readField('fdAccountHolder')
        });
        const detected = [];
        const bank = root.document.getElementById('fdBank');
        const amount = root.document.getElementById('fdAmount');
        const rate = root.document.getElementById('fdRate');
        const duration = root.document.getElementById('fdDuration');
        const unit = root.document.getElementById('fdDurationUnit');
        const start = root.document.getElementById('fdStartDate');

        if (details.bank && bank) { bank.value = details.bank; detected.push(`Bank: ${details.bank}`); }
        if (details.amount && amount) { amount.value = String(details.amount); detected.push(`Amount: ${root.formatCurrency(details.amount)}`); }
        if (details.rate !== null && rate) { rate.value = String(details.rate); detected.push(`Rate: ${details.rate}% p.a.`); }
        if (details.duration && duration && unit) {
            duration.value = String(details.duration);
            unit.value = details.durationUnit;
            detected.push(`Tenure: ${describeDuration(details.duration, details.durationUnit)}`);
        }
        if (details.startDate && start) {
            start.value = details.startDate;
            detected.push(`Start: ${root.formatDate(details.startDate)}`);
        }

        let inferredDuration = null;
        if (details.maturityDate) {
            const startDate = details.startDate || readField('fdStartDate');
            if (!details.duration && startDate) {
                inferredDuration = deriveDuration(startDate, details.maturityDate);
                if (inferredDuration && duration && unit) {
                    duration.value = String(inferredDuration.duration);
                    unit.value = inferredDuration.durationUnit;
                    detected.push(`Tenure inferred from dates: ${describeDuration(inferredDuration.duration, inferredDuration.durationUnit)}`);
                }
            }
            detected.push(`Maturity in text: ${root.formatDate(details.maturityDate)}`);
        }

        if (typeof root.updateInterestPreview === 'function') root.updateInterestPreview();
        if (typeof root.validateAmount === 'function') root.validateAmount();
        if (typeof root.autoCalculateMaturity === 'function') root.autoCalculateMaturity();
        if (typeof root.saveDraft === 'function') root.saveDraft();
        if (typeof root.suggestBankRate === 'function' && details.bank) root.suggestBankRate();

        const calculatedMaturity = root.calculateMaturityDate(
            readField('fdStartDate'), readField('fdDuration'), readField('fdDurationUnit')
        );
        if (details.maturityDate && calculatedMaturity && calculatedMaturity !== details.maturityDate) {
            detected.push(`Review: extracted maturity differs from the tenure-based preview (${root.formatDate(calculatedMaturity)}).`);
        }
        if (!detected.length) detected.push('No bank, amount, rate, tenure or dates were recognized. You can still enter the details manually.');
        if (review) review.textContent = `${detected.join('  ·  ')} Review every field before saving.`;
    }

    root.extractAndReviewFDText = extractAndReviewFDText;

    async function loadRecentFDForHolder() {
        const holder = readField('fdAccountHolder');
        const panel = root.document.getElementById('holderPreviousDetails');
        const summary = root.document.getElementById('holderPreviousSummary');
        state.previousFD = null;
        if (!holder) {
            if (panel) panel.style.display = 'none';
            return null;
        }
        const [active, matured] = await Promise.all([
            root.getCachedData('records', 'fd_records'),
            root.getCachedData('maturedRecords', 'fd_matured_records')
        ]);
        const history = [...(active || []), ...(matured || [])]
            .filter(record => normalizeKey(record.accountHolder) === normalizeKey(holder))
            .sort((a, b) => String(b.createdAt || b.startDate || '').localeCompare(String(a.createdAt || a.startDate || '')));
        state.previousFD = history[0] || null;
        if (!state.previousFD) {
            if (panel) panel.style.display = 'none';
            return null;
        }
        const previous = state.previousFD;
        if (summary) {
            summary.textContent = `Previous FD: ${previous.bank} · ${root.formatCurrency(previous.amount)} · ${previous.rate}% · ${describeDuration(previous.duration, previous.durationUnit)}. Start date will stay unchanged.`;
        }
        if (panel) panel.style.display = '';
        return previous;
    }

    function usePreviousFDDetails() {
        const previous = state.previousFD;
        if (!previous) return;
        const values = {
            fdBank: previous.bank || '',
            fdAmount: String(previous.amount || ''),
            fdRate: String(previous.rate || ''),
            fdDuration: String(previous.duration || ''),
            fdDurationUnit: previous.durationUnit || 'Months'
        };
        Object.entries(values).forEach(([id, value]) => {
            const input = root.document.getElementById(id);
            if (input) input.value = value;
        });
        if (typeof root.updateInterestPreview === 'function') root.updateInterestPreview();
        if (typeof root.validateAmount === 'function') root.validateAmount();
        if (typeof root.autoCalculateMaturity === 'function') root.autoCalculateMaturity();
        if (typeof root.saveDraft === 'function') root.saveDraft();
        if (typeof root.suggestBankRate === 'function') root.suggestBankRate();
        root.showToast('Previous FD details copied. Review them before saving.', 'info');
    }

    root.loadRecentFDForHolder = loadRecentFDForHolder;
    root.usePreviousFDDetails = usePreviousFDDetails;

    function updateAmountInterpretation() {
        const input = root.document.getElementById('fdAmount');
        const interpretation = root.document.getElementById('fdAmountInterpretation');
        const amount = amountValue(input?.value);
        if (interpretation) interpretation.textContent = amount ? `Interpreted amount (NPR): ${root.formatCurrency(amount)}` : (input?.value ? 'Enter a number, lakh/lac, crore, or Nepali numerals.' : '');
    }

    function validateAmount() {
        const amount = amountValue(readField('fdAmount'));
        updateAmountInterpretation();
        setText('amountInWords', amount && typeof root.convertAmountToWords === 'function' ? root.convertAmountToWords(amount) : '');
        if (!amount) {
            if (readField('fdAmount')) root.hideSmartSuggestion();
            return;
        }
        if (amount < 25000) {
            root.showSmartSuggestion('⚠️ Amount is below typical minimum (NRs 25,000). Some banks may not accept this.');
        } else if (amount > 10000000) {
            root.showSmartSuggestion('💡 Large investment! Consider splitting across multiple banks for better safety.');
        } else {
            root.hideSmartSuggestion();
        }
    }

    function updateInterestPreview() {
        const amount = amountValue(readField('fdAmount')) || 0;
        const rate = parseFloat(readField('fdRate'));
        const duration = parseInt(readField('fdDuration'), 10) || 0;
        const unit = readField('fdDurationUnit') || 'Months';
        updateAmountInterpretation();
        setText('amountInWords', amount && typeof root.convertAmountToWords === 'function' ? root.convertAmountToWords(amount) : '');
        if (amount && Number.isFinite(rate) && rate >= 0 && duration) {
            const months = root.getDurationInMonths(duration, unit);
            const quarterly = root.calculateCompoundInterest(amount, rate, months, 4);
            const monthly = root.calculateCompoundInterest(amount, rate, months, 12);
            const annual = root.calculateCompoundInterest(amount, rate, months, 1);
            setText('previewQuarterly', root.formatCurrency(quarterly));
            setText('previewMonthly', root.formatCurrency(monthly));
            setText('previewAnnual', root.formatCurrency(annual));
            setText('previewMaturity', root.formatCurrency(amount + quarterly));
            setText('tdsTax', root.formatCurrency(quarterly * 0.05));
            setText('netInterest', root.formatCurrency(quarterly * 0.95));
            if (typeof root.compareWithMarketRate === 'function') root.compareWithMarketRate(rate);
        } else {
            ['previewQuarterly', 'previewMonthly', 'previewAnnual', 'previewMaturity', 'tdsTax', 'netInterest'].forEach(id => setText(id, root.formatCurrency(0)));
        }
    }

    function updateQuickAmountInterpretation() {
        const amount = amountValue(readField('quickAmount'));
        setText('quickAmountInterpretation', amount ? `Interpreted amount (NPR): ${root.formatCurrency(amount)}` : (readField('quickAmount') ? 'Use a number, lakh/lac, crore, or Nepali numerals.' : ''));
    }

    function updateQuickMaturityPreview() {
        const startDate = readField('quickStartDate');
        const duration = parseInt(readField('quickDuration'), 10);
        const unit = readField('quickUnit') || 'Months';
        const maturity = startDate && duration > 0 ? root.calculateMaturityDate(startDate, duration, unit) : '';
        setText('quickMaturityPreview', maturity ? root.formatDate(maturity) : 'Enter a start date and duration');
        return maturity;
    }

    async function showQuickAddModal() {
        const holders = root.cleanupAccountHolders(await root.getCachedData('accountHolders', 'fd_account_holders'));
        const select = root.document.getElementById('quickHolder');
        const current = select?.value || '';
        if (select) {
            select.innerHTML = '<option value="">Select Holder</option>';
            holders.forEach(holder => {
                const name = typeof holder === 'object' ? holder.name : holder;
                if (!name || (typeof holder === 'object' && holder.enabled === false)) return;
                const option = root.document.createElement('option');
                option.value = name;
                option.textContent = name;
                select.appendChild(option);
            });
            if (current) select.value = current;
        }
        const start = root.document.getElementById('quickStartDate');
        if (start && !start.value) start.value = root.toISOLocalDateString(new Date());
        updateQuickAmountInterpretation();
        updateQuickMaturityPreview();
        const modalElement = root.document.getElementById('quickAddModal');
        if (root.bootstrap?.Modal) root.bootstrap.Modal.getOrCreateInstance(modalElement).show();
    }

    async function saveQuickFD(event) {
        if (event?.preventDefault) event.preventDefault();
        const holder = readField('quickHolder').trim();
        const bank = readField('quickBank').trim();
        const amount = amountValue(readField('quickAmount'));
        const rateText = readField('quickRate').trim();
        const rate = rateText ? Number(rateText) : NaN;
        const duration = Number(readField('quickDuration'));
        const durationUnit = readField('quickUnit') || 'Months';
        const startDate = readField('quickStartDate');
        const maturityDate = updateQuickMaturityPreview();
        if (!root.isValidAccountHolder(holder) || !root.isValidBank(bank) || !root.isValidAmount(amount) ||
            !root.isValidRate(rate) || !Number.isInteger(duration) || !root.isValidDuration(duration) || !root.isValidDate(startDate) || !maturityDate) {
            root.showToast('Check the holder, bank, amount, rate, duration and start date before saving.', 'error');
            return false;
        }
        const candidate = { accountHolder: holder, bank, amount, startDate };
        const duplicates = await findLikelyDuplicates(candidate);
        if (duplicates.length && !confirmLikelyDuplicate(candidate, duplicates)) return false;

        try {
            const [activeRecords, maturedRecords] = await Promise.all([
                root.getCachedData('records', 'fd_records'),
                root.getCachedData('maturedRecords', 'fd_matured_records')
            ]);
            const record = {
                id: root.generateId(), accountHolder: holder, bank, amount, duration, durationUnit,
                rate, startDate, maturityDate, certificateStatus: 'Not Obtained', fdNumber: '',
                notes: 'Quick Add', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
            };
            const today = root.toISOLocalDateString(new Date());
            if (maturityDate <= today) {
                record.status = 'Matured';
                record.maturedDate = maturityDate;
                maturedRecords.push(record);
            } else {
                record.status = 'Active';
                activeRecords.push(record);
            }
            await root.saveData('fd_records', activeRecords);
            await root.saveData('fd_matured_records', maturedRecords);
            await refreshAfterSave([
                ['active records', root.loadFDRecords],
                ['matured records', root.loadMaturedFDRecords],
                ['dashboard', root.updateDashboard],
                ['analytics', root.updateAnalytics]
            ]);
            const modalElement = root.document.getElementById('quickAddModal');
            if (root.bootstrap?.Modal) root.bootstrap.Modal.getOrCreateInstance(modalElement).hide();
            root.document.getElementById('quickAddForm')?.reset();
            const quickStart = root.document.getElementById('quickStartDate');
            if (quickStart) quickStart.value = root.toISOLocalDateString(new Date());
            updateQuickAmountInterpretation();
            updateQuickMaturityPreview();
            root.showToast('FD added quickly!', 'success');
            return true;
        } catch (error) {
            console.error('Quick Add save failed:', error);
            root.showToast('Could not save this FD. Please try again.', 'error');
            return false;
        }
    }

    async function saveAndAddAnother() {
        const saved = await root.saveFD(null, { keepHolderAndBank: true });
        if (saved) root.showToast('Saved. The same holder and bank are ready for the next FD.', 'info');
        return saved;
    }

    root.updateAmountInterpretation = updateAmountInterpretation;
    root.validateAmount = validateAmount;
    root.updateInterestPreview = updateInterestPreview;
    root.updateQuickAmountInterpretation = updateQuickAmountInterpretation;
    root.updateQuickMaturityPreview = updateQuickMaturityPreview;
    root.showQuickAddModal = showQuickAddModal;
    root.saveQuickFD = saveQuickFD;
    root.saveAndAddAnother = saveAndAddAnother;

    function createControl(type, value, field, index, placeholder) {
        const input = root.document.createElement('input');
        input.type = type;
        input.className = 'form-control form-control-sm bulk-row-field';
        input.dataset.field = field;
        input.dataset.index = String(index);
        if (type === 'number') input.step = field === 'rate' ? '0.01' : '1';
        if (field === 'duration') { input.min = '1'; input.max = '999'; }
        if (placeholder) input.placeholder = placeholder;
        input.value = value == null ? '' : String(value);
        input.addEventListener('input', () => updateBulkRowFromControls(index));
        input.addEventListener('change', () => updateBulkRowFromControls(index));
        return input;
    }

    function addBulkInputCell(rowElement, type, value, field, index, placeholder) {
        const cell = root.document.createElement('td');
        cell.appendChild(createControl(type, value, field, index, placeholder));
        rowElement.appendChild(cell);
        return cell;
    }

    function currentBulkRowCandidate(row) {
        const parsedAmount = amountValue(row.amountText);
        const rateText = row.rate == null ? '' : String(row.rate).trim();
        return {
            accountHolder: String(row.holder || '').trim(),
            bank: String(row.bank || '').trim(),
            amount: parsedAmount,
            rate: rateText ? Number(rateText) : NaN,
            duration: Number(row.duration),
            durationUnit: row.durationUnit || 'Months',
            startDate: row.startDate,
            maturityDate: row.maturityDateOverride || root.calculateMaturityDate(row.startDate, row.duration, row.durationUnit)
        };
    }

    function bulkRowErrors(candidate) {
        const errors = [];
        if (!root.isValidAccountHolder(candidate.accountHolder)) errors.push('holder');
        if (!root.isValidBank(candidate.bank)) errors.push('bank');
        if (!root.isValidAmount(candidate.amount)) errors.push('amount');
        if (!root.isValidRate(candidate.rate)) errors.push('rate');
        if (!Number.isInteger(candidate.duration) || !root.isValidDuration(candidate.duration)) errors.push('tenure');
        if (!root.isValidDate(candidate.startDate)) errors.push('start date');
        if (!root.isValidDate(candidate.maturityDate) || candidate.maturityDate <= candidate.startDate) errors.push('maturity');
        return errors;
    }

    function refreshBulkReviewRow(index) {
        const row = state.bulkRows[index];
        const element = root.document.querySelector(`#bulkReviewTableBody tr[data-index="${index}"]`);
        if (!row || !element) return;
        const candidate = currentBulkRowCandidate(row);
        const maturity = element.querySelector('.bulk-maturity-preview');
        if (maturity) maturity.textContent = candidate.maturityDate ? root.formatDate(candidate.maturityDate) : '—';
        const message = element.querySelector('.bulk-row-message');
        const errors = bulkRowErrors(candidate);
        const recordsSoFar = state.bulkExistingRecords.concat(state.bulkRows.slice(0, index).map(currentBulkRowCandidate));
        const duplicates = duplicateMatchesIn(candidate, recordsSoFar);
        if (errors.length) {
            message.textContent = `Needs review: ${errors.join(', ')}`;
            message.className = 'bulk-row-message text-danger';
        } else if (duplicates.length) {
            message.textContent = 'Possible duplicate: holder, bank, amount and start date match.';
            message.className = 'bulk-row-message text-warning';
        } else {
            message.textContent = 'Ready';
            message.className = 'bulk-row-message text-success';
        }
    }

    function updateBulkRowFromControls(index) {
        const row = state.bulkRows[index];
        const element = root.document.querySelector(`#bulkReviewTableBody tr[data-index="${index}"]`);
        if (!row || !element) return;
        element.querySelectorAll('.bulk-row-field').forEach(input => {
            const field = input.dataset.field;
            if (field === 'duration' || field === 'rate') row[field] = input.value;
            else row[field] = input.value;
            if (['startDate', 'duration', 'durationUnit'].includes(field)) row.maturityDateOverride = '';
        });
        refreshBulkReviewRow(index);
    }

    function renderBulkReview() {
        const body = root.document.getElementById('bulkReviewTableBody');
        const wrap = root.document.getElementById('bulkReviewWrap');
        const saveButton = root.document.getElementById('bulkSaveButton');
        if (!body) return;
        body.textContent = '';
        state.bulkRows.forEach((row, index) => {
            const tr = root.document.createElement('tr');
            tr.dataset.index = String(index);
            const selectCell = root.document.createElement('td');
            const checkbox = root.document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = 'form-check-input bulk-row-select';
            checkbox.checked = row.selected !== false;
            checkbox.setAttribute('aria-label', `Save row ${index + 1}`);
            checkbox.addEventListener('change', () => { row.selected = checkbox.checked; });
            selectCell.appendChild(checkbox);
            tr.appendChild(selectCell);
            addBulkInputCell(tr, 'text', row.holder, 'holder', index, 'Holder');
            addBulkInputCell(tr, 'text', row.bank, 'bank', index, 'Bank');
            addBulkInputCell(tr, 'text', row.amountText, 'amountText', index, 'e.g. 5 lakh');
            addBulkInputCell(tr, 'number', row.rate, 'rate', index, 'Rate');
            const durationCell = root.document.createElement('td');
            const group = root.document.createElement('div');
            group.className = 'input-group input-group-sm';
            group.appendChild(createControl('number', row.duration, 'duration', index, 'Tenure'));
            const unit = root.document.createElement('select');
            unit.className = 'form-select form-select-sm bulk-row-field';
            unit.dataset.field = 'durationUnit';
            unit.dataset.index = String(index);
            ['Months', 'Years', 'Days'].forEach(value => {
                const option = root.document.createElement('option');
                option.value = value;
                option.textContent = value;
                unit.appendChild(option);
            });
            unit.value = ['Months', 'Years', 'Days'].includes(row.durationUnit) ? row.durationUnit : 'Months';
            unit.addEventListener('change', () => updateBulkRowFromControls(index));
            group.appendChild(unit);
            durationCell.appendChild(group);
            tr.appendChild(durationCell);
            addBulkInputCell(tr, 'date', row.startDate, 'startDate', index, 'Start date');
            const maturityCell = root.document.createElement('td');
            const maturitySpan = root.document.createElement('span');
            maturitySpan.className = 'bulk-maturity-preview small';
            maturityCell.appendChild(maturitySpan);
            tr.appendChild(maturityCell);
            const messageCell = root.document.createElement('td');
            const message = root.document.createElement('small');
            message.className = 'bulk-row-message';
            messageCell.appendChild(message);
            tr.appendChild(messageCell);
            body.appendChild(tr);
            refreshBulkReviewRow(index);
        });
        if (wrap) wrap.style.display = state.bulkRows.length ? '' : 'none';
        if (saveButton) saveButton.style.display = state.bulkRows.length ? '' : 'none';
    }

    async function showBulkPasteModal() {
        const holderSelect = root.document.getElementById('bulkDefaultHolder');
        const currentHolder = readField('fdAccountHolder');
        const holders = root.cleanupAccountHolders(await root.getCachedData('accountHolders', 'fd_account_holders'));
        if (holderSelect) {
            holderSelect.innerHTML = '<option value="">Choose if holder is not included in the pasted text</option>';
            holders.forEach(holder => {
                const name = typeof holder === 'object' ? holder.name : holder;
                if (!name || (typeof holder === 'object' && holder.enabled === false)) return;
                const option = root.document.createElement('option');
                option.value = name;
                option.textContent = name;
                holderSelect.appendChild(option);
            });
            if (currentHolder) holderSelect.value = currentHolder;
        }
        state.bulkRows = [];
        renderBulkReview();
        setText('bulkPasteStatus', 'Paste several FDs above, then parse. Each row can be edited or unchecked.');
        if (root.bootstrap?.Modal) root.bootstrap.Modal.getOrCreateInstance(root.document.getElementById('bulkPasteModal')).show();
    }

    async function parseBulkPasteForReview() {
        const text = readField('bulkPasteInput');
        const defaultHolder = readField('bulkDefaultHolder');
        if (!text.trim()) {
            setText('bulkPasteStatus', 'Paste one or more FD messages or table rows first.');
            return;
        }
        try {
            const parsedRows = root.FDSmartEntry.parseBulkFDText(text, {
                defaultHolder,
                calendarMode: typeof root.getCalendarMode === 'function' ? root.getCalendarMode() : 'AD'
            });
            state.bulkRows = parsedRows.map(parsed => {
                let duration = parsed.duration;
                let durationUnit = parsed.durationUnit || 'Months';
                if (!duration && parsed.startDate && parsed.maturityDate) {
                    const derived = deriveDuration(parsed.startDate, parsed.maturityDate);
                    if (derived) { duration = derived.duration; durationUnit = derived.durationUnit; }
                }
                return {
                    ...parsed,
                    duration: duration || '',
                    durationUnit,
                    amountText: parsed.amount == null ? '' : String(parsed.amount),
                    maturityDateOverride: parsed.maturityDate || '',
                    selected: true
                };
            });
            const [active, matured] = await Promise.all([
                root.getCachedData('records', 'fd_records'),
                root.getCachedData('maturedRecords', 'fd_matured_records')
            ]);
            state.bulkExistingRecords = [...(active || []), ...(matured || [])];
            renderBulkReview();
            setText('bulkPasteStatus', state.bulkRows.length
                ? `${state.bulkRows.length} row(s) parsed. Review the values and warning badges; rows are not saved until you choose Save.`
                : 'No FD rows were recognized. Try a header-based CSV/TSV table or separate messages with blank lines.');
        } catch (error) {
            console.error('Bulk paste parsing failed:', error);
            setText('bulkPasteStatus', 'Could not parse the pasted text. Check the format and try again.');
        }
    }

    async function saveBulkFDs() {
        const selected = state.bulkRows.map((row, index) => ({ row, index })).filter(item => {
            const checkbox = root.document.querySelector(`#bulkReviewTableBody tr[data-index="${item.index}"] .bulk-row-select`);
            return checkbox?.checked;
        });
        if (!selected.length) {
            root.showToast('Select at least one row to save.', 'warning');
            return false;
        }
        const candidates = selected.map(({ row }) => currentBulkRowCandidate(row));
        const invalid = selected.filter(({ row }, index) => bulkRowErrors(candidates[index]).length);
        if (invalid.length) {
            invalid.forEach(({ index }) => refreshBulkReviewRow(index));
            root.showToast('Fix the required fields and dates in the highlighted rows before saving.', 'error');
            return false;
        }

        const [latestActive, latestMatured] = await Promise.all([
            root.getCachedData('records', 'fd_records'),
            root.getCachedData('maturedRecords', 'fd_matured_records')
        ]);
        state.bulkExistingRecords = [...(latestActive || []), ...(latestMatured || [])];
        const working = state.bulkExistingRecords.slice();
        const duplicates = [];
        candidates.forEach((candidate, index) => {
            const matches = duplicateMatchesIn(candidate, working);
            if (matches.length) duplicates.push({ candidate, matches, index: selected[index].index });
            working.push({ ...candidate, id: `bulk-review-${index}` });
        });
        if (duplicates.length) {
            const details = duplicates.slice(0, 5).map(item =>
                `${item.candidate.accountHolder} · ${item.candidate.bank} · ${root.formatCurrency(item.candidate.amount)} · ${root.formatDate(item.candidate.startDate)}`
            ).join('\n');
            const more = duplicates.length > 5 ? `\n…and ${duplicates.length - 5} more` : '';
            if (!root.confirm(`${duplicates.length} selected row(s) look like possible duplicates (same holder, bank, amount and start date):\n\n${details}${more}\n\nSave them anyway?`)) return false;
        }

        try {
            const [active, matured] = await Promise.all([
                root.getCachedData('records', 'fd_records'),
                root.getCachedData('maturedRecords', 'fd_matured_records')
            ]);
            const activeRecords = active || [];
            const maturedRecords = matured || [];
            const today = root.toISOLocalDateString(new Date());
            const savedAt = new Date().toISOString();
            candidates.forEach(candidate => {
                const record = {
                    id: root.generateId(),
                    accountHolder: candidate.accountHolder,
                    bank: candidate.bank,
                    amount: candidate.amount,
                    rate: candidate.rate,
                    duration: candidate.duration,
                    durationUnit: candidate.durationUnit,
                    startDate: candidate.startDate,
                    maturityDate: candidate.maturityDate,
                    certificateStatus: 'Not Obtained',
                    fdNumber: '',
                    notes: 'Bulk paste entry',
                    createdAt: savedAt,
                    updatedAt: savedAt,
                    status: candidate.maturityDate <= today ? 'Matured' : 'Active'
                };
                if (record.status === 'Matured') {
                    record.maturedDate = record.maturityDate;
                    maturedRecords.push(record);
                } else {
                    activeRecords.push(record);
                }
            });
            await root.saveData('fd_records', activeRecords);
            await root.saveData('fd_matured_records', maturedRecords);
            await refreshAfterSave([
                ['active records', root.loadFDRecords],
                ['matured records', root.loadMaturedFDRecords],
                ['dashboard', root.updateDashboard],
                ['analytics', root.updateAnalytics]
            ]);
            const savedCount = candidates.length;
            state.bulkRows = [];
            const pasteInput = root.document.getElementById('bulkPasteInput');
            if (pasteInput) pasteInput.value = '';
            setText('bulkPasteStatus', '');
            const modal = root.document.getElementById('bulkPasteModal');
            if (root.bootstrap?.Modal) root.bootstrap.Modal.getOrCreateInstance(modal).hide();
            root.showToast(`${savedCount} FD record(s) saved.`, 'success');
            return true;
        } catch (error) {
            console.error('Bulk FD save failed:', error);
            root.showToast('Could not save the selected FD rows. Please try again.', 'error');
            return false;
        }
    }

    function payoutScheduleLabel(frequency) {
        if (frequency === 'bs-monthly') return 'BS monthly month-end payouts';
        if (frequency === 'bs-quarterly') return 'BS quarterly payouts (Ashadh, Ashwin, Poush, Chaitra ends)';
        return '';
    }

    function renderBSPayoutSchedule(schedule, frequency) {
        const wrapper = root.document.getElementById('bsPayoutScheduleWrap');
        const body = root.document.getElementById('bsPayoutScheduleBody');
        const note = root.document.getElementById('bsPayoutScheduleNote');
        if (!wrapper || !body || !note) return;
        body.textContent = '';
        if (!schedule) {
            wrapper.style.display = 'none';
            return;
        }
        wrapper.style.display = '';
        const scheduleLabel = payoutScheduleLabel(frequency || schedule.frequency);
        let message = `${scheduleLabel}. Interest is estimated on the original principal using actual days / 365; payouts do not compound unless reinvested. A final partial period is paid at maturity.`;
        if (schedule.calendarNotice) message += ` ${schedule.calendarNotice}`;
        note.textContent = message;
        schedule.rows.forEach(row => {
            const tr = root.document.createElement('tr');
            const payoutCell = root.document.createElement('td');
            const bsText = root.BSCalendar?.formatBSDate
                ? root.BSCalendar.formatBSDate(row.bs, true)
                : `${row.bs.year}-${String(row.bs.month).padStart(2, '0')}-${String(row.bs.day).padStart(2, '0')} BS`;
            payoutCell.textContent = `${row.boundaryLabel} · ${bsText} · AD ${row.endDate}`;
            const daysCell = root.document.createElement('td');
            daysCell.textContent = String(row.days);
            const interestCell = root.document.createElement('td');
            interestCell.textContent = root.formatCurrency(row.interest);
            const cumulativeCell = root.document.createElement('td');
            cumulativeCell.textContent = root.formatCurrency(row.cumulativeInterest);
            [payoutCell, daysCell, interestCell, cumulativeCell].forEach(cell => tr.appendChild(cell));
            body.appendChild(tr);
        });
    }

    function refreshSmartEntryCalendarDisplays() {
        updateQuickMaturityPreview();
        state.bulkRows.forEach((row, index) => refreshBulkReviewRow(index));
    }

    function toggleBSPayoutOptions() {
        const frequency = readField('calcFrequency');
        const mode = readField('calcMode');
        const customRange = mode === 'manual'
            ? root.document.getElementById('calcManualDateRange')?.checked
            : root.document.getElementById('calcCustomDateRange')?.checked;
        const wrapper = root.document.getElementById('calcTermStartDateWrap');
        if (wrapper) wrapper.style.display = frequency.startsWith('bs-') && mode === 'manual' && !customRange ? '' : 'none';
    }

    root.showBulkPasteModal = showBulkPasteModal;
    root.parseBulkPasteForReview = parseBulkPasteForReview;
    root.saveBulkFDs = saveBulkFDs;
    root.toggleBSPayoutOptions = toggleBSPayoutOptions;
    root.payoutScheduleLabel = payoutScheduleLabel;
    root.renderBSPayoutSchedule = renderBSPayoutSchedule;
    root.refreshSmartEntryCalendarDisplays = refreshSmartEntryCalendarDisplays;

    root.document.addEventListener('DOMContentLoaded', () => {
        const start = root.document.getElementById('calcTermStartDate');
        if (start && !start.value) start.value = root.toISOLocalDateString(new Date());
        const fdAmount = root.document.getElementById('fdAmount');
        if (fdAmount && fdAmount.value) validateAmount();
        toggleBSPayoutOptions();
    });
})(typeof window !== 'undefined' ? window : globalThis);
