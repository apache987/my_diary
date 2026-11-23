import type { DiaryEntry } from '../../database/database';

export function dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function monthDays(month: Date): (string | null)[] {
    const year = month.getFullYear();
    const index = month.getMonth();
    const offset = new Date(year, index, 1).getDay();
    const count = new Date(year, index + 1, 0).getDate();
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, cell) => {
        const day = cell - offset + 1;
        return day > 0 && day <= count ? dateKey(new Date(year, index, day)) : null;
    });
}

// 日付の件数と日記一覧には、同じ投稿単位の絞り込みを適用する。
export function groupFilteredEntries(entries: DiaryEntry[], tags: string[]): Map<string, DiaryEntry[]> {
    const grouped = new Map<string, DiaryEntry[]>();
    for (const entry of entries) {
        if (tags.length > 0 && !entry.tags.some((tag) => tags.includes(tag))) continue;
        const day = grouped.get(entry.date) ?? [];
        day.push(entry);
        grouped.set(entry.date, day);
    }
    return grouped;
}
