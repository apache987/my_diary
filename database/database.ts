
import type { SQLiteDatabase } from 'expo-sqlite';

export const DEFAULT_TAGS: readonly string[] = ['日常', '仕事', '勉強', '旅行'];

// 日記データの型
export type DiaryEntry = {
    id: number;
    date: string;
    text: string;
    time: string;
    tags: string[];
};

// SQLiteから読み取る日記の型
type DiaryRow = Omit<DiaryEntry, 'tags'>;

// SQLiteから読み取る日記とタグの対応関係
type DiaryTagRow = {
    diary_id: number;
    name: string;
};

// データベースの初期化
export async function initializeDatabase(
    db: SQLiteDatabase
): Promise<void> {
    await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
    `);

    const result = await db.getFirstAsync<{
        user_version: number;
    }>('PRAGMA user_version');

    const version = result?.user_version ?? 0;

    if (version > 1) {
        throw new Error('未対応のデータベースバージョンです');
    }

    if (version === 1) {
        return;
    }

    await db.withTransactionAsync(async () => {
        await db.execAsync(`
            CREATE TABLE IF NOT EXISTS diary_entries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL,
                text TEXT NOT NULL,
                time TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tags (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE
            );

            CREATE TABLE IF NOT EXISTS diary_tags (
                diary_id INTEGER NOT NULL,
                tag_id INTEGER NOT NULL,
                PRIMARY KEY (diary_id, tag_id),
                FOREIGN KEY (diary_id)
                    REFERENCES diary_entries(id)
                    ON DELETE CASCADE,
                FOREIGN KEY (tag_id)
                    REFERENCES tags(id)
                    ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_diary_date
                ON diary_entries(date);
        `);

        // 初回起動時に登録するタグ
        for (const name of DEFAULT_TAGS) {
            await db.runAsync(
                'INSERT OR IGNORE INTO tags (name) VALUES (?)',
                name
            );
        }

        await db.execAsync('PRAGMA user_version = 1');
    });
}

// 登録済みのタグ一覧を取得
export async function getTagNames(
    db: SQLiteDatabase
): Promise<string[]> {
    const rows = await db.getAllAsync<{ name: string }>(
        'SELECT name FROM tags ORDER BY id'
    );

    return rows.map((row) => row.name);
}

// 新しいタグを登録
export async function insertTag(
    db: SQLiteDatabase,
    name: string
): Promise<void> {
    await db.runAsync(
        'INSERT OR IGNORE INTO tags (name) VALUES (?)',
        name
    );
}

// 日記を取得
export async function getDiaryEntries(
    db: SQLiteDatabase
): Promise<DiaryEntry[]> {
    const entries = await db.getAllAsync<DiaryRow>(
        `SELECT id, date, text, time
         FROM diary_entries
         ORDER BY date, id`
    );

    const tagRows = await db.getAllAsync<DiaryTagRow>(
        `SELECT dt.diary_id, t.name
         FROM diary_tags AS dt
         JOIN tags AS t ON dt.tag_id = t.id
         ORDER BY dt.diary_id, t.id`
    );

    const tagsByEntry = new Map<number, string[]>();

    for (const row of tagRows) {
        const tags = tagsByEntry.get(row.diary_id) ?? [];
        tags.push(row.name);
        tagsByEntry.set(row.diary_id, tags);
    }

    return entries.map((entry) => ({
        ...entry,
        tags: tagsByEntry.get(entry.id) ?? [],
    }));
}

// 日記と選択したタグを一緒に保存
export async function insertDiaryEntry(
    db: SQLiteDatabase,
    entry: Omit<DiaryEntry, 'id'>
): Promise<void> {
    await db.withExclusiveTransactionAsync(async (tx) => {
        const result = await tx.runAsync(
            `INSERT INTO diary_entries (date, text, time)
             VALUES (?, ?, ?)`,
            entry.date,
            entry.text,
            entry.time
        );

        const diaryId = result.lastInsertRowId;

        for (const name of entry.tags) {
            const tag = await tx.getFirstAsync<{ id: number }>(
                'SELECT id FROM tags WHERE name = ?',
                name
            );

            if (!tag) {
                throw new Error(`タグが見つかりません: ${name}`);
            }

            await tx.runAsync(
                `INSERT INTO diary_tags (diary_id, tag_id)
                 VALUES (?, ?)`,
                diaryId,
                tag.id
            );
        }
    });
}


export async function updateDiaryEntry(
    db: SQLiteDatabase,
    id: number,
    text: string,
    tags: string[]
): Promise<void> {
    await db.withExclusiveTransactionAsync(async (tx) => {
        // 日記本文を更新する
        const result = await tx.runAsync(
            'UPDATE diary_entries SET text = ? WHERE id = ?',
            text,
            id
        );

        if (result.changes === 0) {
            throw new Error('編集対象の日記が見つかりません');
        }

        // 既存のタグとの紐付けを解除する
        await tx.runAsync(
            'DELETE FROM diary_tags WHERE diary_id = ?',
            id
        );

        // 新しく選択したタグを紐付ける
        for (const name of tags) {
            const tag = await tx.getFirstAsync<{ id: number }>(
                'SELECT id FROM tags WHERE name = ?',
                name
            );

            if (!tag) {
                throw new Error(`タグが見つかりません: ${name}`);
            }

            await tx.runAsync(
                `INSERT INTO diary_tags (diary_id, tag_id)
                 VALUES (?, ?)`,
                id,
                tag.id
            );
        }
    });
}


// 日記とタグとの関連付けを一緒に削除する
export async function deleteDiaryEntry(
    db: SQLiteDatabase,
    id: number,
): Promise<void> {
    await db.withExclusiveTransactionAsync(async (tx) => {
        await tx.runAsync('DELETE FROM diary_tags WHERE diary_id = ?', id);

        const result = await tx.runAsync('DELETE FROM diary_entries WHERE id = ?', id);
        if (result.changes === 0) {
            throw new Error('削除対象の日記が見つかりません');
        }
    });
}

export async function deleteTag(
    db: SQLiteDatabase,
    name: string,
): Promise<void> {
    if (DEFAULT_TAGS.includes(name)) {
        throw new Error(`デフォルトタグは削除できません: ${name}`);
    }

    await db.withExclusiveTransactionAsync(async (tx) => {
        // 排他トランザクションは別接続のため、外部キーの自動削除に依存しない。
        await tx.runAsync(
            `DELETE FROM diary_tags
             WHERE tag_id IN (SELECT id FROM tags WHERE name = ?)`,
            name
        );
        const result = await tx.runAsync('DELETE FROM tags WHERE name = ?', name);
        if (result.changes === 0) {
            throw new Error(`タグが見つかりません: ${name}`);
        }
    });
}
