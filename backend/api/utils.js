// backend/api/utils.js
// ─────────────────────────────────────────────────────────────────────────────
// Pure utility helpers — no DB, no service, no side-effects.
// All methods are static — import once, use as Utils.method().
//
// Usage:
//   const Utils = require('../utils');
//   Utils.cleanString('  Hello  ');
//   Utils.StringToDate('15/03/2024');
// ─────────────────────────────────────────────────────────────────────────────

'use strict';

class Utils {

    // ─────────────────────────────────────────────────────────
    // ── STRING ───────────────────────────────────────────────
    // ─────────────────────────────────────────────────────────

    /**
     * Normalize a string for consistent comparison:
     * trim → NFC → remove zero-width / NBSP → collapse spaces → lowercase
     * @param {string|null|undefined} str
     * @returns {string}
     */
    static cleanString(str) {
        return (str || '')
            .trim()
            .normalize('NFC')
            .replace(/\u200B/g, '')   // zero-width space
            .replace(/\u00A0/g, ' ')  // non-breaking space → regular space
            .replace(/\s+/g, ' ')     // collapse multiple spaces
            .toLowerCase();
    }

    /**
     * Normalized equality — compares two strings after cleanString().
     * @param {string} a
     * @param {string} b
     * @returns {boolean}
     */
    static stringCompare(a, b) {
        return Utils.cleanString(a) === Utils.cleanString(b);
    }

    /**
     * Normalize string fields on an array of objects in-place.
     * @param {object[]} data
     * @param {string[]|null} fieldList  — null/[] = all string fields
     * @returns {object[]} same array (mutated)
     * @example
     * Utils.convertToLower(rows, ['item_hin', 'item_eng']);
     */
    static convertToLower(data, fieldList = null) {
        const norm = v => (v ? String(v).trim().toLowerCase().normalize('NFC') : null);
        for (const row of data) {
            const keys = (fieldList && fieldList.length) ? fieldList : Object.keys(row);
            for (const k of keys) {
                if (typeof row[k] === 'string') row[k] = norm(row[k]);
            }
        }
        return data;
    }


    // ─────────────────────────────────────────────────────────
    // ── DATE ─────────────────────────────────────────────────
    // ─────────────────────────────────────────────────────────

    /**
     * Excel serial date → JS Date
     * @param {number} intDate
     * @returns {Date}
     */
    static ExcelDateToJSDate(intDate) {
        if (typeof intDate !== 'number' || !isFinite(intDate) || intDate <= 0) return undefined;
        const d = new Date((Math.floor(intDate - 25569) * 86400) * 1000);
        return !isNaN(d.getTime()) ? d : undefined;
    }

    /**
     * Excel serial date → Unix timestamp (seconds)
     * @param {number} intDate
     * @returns {number|undefined}
     */
    static ExcelDateToUnixSDate(intDate) {
        if (typeof intDate !== 'number' || !isFinite(intDate) || intDate <= 0) return undefined;
        return Math.floor(intDate - 25569) * 86400;
    }

    /**
     * Parse date string → JS Date.
     * Supports: `yyyy-mm-dd`, `dd/mm/yyyy`, `dd-mm-yy`, `dd-MMM-yyyy` (separators: . / - space)
     * @param {string} stringDate
     * @returns {Date|undefined}
     */
    static StringToDate(stringDate) {
        if (stringDate === null || stringDate === undefined) return undefined;
        if (stringDate instanceof Date) return !isNaN(stringDate.getTime()) ? stringDate : undefined;
        let str = String(stringDate).trim();
        if (!str) return undefined;
        if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
            const iso = new Date(str);
            return !isNaN(iso.getTime()) ? iso : undefined;
        }
        str = str.replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?$/i, '').replace(/^[./,\s-]+|[./,\s-]+$/g, '');
        const p = str.split(/[./,\s-]+/).filter(Boolean);
        if (!p || p.length !== 3) return undefined;
        const monthMap = {
            jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
            apr: '04', april: '04', may: '05', jun: '06', june: '06',
            jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09', september: '09',
            oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12'
        };
        const expandYear = (yr) => {
            if (!/^\d{2,4}$/.test(yr)) return null;
            if (yr.length === 4) return yr;
            const cutoff = (new Date().getFullYear() % 100) + 15;
            return (parseInt(yr, 10) <= cutoff ? '20' : '19') + yr;
        };
        const normM = (m) => monthMap[m.toLowerCase()] || (/^\d{1,2}$/.test(m) ? m.padStart(2, '0') : null);
        let year, month, day;
        if (p[0].length === 4 && /^\d{4}$/.test(p[0])) {
            year = p[0]; month = normM(p[1]); day = /^\d{1,2}$/.test(p[2]) ? p[2].padStart(2, '0') : null;
        } else {
            year = expandYear(p[2]); month = normM(p[1]); day = /^\d{1,2}$/.test(p[0]) ? p[0].padStart(2, '0') : null;
            if (month && day && Number(month) > 12 && Number(month) <= 31 && Number(day) >= 1 && Number(day) <= 12 && /^\d{1,2}$/.test(p[1])) {
                [day, month] = [month, day];
            }
        }
        if (!year || !month || !day || Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31) return undefined;
        const d = new Date(`${year}-${month}-${day}`);
        return !isNaN(d.getTime()) ? d : undefined;
    }

    /**
     * Parse date string → Unix timestamp (seconds)
     * @param {string} stringDate
     * @returns {number|undefined}
     */
    static StringToUnixSDate(stringDate) {
        const d = Utils.StringToDate(stringDate);
        return (d && !isNaN(d.getTime())) ? d.getTime() / 1000 : undefined;
    }

    /**
     * Julian Day Number → JS Date  (JDN 2440587.5 = Unix epoch)
     * @param {number} julianDate
     * @returns {Date}
     */
    static JulianDateToJSDate(julianDate) {
        return new Date((julianDate - 2440587.5) * 86400000);
    }


    // ─────────────────────────────────────────────────────────
    // ── MONTH / RANGE ─────────────────────────────────────────
    // ─────────────────────────────────────────────────────────

    /**
     * Sort a sparse month list and fill all months between min and max.
     * @param {number[]} arrMonth
     * @returns {number[]}  e.g. [3,7] → [3,4,5,6,7]
     */
    static sortAndFillMonths(arrMonth = [1, 12]) {
        const sorted = [...arrMonth].sort((a, b) => a - b);
        const result = [];
        for (let m = sorted[0]; m <= sorted[sorted.length - 1]; m++) result.push(m);
        return result;
    }

    /**
     * Same as sortAndFillMonths() but returns zero-padded strings.
     * @param {number[]} arrMonth
     * @returns {string[]}  e.g. ["03","04","05","06","07"]
     */
    static sortAndFillMonthsString(arrMonth = [1, 12]) {
        return Utils.sortAndFillMonths(arrMonth).map(m => String(m).padStart(2, '0'));
    }


    // ─────────────────────────────────────────────────────────
    // ── SQL ───────────────────────────────────────────────────
    // ─────────────────────────────────────────────────────────

    /**
     * Build a quoted CSV string for SQL IN clauses.
     * ⚠️ Use only with trusted / pre-validated values — not bound parameters.
     * @param {Array} array
     * @returns {string}  e.g. "'foo','bar','baz'"
     * @example
     * db.prepare(`SELECT * FROM item WHERE _id IN (${Utils.sqlIn([1,2,3])})`).all();
     */
    static sqlIn(array) {
        return array.map(v => `'${v}'`).join(',');
    }


    // ─────────────────────────────────────────────────────────
    // ── MISC ─────────────────────────────────────────────────
    // ─────────────────────────────────────────────────────────

    /**
     * Convert a string or Excel serial number to an ISO date string (yyyy-mm-dd).
     *   string → parsed via StringToDate()
     *   number → parsed via ExcelDateToJSDate()
     * @param {string|number} data
     * @returns {string}  e.g. "2024-03-15"
     */
    static setDateFormat(data) {
        if (data === null || data === undefined || data === '') return null;
        let d;
        if (typeof data === 'string') {
            d = Utils.StringToDate(data);
        } else if (typeof data === 'number') {
            d = Utils.ExcelDateToJSDate(data);
        } else if (data instanceof Date) {
            d = data;
        }
        return (d instanceof Date && !isNaN(d.getTime())) ? d.toISOString().split('T')[0] : null;
    }

    /**
     * Convert a string or Excel serial number to a Unix timestamp (seconds).
     *   string → parsed via StringToUnixSDate()
     *   number → parsed via ExcelDateToUnixSDate()
     * @param {string|number} data
     * @returns {number|null}
     */
    static setDateUnixSecond(data) {
        if (data === null || data === undefined || data === '') return null;
        let sec;
        if (typeof data === 'string') {
            sec = Utils.StringToUnixSDate(data);
        } else if (typeof data === 'number') {
            sec = Utils.ExcelDateToUnixSDate(data);
        }
        return (typeof sec === 'number' && isFinite(sec)) ? sec : null;
    }

    /**
     * Check if a value is a non-null object (excludes null, undefined, primitives).
     * @param {*} value
     * @returns {boolean}
     */
    static isObject(value) {
        return typeof value === 'object' && value !== null && value !== undefined;
    }

}

module.exports = Utils;

