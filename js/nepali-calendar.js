// ===================================
// Bikram Sambat / Gregorian calendar support
// Offline, dependency-free date conversion and date-picker controls.
// Dates remain stored as Gregorian ISO (YYYY-MM-DD) in the existing data model.
// ===================================
(function (root) {
    'use strict';

    const data = root.BS_CALENDAR_DATA || (typeof globalThis !== 'undefined' ? globalThis.BS_CALENDAR_DATA : null);
    const settings = { mode: 'AD', nepaliNumerals: false };
    const controls = new Map();
    const nativeValueDescriptor = typeof HTMLInputElement !== 'undefined'
        ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
        : null;
    const nepaliDigits = '०१२३४५६७८९';
    const latinDigits = '0123456789';
    const pad2 = value => String(value).padStart(2, '0');

    const yearTable = data && data.years
        ? Object.keys(data.years).map(Number).sort((a, b) => a - b).map(year => {
            const row = data.years[String(year)];
            const monthDays = Array.isArray(row.month_days) ? row.month_days.slice() : [];
            const startOrdinal = isoToOrdinal(row.first_baishakh_ad);
            const totalDays = monthDays.reduce((sum, days) => sum + Number(days || 0), 0);
            if (monthDays.length !== 12 || startOrdinal === null || totalDays !== Number(row.year_days)) return null;
            return {
                year,
                monthDays,
                startOrdinal,
                days: totalDays,
                endOrdinal: startOrdinal + totalDays,
                tier: row.tier || 'unknown'
            };
        }).filter(Boolean)
        : [];
    const yearByNumber = new Map(yearTable.map(row => [row.year, row]));
    const MIN_BS_YEAR = yearTable.length ? yearTable[0].year : 0;
    const MAX_BS_YEAR = yearTable.length ? yearTable[yearTable.length - 1].year : 0;

    function isoToOrdinal(value) {
        if (value instanceof Date) {
            if (Number.isNaN(value.getTime())) return null;
            return Math.floor(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) / 86400000);
        }
        if (typeof value !== 'string') return null;
        const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);
        if (!match) return null;
        const year = Number(match[1]);
        const month = Number(match[2]);
        const day = Number(match[3]);
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
        return Math.floor(date.getTime() / 86400000);
    }

    function ordinalToISO(ordinal) {
        if (!Number.isFinite(ordinal)) return null;
        const date = new Date(ordinal * 86400000);
        if (Number.isNaN(date.getTime())) return null;
        return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
    }

    function localTodayISO() {
        const today = new Date();
        return `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
    }

    function bsToAd(yearValue, monthValue, dayValue) {
        const year = Number(yearValue);
        const month = Number(monthValue);
        const day = Number(dayValue);
        const row = yearByNumber.get(year);
        if (!row || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day)) return null;
        if (day < 1 || day > row.monthDays[month - 1]) return null;
        const priorDays = row.monthDays.slice(0, month - 1).reduce((sum, days) => sum + days, 0);
        return ordinalToISO(row.startOrdinal + priorDays + day - 1);
    }

    function adToBs(adValue) {
        const ordinal = isoToOrdinal(adValue);
        if (ordinal === null || !yearTable.length) return null;

        let low = 0;
        let high = yearTable.length - 1;
        let selected = null;
        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const row = yearTable[mid];
            if (ordinal < row.startOrdinal) {
                high = mid - 1;
            } else if (ordinal >= row.endOrdinal) {
                low = mid + 1;
            } else {
                selected = row;
                break;
            }
        }
        if (!selected) return null;

        let remaining = ordinal - selected.startOrdinal;
        let month = 1;
        while (month <= 12 && remaining >= selected.monthDays[month - 1]) {
            remaining -= selected.monthDays[month - 1];
            month += 1;
        }
        if (month > 12) return null;
        return {
            year: selected.year,
            month,
            day: remaining + 1,
            tier: selected.tier,
            ad: ordinalToISO(ordinal)
        };
    }

    function getBSMonthLength(year, month) {
        const row = yearByNumber.get(Number(year));
        const monthNumber = Number(month);
        return row && Number.isInteger(monthNumber) && monthNumber >= 1 && monthNumber <= 12
            ? row.monthDays[monthNumber - 1]
            : null;
    }

    function toLatinDigits(value) {
        return String(value).replace(/[०-९]/g, digit => latinDigits[nepaliDigits.indexOf(digit)]);
    }

    function localizeDigits(value, forceNepali = settings.nepaliNumerals) {
        const text = String(value);
        return forceNepali ? text.replace(/\d/g, digit => nepaliDigits[Number(digit)]) : text;
    }

    function formatBSDate(bsDate, includeSuffix = false) {
        if (!bsDate) return '';
        const formatted = `${bsDate.year}-${pad2(bsDate.month)}-${pad2(bsDate.day)}`;
        return `${localizeDigits(formatted)}${includeSuffix ? ' BS' : ''}`;
    }

    function formatADISO(adValue) {
        const ordinal = isoToOrdinal(adValue);
        return ordinal === null ? '' : ordinalToISO(ordinal);
    }

    function formatDateForCalendar(adValue) {
        const iso = formatADISO(adValue);
        if (!iso) return '-';
        if (settings.mode === 'BS') {
            const bs = adToBs(iso);
            if (bs) return `${formatBSDate(bs)} BS`;
        }
        const [year, month, day] = iso.split('-');
        const adText = `${day}/${month}/${year}`;
        return `${localizeDigits(adText)}${settings.mode === 'BS' ? ' AD' : ''}`;
    }

    function parseEditorDate(value, mode = settings.mode) {
        const text = toLatinDigits(String(value || '').trim())
            .replace(/\s+(?:BS|AD)$/i, '')
            .replace(/[./]/g, '-');
        const parts = text.split('-').map(part => part.trim());
        if (parts.length !== 3 || parts.some(part => !/^\d{1,4}$/.test(part))) return null;

        let year;
        let month;
        let day;
        if (parts[0].length === 4) {
            [year, month, day] = parts.map(Number);
        } else if (parts[2].length === 4) {
            // Common Nepali input style DD/MM/YYYY is accepted too.
            day = Number(parts[0]);
            month = Number(parts[1]);
            year = Number(parts[2]);
        } else {
            return null;
        }

        if (mode === 'BS') return bsToAd(year, month, day);
        const iso = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
        return isoToOrdinal(iso) === null ? null : iso;
    }

    function getYearTier(year) {
        const row = yearByNumber.get(Number(year));
        return row ? row.tier : null;
    }

    function getTierNotice(year) {
        const tier = getYearTier(year);
        if (!tier || tier === 'attested') return '';
        if (tier === 'corroborated_projection') return 'Projected calendar: independently corroborated, but not yet officially attested.';
        if (tier === 'projection') return 'Projected calendar: not officially attested; verify important dates.';
        if (tier === 'extrapolation') return 'Far-future extrapolation: indicative only; not an official calendar.';
        return 'Calendar accuracy for this year is not verified.';
    }

    function getNepaliFiscalYear(adValue = localTodayISO()) {
        const bs = adToBs(adValue);
        if (!bs) return null;
        const startYear = bs.month >= 4 ? bs.year : bs.year - 1;
        const endYear = startYear + 1;
        const startDate = bsToAd(startYear, 4, 1); // 1 Shrawan
        const ashadhLength = getBSMonthLength(endYear, 3);
        const endDate = ashadhLength ? bsToAd(endYear, 3, ashadhLength) : null;
        if (!startDate || !endDate) return null;
        return {
            startYear,
            endYear,
            label: `${startYear}/${String(endYear).slice(-2)} BS`,
            startDate,
            endDate
        };
    }

    function getCalendarMode() {
        return settings.mode;
    }

    function areNepaliNumeralsEnabled() {
        return settings.nepaliNumerals;
    }

    function readSettings() {
        try {
            const stored = JSON.parse(root.localStorage?.getItem('fd_settings') || '{}');
            settings.mode = stored.calendarMode === 'BS' ? 'BS' : 'AD';
            settings.nepaliNumerals = stored.nepaliNumerals === true;
        } catch (_) {
            settings.mode = 'AD';
            settings.nepaliNumerals = false;
        }
    }

    function persistSettings() {
        try {
            const stored = JSON.parse(root.localStorage?.getItem('fd_settings') || '{}');
            stored.calendarMode = settings.mode;
            stored.nepaliNumerals = settings.nepaliNumerals;
            root.localStorage?.setItem('fd_settings', JSON.stringify(stored));
        } catch (error) {
            console.warn('Could not save calendar preferences:', error);
        }
    }

    function syncSettingsForm() {
        const modeSelect = root.document?.getElementById('calendarModeSetting');
        if (modeSelect) modeSelect.value = settings.mode;
        const numeralsToggle = root.document?.getElementById('nepaliNumeralsSetting');
        if (numeralsToggle) numeralsToggle.checked = settings.nepaliNumerals;
    }

    function updateHeader() {
        const ad = localTodayISO();
        const bs = adToBs(ad);
        const label = root.document?.getElementById('calendarTodayDisplay');
        if (label) {
            label.textContent = settings.mode === 'BS' && bs
                ? `Today ${formatBSDate(bs)} BS`
                : `Today ${localizeDigits(ad)} AD`;
            label.title = bs ? `AD ${ad} · BS ${formatBSDate(bs)}` : `AD ${ad} · BS date unavailable`;
        }

        const adButton = root.document?.getElementById('calendarModeAD');
        const bsButton = root.document?.getElementById('calendarModeBS');
        [[adButton, 'AD'], [bsButton, 'BS']].forEach(([button, mode]) => {
            if (!button) return;
            const active = settings.mode === mode;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        syncSettingsForm();
    }

    function updateControlHint(control) {
        const sourceValue = nativeValueDescriptor ? nativeValueDescriptor.get.call(control.source) : control.source.value;
        const year = settings.mode === 'BS'
            ? (adToBs(sourceValue)?.year || null)
            : Number(String(sourceValue || '').slice(0, 4));
        const alternate = sourceValue ? adToBs(sourceValue) : null;
        let message = '';
        let projected = false;

        if (!sourceValue && control.editor.value && control.touched) {
            message = `Enter a valid ${settings.mode} date as YYYY-MM-DD.`;
        } else if (sourceValue && settings.mode === 'BS') {
            message = alternate
                ? `AD ${localizeDigits(alternate.ad)} · saved internally as AD`
                : 'This date is outside the available BS conversion range; it remains an AD date.';
        } else if (sourceValue) {
            message = alternate
                ? `BS ${formatBSDate(alternate)} · saved internally as AD`
                : `BS conversion is available for ${MIN_BS_YEAR}–${MAX_BS_YEAR} only.`;
        } else {
            message = `${settings.mode} calendar · saved internally as AD`;
        }

        const notice = settings.mode === 'BS' && year ? getTierNotice(year) : '';
        if (notice) {
            message += ` · ${notice}`;
            projected = true;
        } else if (alternate && alternate.tier !== 'attested') {
            message += ` · ${getTierNotice(alternate.year)}`;
            projected = true;
        }
        control.help.textContent = message;
        control.help.classList.toggle('calendar-projection-note', projected);
    }

    function formatEditorValue(adValue) {
        const iso = formatADISO(adValue);
        if (!iso) return '';
        if (settings.mode === 'BS') {
            const bs = adToBs(iso);
            return bs ? formatBSDate(bs) : localizeDigits(iso);
        }
        return localizeDigits(iso);
    }

    function syncControl(control) {
        if (!control || !control.editor) return;
        const sourceValue = nativeValueDescriptor ? nativeValueDescriptor.get.call(control.source) : control.source.value;
        control.editor.value = formatEditorValue(sourceValue);
        control.editor.setCustomValidity('');
        control.editor.classList.remove('is-invalid');
        control.invalid = false;
        updateControlHint(control);
        control.button.title = `Open ${settings.mode === 'BS' ? 'Bikram Sambat' : 'Gregorian'} date picker`;
        control.button.setAttribute('aria-label', control.button.title);
    }

    function dispatchSourceEvents(source) {
        if (!root.Event) return;
        source.dispatchEvent(new root.Event('input', { bubbles: true }));
        source.dispatchEvent(new root.Event('change', { bubbles: true }));
    }

    function writeSourceValue(control, value, { sync = true, dispatch = false } = {}) {
        const nextValue = value || '';
        const previousValue = nativeValueDescriptor ? nativeValueDescriptor.get.call(control.source) : control.source.value;
        if (nativeValueDescriptor) nativeValueDescriptor.set.call(control.source, nextValue);
        else control.source.value = nextValue;
        if (sync) syncControl(control);
        if (dispatch && previousValue !== nextValue) dispatchSourceEvents(control.source);
    }

    function handleEditorInput(control) {
        if (control.source.readOnly || control.source.disabled) return;
        const raw = control.editor.value.trim();
        if (!raw) {
            control.editor.setCustomValidity('');
            control.editor.classList.remove('is-invalid');
            control.invalid = false;
            writeSourceValue(control, '', { sync: false, dispatch: true });
            updateControlHint(control);
            return;
        }

        const converted = parseEditorDate(raw, settings.mode);
        if (converted) {
            control.editor.setCustomValidity('');
            control.editor.classList.remove('is-invalid');
            control.invalid = false;
            writeSourceValue(control, converted, { sync: true, dispatch: true });
            return;
        }

        // Clear a previous canonical value while the user is replacing it so an
        // incomplete/invalid visible value can never silently save the old date.
        control.editor.setCustomValidity(`Enter a valid ${settings.mode} date as YYYY-MM-DD.`);
        control.invalid = true;
        writeSourceValue(control, '', { sync: false, dispatch: true });
        if (control.touched) control.editor.classList.add('is-invalid');
        updateControlHint(control);
    }

    function enhanceDateInput(source) {
        if (!source || source.dataset.nepaliDateEnhanced === 'true' || !source.parentNode) return;
        if (!nativeValueDescriptor) return;
        source.dataset.nepaliDateEnhanced = 'true';
        source.classList.add('nepali-date-source');

        const wrapper = root.document.createElement('div');
        wrapper.className = 'nepali-date-control';
        const editor = root.document.createElement('input');
        editor.type = 'text';
        editor.id = `${source.id || `nepaliDate${controls.size + 1}`}CalendarDisplay`;
        editor.className = `${source.className || 'form-control'} nepali-date-visible`;
        editor.classList.remove('nepali-date-source');
        editor.name = '';
        editor.autocomplete = 'off';
        editor.inputMode = 'text';
        editor.placeholder = 'YYYY-MM-DD';
        editor.setAttribute('aria-label', source.getAttribute('aria-label') || 'Date in selected calendar');
        editor.required = source.required;
        editor.readOnly = source.readOnly;
        editor.disabled = source.disabled;

        const button = root.document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-outline-secondary nepali-date-button';
        button.innerHTML = '<i class="bi bi-calendar3" aria-hidden="true"></i>';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-controls', 'nepaliCalendarPopover');
        button.disabled = source.disabled || source.readOnly;

        const help = root.document.createElement('small');
        help.className = 'nepali-date-help text-muted';
        help.id = `${editor.id}Help`;
        editor.setAttribute('aria-describedby', help.id);

        wrapper.append(editor, button, help);
        source.insertAdjacentElement('afterend', wrapper);
        source.style.display = 'none';
        source.setAttribute('aria-hidden', 'true');
        source.tabIndex = -1;
        if (source.required) source.required = false;

        if (source.labels) {
            Array.from(source.labels).forEach(label => { label.htmlFor = editor.id; });
        }
        const localLabel = source.parentElement?.querySelector('label:not([for])');
        if (localLabel) editor.setAttribute('aria-label', localLabel.textContent.trim());

        const control = { source, wrapper, editor, button, help, touched: false, invalid: false };
        controls.set(source, control);

        // Keep existing application code working: source.value remains the
        // canonical Gregorian ISO date, while its visible editor follows mode.
        try {
            Object.defineProperty(source, 'value', {
                configurable: true,
                enumerable: nativeValueDescriptor.enumerable,
                get() { return nativeValueDescriptor.get.call(source); },
                set(value) {
                    nativeValueDescriptor.set.call(source, value);
                    syncControl(control);
                }
            });
        } catch (_) {
            // Standard browsers support an instance-level accessor. If not,
            // all app date setters are still synchronized by the mutation hooks.
        }

        editor.addEventListener('input', () => handleEditorInput(control));
        editor.addEventListener('change', () => {
            control.touched = true;
            if (control.invalid) editor.classList.add('is-invalid');
        });
        editor.addEventListener('blur', () => {
            control.touched = true;
            if (control.invalid) editor.classList.add('is-invalid');
            updateControlHint(control);
        });
        editor.addEventListener('keydown', event => {
            if (event.key === 'ArrowDown' && event.altKey) {
                event.preventDefault();
                openCalendar(control);
            }
        });
        button.addEventListener('click', () => openCalendar(control));

        const form = source.form;
        if (form && form.dataset.nepaliDateResetHook !== 'true') {
            form.dataset.nepaliDateResetHook = 'true';
            form.addEventListener('reset', () => {
                root.setTimeout(() => controls.forEach(syncControl), 0);
            });
        }
        syncControl(control);
    }

    function getModeMonthNames(mode) {
        if (mode === 'BS') {
            return (data?.meta?.month_names_en || []).map((name, index) => ({
                label: `${name} · ${(data?.meta?.month_names_ne || [])[index] || ''}`,
                short: (data?.meta?.month_names_ne || [])[index] || name
            }));
        }
        const english = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        return english.map(name => ({ label: name, short: name.slice(0, 3) }));
    }

    function dateForCalendarDay(year, monthIndex, day, mode) {
        if (mode === 'BS') return bsToAd(year, monthIndex + 1, day);
        const date = new Date(Date.UTC(year, monthIndex, day));
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== monthIndex || date.getUTCDate() !== day) return null;
        return ordinalToISO(Math.floor(date.getTime() / 86400000));
    }

    function dayOfWeek(iso) {
        const ordinal = isoToOrdinal(iso);
        return ordinal === null ? 0 : new Date(ordinal * 86400000).getUTCDay();
    }

    function monthLength(year, monthIndex, mode) {
        if (mode === 'BS') return getBSMonthLength(year, monthIndex + 1) || 0;
        return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    }

    function pickerYearRange(mode) {
        return mode === 'BS' ? [MIN_BS_YEAR, MAX_BS_YEAR] : [1900, 2200];
    }

    function createPicker() {
        if (!root.document || root.document.getElementById('nepaliCalendarPopover')) return root.document?.getElementById('nepaliCalendarPopover');
        const popover = root.document.createElement('div');
        popover.id = 'nepaliCalendarPopover';
        popover.className = 'nepali-calendar-popover';
        popover.setAttribute('role', 'dialog');
        popover.setAttribute('aria-modal', 'false');
        popover.setAttribute('aria-label', 'Select a date');
        popover.style.display = 'none';
        root.document.body.appendChild(popover);
        return popover;
    }

    function setPickerView(year, monthIndex) {
        const mode = settings.mode;
        const [minYear, maxYear] = pickerYearRange(mode);
        while (monthIndex < 0) { monthIndex += 12; year -= 1; }
        while (monthIndex > 11) { monthIndex -= 12; year += 1; }
        if (year < minYear || year > maxYear) return;
        const state = root.nepaliCalendarPickerState;
        if (!state) return;
        state.year = year;
        state.monthIndex = monthIndex;
        renderPicker();
    }

    function pickerWeekdayNames(mode) {
        if (mode === 'BS' && data?.meta?.weekday_names_ne) return data.meta.weekday_names_ne;
        if (data?.meta?.weekday_names_en) return data.meta.weekday_names_en;
        return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    }

    function renderPicker() {
        const popover = root.document?.getElementById('nepaliCalendarPopover');
        const active = root.nepaliCalendarPickerState;
        if (!popover || !active?.control) return;
        const mode = settings.mode;
        const monthNames = getModeMonthNames(mode);
        const [minYear, maxYear] = pickerYearRange(mode);
        const selectedISO = nativeValueDescriptor.get.call(active.control.source);
        const dayOne = dateForCalendarDay(active.year, active.monthIndex, 1, mode);
        const leadingBlanks = dayOne ? dayOfWeek(dayOne) : 0;
        const days = monthLength(active.year, active.monthIndex, mode);
        const weekdays = pickerWeekdayNames(mode);
        const today = localTodayISO();
        const yearOptions = [];
        for (let year = minYear; year <= maxYear; year += 1) {
            yearOptions.push(`<option value="${year}"${year === active.year ? ' selected' : ''}>${localizeDigits(year)}</option>`);
        }
        const monthOptions = monthNames.map((month, index) =>
            `<option value="${index}"${index === active.monthIndex ? ' selected' : ''}>${escapeHTML(month.label)}</option>`
        ).join('');
        const weekdayCells = weekdays.map((name, index) =>
            `<span class="nepali-calendar-weekday" title="${escapeHTML(data?.meta?.weekday_names_en?.[index] || name)}">${escapeHTML(name.slice(0, 2))}</span>`
        ).join('');

        const dayCells = [];
        for (let blank = 0; blank < leadingBlanks; blank += 1) dayCells.push('<span class="nepali-calendar-empty" aria-hidden="true"></span>');
        for (let day = 1; day <= days; day += 1) {
            const iso = dateForCalendarDay(active.year, active.monthIndex, day, mode);
            const source = active.control.source;
            const outsideBounds = Boolean(iso && ((source.min && iso < source.min) || (source.max && iso > source.max)));
            const isToday = iso === today;
            const isSelected = iso === selectedISO;
            const isSaturday = iso && dayOfWeek(iso) === 6;
            const dayLabel = `${localizeDigits(day)} ${monthNames[active.monthIndex].label} ${localizeDigits(active.year)}${isSaturday ? ', Saturday weekly holiday' : ''}`;
            dayCells.push(`<button type="button" class="nepali-calendar-day${isToday ? ' is-today' : ''}${isSelected ? ' is-selected' : ''}${isSaturday ? ' is-weekly-holiday' : ''}" data-iso="${iso || ''}"${outsideBounds || !iso ? ' disabled' : ''} aria-label="${escapeHTML(dayLabel)}"${isSelected ? ' aria-pressed="true"' : ''}>${localizeDigits(day)}</button>`);
        }

        const tierNotice = mode === 'BS' ? getTierNotice(active.year) : '';
        popover.innerHTML = `
            <div class="nepali-calendar-heading">
                <strong><i class="bi bi-calendar3 me-1" aria-hidden="true"></i>${mode === 'BS' ? 'Bikram Sambat' : 'Gregorian'} calendar</strong>
                <button type="button" class="btn-close" aria-label="Close date picker" data-calendar-close></button>
            </div>
            <div class="nepali-calendar-controls">
                <button type="button" class="btn btn-sm btn-outline-secondary" data-calendar-prev aria-label="Previous month"><i class="bi bi-chevron-left"></i></button>
                <select class="form-select form-select-sm" data-calendar-month aria-label="Month">${monthOptions}</select>
                <select class="form-select form-select-sm nepali-calendar-year" data-calendar-year aria-label="Year">${yearOptions.join('')}</select>
                <button type="button" class="btn btn-sm btn-outline-secondary" data-calendar-next aria-label="Next month"><i class="bi bi-chevron-right"></i></button>
            </div>
            <div class="nepali-calendar-grid" role="grid">
                ${weekdayCells}
                ${dayCells.join('')}
            </div>
            <div class="nepali-calendar-footer">
                <small class="nepali-calendar-tier${tierNotice ? ' is-projection' : ''}">${tierNotice ? escapeHTML(tierNotice) : (mode === 'BS' ? 'Officially attested month lengths' : 'Dates are saved as Gregorian AD')}</small>
                <div class="d-flex gap-2">
                    <button type="button" class="btn btn-sm btn-outline-primary" data-calendar-today>Today</button>
                    <button type="button" class="btn btn-sm btn-primary" data-calendar-close>Done</button>
                </div>
            </div>
        `;

        popover.querySelector('[data-calendar-prev]')?.addEventListener('click', () => setPickerView(active.year, active.monthIndex - 1));
        popover.querySelector('[data-calendar-next]')?.addEventListener('click', () => setPickerView(active.year, active.monthIndex + 1));
        popover.querySelector('[data-calendar-month]')?.addEventListener('change', event => setPickerView(active.year, Number(event.target.value)));
        popover.querySelector('[data-calendar-year]')?.addEventListener('change', event => setPickerView(Number(event.target.value), active.monthIndex));
        popover.querySelectorAll('[data-calendar-close]').forEach(button => button.addEventListener('click', closeCalendar));
        popover.querySelectorAll('[data-iso]:not(:disabled)').forEach(button => button.addEventListener('click', () => {
            chooseCalendarDate(active.control, button.dataset.iso);
        }));
        popover.querySelector('[data-calendar-today]')?.addEventListener('click', () => {
            chooseCalendarDate(active.control, localTodayISO());
        });
        positionPicker(active.control);
    }

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);
    }

    function positionPicker(control) {
        const popover = root.document?.getElementById('nepaliCalendarPopover');
        if (!popover || !control) return;
        popover.style.display = 'block';
        const anchor = control.wrapper.getBoundingClientRect();
        const size = popover.getBoundingClientRect();
        const margin = 8;
        let left = Math.min(Math.max(margin, anchor.left), root.innerWidth - size.width - margin);
        if (!Number.isFinite(left)) left = margin;
        let top = anchor.bottom + 6;
        if (top + size.height > root.innerHeight - margin && anchor.top > size.height + margin) {
            top = anchor.top - size.height - 6;
        }
        popover.style.left = `${left}px`;
        popover.style.top = `${Math.max(margin, top)}px`;
    }

    function openCalendar(control) {
        if (!control || control.button.disabled) return;
        const popover = createPicker();
        if (!popover) return;
        const active = root.nepaliCalendarPickerState;
        if (active?.control === control && popover.style.display !== 'none') {
            closeCalendar();
            return;
        }
        const sourceValue = nativeValueDescriptor.get.call(control.source);
        let year;
        let monthIndex;
        if (settings.mode === 'BS') {
            const bs = adToBs(sourceValue) || adToBs(localTodayISO());
            year = bs?.year || 2083;
            monthIndex = (bs?.month || 1) - 1;
        } else {
            const iso = formatADISO(sourceValue) || localTodayISO();
            const parts = iso.split('-').map(Number);
            year = parts[0];
            monthIndex = parts[1] - 1;
        }
        root.nepaliCalendarPickerState = { control, year, monthIndex };
        renderPicker();
        popover.style.display = 'block';
        root.requestAnimationFrame?.(() => positionPicker(control));
    }

    function closeCalendar() {
        const popover = root.document?.getElementById('nepaliCalendarPopover');
        if (popover) popover.style.display = 'none';
        root.nepaliCalendarPickerState = null;
    }

    function chooseCalendarDate(control, iso) {
        if (!control || !iso || isoToOrdinal(iso) === null) return;
        const source = control.source;
        if ((source.min && iso < source.min) || (source.max && iso > source.max)) return;
        control.touched = true;
        writeSourceValue(control, iso, { sync: true, dispatch: true });
        closeCalendar();
        control.editor.focus();
    }

    function updateAllControls() {
        controls.forEach(syncControl);
    }

    let appRefreshInProgress = false;
    let appRefreshRequested = false;

    async function refreshAppDateDisplays() {
        const app = root.document?.getElementById('mainApp');
        if (!app || app.style.display === 'none') return;
        if (appRefreshInProgress) {
            appRefreshRequested = true;
            return;
        }

        appRefreshInProgress = true;
        try {
            do {
                appRefreshRequested = false;
                // Dashboard update also moves matured records; run it first, then
                // re-render each date-bearing view from the refreshed cache.
                for (const name of [
                    'updateDashboard',
                    'loadFDRecords',
                    'loadMaturedFDRecords',
                    'updateAnalytics',
                    'loadCertificates',
                    'displayCalculationHistory',
                    'refreshNotifications',
                    'refreshOCRDateDisplay',
                    'refreshSmartEntryCalendarDisplays'
                ]) {
                    if (typeof root[name] !== 'function') continue;
                    try { await root[name](); }
                    catch (error) { console.warn(`Calendar refresh (${name}) failed:`, error); }
                }
            } while (appRefreshRequested);
        } finally {
            appRefreshInProgress = false;
        }
    }

    function setCalendarMode(mode, options = {}) {
        settings.mode = String(mode).toUpperCase() === 'BS' ? 'BS' : 'AD';
        persistSettings();
        updateHeader();
        updateAllControls();
        closeCalendar();
        refreshAppDateDisplays();
        if (options.toast && typeof root.showToast === 'function') {
            root.showToast(`Calendar switched to ${settings.mode === 'BS' ? 'Bikram Sambat (BS)' : 'Gregorian (AD)'}.`, 'success');
        }
        return settings.mode;
    }

    function setNepaliNumerals(enabled) {
        settings.nepaliNumerals = Boolean(enabled);
        persistSettings();
        updateHeader();
        updateAllControls();
        if (root.document?.getElementById('nepaliCalendarPopover')?.style.display !== 'none') renderPicker();
        refreshAppDateDisplays();
    }

    function applyCalendarPreferences(mode, nepaliNumerals) {
        if (mode !== undefined) settings.mode = String(mode).toUpperCase() === 'BS' ? 'BS' : 'AD';
        if (nepaliNumerals !== undefined) settings.nepaliNumerals = Boolean(nepaliNumerals);
        updateHeader();
        updateAllControls();
    }

    function initializeDateSystem() {
        if (!root.document || root.document.documentElement.dataset.nepaliCalendarReady === 'true') return;
        root.document.documentElement.dataset.nepaliCalendarReady = 'true';
        readSettings();
        createPicker();
        root.document.querySelectorAll('input[type="date"]').forEach(enhanceDateInput);
        updateHeader();

        root.document.addEventListener('pointerdown', event => {
            const popover = root.document.getElementById('nepaliCalendarPopover');
            const active = root.nepaliCalendarPickerState;
            if (!popover || popover.style.display === 'none' || !active) return;
            if (!popover.contains(event.target) && !active.control.wrapper.contains(event.target)) closeCalendar();
        });
        root.document.addEventListener('keydown', event => {
            if (event.key === 'Escape') closeCalendar();
        });

        if (typeof MutationObserver !== 'undefined' && root.document.body) {
            const observer = new MutationObserver(mutations => {
                mutations.forEach(mutation => mutation.addedNodes.forEach(node => {
                    if (node.nodeType !== 1) return;
                    if (node.matches?.('input[type="date"]')) enhanceDateInput(node);
                    node.querySelectorAll?.('input[type="date"]').forEach(enhanceDateInput);
                }));
            });
            observer.observe(root.document.body, { childList: true, subtree: true });
        }
    }

    const api = {
        bsToAd,
        adToBs,
        formatBSDate,
        formatDateForCalendar,
        parseEditorDate,
        getBSMonthLength,
        getYearTier,
        getTierNotice,
        getNepaliFiscalYear,
        getCalendarMode,
        areNepaliNumeralsEnabled,
        setCalendarMode,
        setNepaliNumerals,
        applyCalendarPreferences,
        initializeDateSystem,
        localTodayISO,
        data
    };

    root.BSCalendar = api;
    root.bsToAd = bsToAd;
    root.adToBs = adToBs;
    root.formatDateForCalendar = formatDateForCalendar;
    root.getNepaliFiscalYear = getNepaliFiscalYear;
    root.getCalendarMode = getCalendarMode;
    root.setCalendarMode = setCalendarMode;
    root.setNepaliNumerals = setNepaliNumerals;
    root.applyCalendarPreferences = applyCalendarPreferences;

    if (root.document) {
        if (root.document.readyState === 'loading') {
            root.document.addEventListener('DOMContentLoaded', initializeDateSystem, { once: true });
        } else {
            initializeDateSystem();
        }
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
