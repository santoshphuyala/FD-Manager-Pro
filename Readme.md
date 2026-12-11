
## 🚀 Quick Start

### Option 1: Local Setup (Recommended)

1. **Download all files**
   - Create a folder named `fd-manager-pro`
   - Save `index.html` in root folder
   - Create `css` folder and save `styles.css`
   - Create `js` folder and save all JS files

2. **Open in Browser**
   - Double-click `index.html`
   - Or right-click → Open With → Chrome/Firefox

3. **First Time Setup**
   - Create a 4-digit PIN
   - Add your first account holder
   - Start adding FDs!

### Option 2: Web Server

1. **Upload to Server**
   - Upload all files maintaining folder structure
   - No server-side processing needed

2. **Access**
   - Navigate to your URL
   - Works on any device with browser

## 🇳🇵 Nepal calendar and local conventions

- Use the **AD / BS** switch in the top bar to change date entry, custom calendar pickers, tables, dashboard dates and reports between Gregorian and Bikram Sambat.
- BS dates are converted to Gregorian ISO dates before saving, so existing records and backups remain compatible. The calendar is available offline and accepts Nepali numerals when enabled in **Settings → Display Settings**.
- The supplied month-length data covers **2000–2199 BS**. Years through 2083 are attested in the dataset; 2084 and later are projections, with 2100–2199 an explicitly indicative extrapolation. Confirm projected dates before relying on them for banking or legal deadlines.
- The dashboard summarizes maturities for Nepal's **Shrawan–Ashadh fiscal year**. Business-day calculations treat Saturday as Nepal's weekly holiday (Sunday–Friday are workdays); optional holiday dates can still be supplied to the calculation helper.
- For converter tests, run `node --test tests/nepali-calendar.test.js` from the project folder.

## 🧠 Smart FD entry and payout estimates

- **Paste an SMS or receipt:** paste text in the FD form and choose **Extract for review**. The offline parser looks for a known bank, NPR amounts (including lakh/crore and Nepali numerals), rate, tenure, and labeled BS/AD dates. It only fills fields; review them before saving.
- **Remembered holder details:** selecting an account holder shows the latest FD details. Choose **Use previous details** to copy bank, amount, rate and tenure; the new start date is not changed automatically.
- **Save & Add Another:** the form resets only after the asynchronous save finishes and retains the selected holder and bank.
- **Quick Add:** accepts custom BS/AD start dates and previews the maturity date using the selected calendar preference.
- **Bulk Paste:** paste a header-based CSV/TSV table or separate messages, review/edit parsed rows, then save the selected valid rows. Likely duplicates are marked and require confirmation.
- **Duplicate warnings:** records with the same holder, bank, amount and start date are flagged. They are not blocked; you can confirm that an identical FD is intentional.
- **BS payout schedules:** the calculator can show monthly payouts at each BS month-end or quarterly payouts at Ashadh, Ashwin, Poush and Chaitra month-ends (never Gregorian quarter ends). Estimates use actual days / 365, simple accrual on original principal, and pay any final partial period at maturity. They do not compound unless interest is reinvested; bank rules and TDS can differ.
- Smart-entry tests: `node --test tests/smart-entry.test.js tests/interest-schedule.test.js`.

## 🔧 Browser Requirements

- ✅ Google Chrome 90+
- ✅ Mozilla Firefox 88+
- ✅ Microsoft Edge 90+
- ✅ Safari 14+
- ❌ Internet Explorer (Not Supported)

## 📱 Mobile Installation (PWA)

### Android
1. Open in Chrome
2. Menu (⋮) → "Add to Home screen"
3. App icon appears on home screen

### iOS
1. Open in Safari
2. Share button → "Add to Home Screen"
3. App icon appears on home screen

## 💾 Data Storage

- All data stored in browser's localStorage
- Encrypted with AES-256
- No internet required after loading
- Data persists across sessions

## 🔒 Security Notes

1. **PIN Protection**
   - 4-digit PIN required
   - SHA-256 hashed storage
   - Cannot be recovered (only reset)

2. **Data Encryption**
   - All sensitive data encrypted
   - Encryption key derived from PIN

3. **Backups**
   - Regular backups recommended
   - Store backup files securely
   - Auto-backup available

## 🆘 Troubleshooting

### Problem: Files not loading
**Solution:** Ensure all files in correct folders

### Problem: OCR not working
**Solution:** Check internet connection (OCR library loads from CDN)

### Problem: Data disappeared
**Solution:** Restore from backup file

### Problem: Charts not showing
**Solution:** Clear browser cache, reload page

## 📞 Support

For issues or questions:
- Check troubleshooting section in main documentation
- Review FAQ
- Check browser console for errors

## 📄 License

Free for personal and commercial use.
No warranty provided.

---

**Version:** 4.2
**Last Updated:** December 2026
