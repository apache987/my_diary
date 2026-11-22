import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
    View,
    Text,
    TextInput,
    Pressable,
    StyleSheet,
    Alert,
} from 'react-native';

import PagerView from 'react-native-pager-view';

import {
    KeyboardChatScrollView,
    KeyboardStickyView,
} from 'react-native-keyboard-controller';

import {
    useSQLiteContext,
} from 'expo-sqlite';

import {
    getDiaryEntries,
    getTagNames,
    insertDiaryEntry,
    insertTag,
    updateDiaryEntry,
    deleteDiaryEntry,
    DiaryEntry,
} from './database/database';

// 日付をYYYY-MM-DD形式に変換する
const toDateKey = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

const today = new Date();
today.setHours(12, 0, 0, 0);

const DAYS_BEFORE = 14;

const datePages = Array.from({ length: 22 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() + index - DAYS_BEFORE);

    return {
        key: toDateKey(date),
        label: date.toLocaleDateString('ja-JP', {
            month: 'long',
            day: 'numeric',
            weekday: 'short',
        }),
    };
});

const todayKey = toDateKey(today);

export default function MyDiaryScreen() {
    const db = useSQLiteContext();
    const [selectedDate, setSelectedDate] =
        useState<string>(todayKey);

    const [diaryEntries, setDiaryEntries] =
        useState<DiaryEntry[]>([]);

    const [registeredTags, setRegisteredTags] =
        useState<string[]>([]);

    const [editingEntryId, setEditingEntryId] =
        useState<number | null>(null);

    const [inputText, setInputText] = useState<string>('');

    // 投稿時に選択しているタグ
    const [selectedTags, setSelectedTags] =
        useState<string[]>([]);

    // 新規登録するタグの名前
    const [newTagName, setNewTagName] =
        useState<string>('');

    // タグ選択パネルの開閉
    const [isTagPickerOpen, setIsTagPickerOpen] =
        useState<boolean>(false);


    useFocusEffect(useCallback(() => {
        let active = true;

        const loadData = async () => {
            try {
                const [entries, tags] = await Promise.all([
                    getDiaryEntries(db),
                    getTagNames(db),
                ]);

                if (active) {
                    setDiaryEntries(entries);
                    setRegisteredTags(tags);
                    setSelectedTags((previous) => previous.filter((tag) => tags.includes(tag)));
                }
            } catch (error) {
                console.error('データの読み込みに失敗:', error);
                Alert.alert(
                    '読み込みエラー',
                    '日記とタグを読み込めませんでした。'
                );
            }
        };

        loadData();

        return () => {
            active = false;
        };
    }, [db]));

    // タグを選択・解除する
    const toggleTag = (tag: string) => {
        setSelectedTags((prevTags) => {
            if (prevTags.includes(tag)) {
                return prevTags.filter((item) => item !== tag);
            }

            return [...prevTags, tag];
        });
    };

    // 新しいタグを登録する

    const handleAddTag = async () => {
        const name = newTagName.trim();

        if (name === '' || registeredTags.includes(name)) {
            return;
        }

        try {
            await insertTag(db, name);

            const tags = await getTagNames(db);
            setRegisteredTags(tags);

            setSelectedTags((prevTags) => {
                if (prevTags.includes(name)) {
                    return prevTags;
                }

                return [...prevTags, name];
            });

            setNewTagName('');
        } catch (error) {
            console.error('タグの登録に失敗:', error);
            Alert.alert('エラー', 'タグを登録できませんでした。');
        }
    };


    const startEditing = (entry: DiaryEntry) => {
        setEditingEntryId(entry.id);
        setInputText(entry.text);
        setSelectedTags([...entry.tags]);
        setIsTagPickerOpen(false);
    };

    const cancelEditing = () => {
        setEditingEntryId(null);
        setInputText('');
        setSelectedTags([]);
        setIsTagPickerOpen(false);
    };

    // 日記を投稿する

    const [isSaving, setIsSaving] = useState(false);


    const handlePost = async () => {
        const text = inputText.trim();

        if (text === '' || isSaving) {
            return;
        }

        setIsSaving(true);

        try {
            if (editingEntryId !== null) {
                // 既存の日記を編集する
                await updateDiaryEntry(
                    db,
                    editingEntryId,
                    text,
                    [...selectedTags]
                );
            } else {
                // 新しい日記を投稿する
                const now = new Date();
                const time = now.toLocaleTimeString('ja-JP', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                });

                await insertDiaryEntry(db, {
                    date: selectedDate,
                    text: text,
                    time: time,
                    tags: [...selectedTags],
                });
            }

            // 保存後に日記一覧を再取得
            const entries = await getDiaryEntries(db);
            setDiaryEntries(entries);

            // 入力欄と編集状態を初期化
            cancelEditing();
        } catch (error) {
            console.error('日記の保存に失敗:', error);
            Alert.alert(
                '保存エラー',
                '日記を保存できませんでした。'
            );
        } finally {
            setIsSaving(false);
        }
    };

    const confirmDelete = (entry: DiaryEntry) => {
        Alert.alert(
            '日記を削除',
            'この日記を削除しますか？削除すると元に戻せません。',
            [
                {
                    text: 'キャンセル',
                    style: 'cancel',
                },
                {
                    text: '削除',
                    style: 'destructive',
                    onPress: async () => {
                        if (isSaving) {
                            return;
                        }

                        setIsSaving(true);

                        try {
                            await deleteDiaryEntry(db, entry.id);

                            const entries = await getDiaryEntries(db);
                            setDiaryEntries(entries);

                            if (editingEntryId === entry.id) {
                                cancelEditing();
                            }
                        } catch (error) {
                            console.error('日記の削除に失敗:', error);
                            Alert.alert(
                                '削除エラー',
                                '日記を削除できませんでした。'
                            );
                        } finally {
                            setIsSaving(false);
                        }
                    },
                },
            ]
        );
    };

    const showEntryMenu = (entry: DiaryEntry) => {
        Alert.alert(
            '日記の操作',
            '操作を選択してください。',
            [
                {
                    text: '編集',
                    onPress: () => startEditing(entry),
                },
                {
                    text: '削除',
                    style: 'destructive',
                    onPress: () => confirmDelete(entry),
                },
                {
                    text: 'キャンセル',
                    style: 'cancel',
                },
            ]
        );
    };

    return (
        <View style={styles.container}>
            <Text style={styles.date}>
                {datePages.find(
                    (page) => page.key === selectedDate
                )?.label}
            </Text>

            {/* 日付ごとの日記画面 */}
            <PagerView
                style={styles.list}
                initialPage={DAYS_BEFORE}
                onPageSelected={(event) => {
                    const index = event.nativeEvent.position;
                    const page = datePages[index];

                    if (page) {
                        setSelectedDate(page.key);
                    }
                }}
            >
                {datePages.map((page) => (
                    <View key={page.key} style={styles.page}>
                        <KeyboardChatScrollView
                            style={styles.list}
                            contentContainerStyle={styles.listContent}
                            keyboardShouldPersistTaps="handled"
                        >
                            {diaryEntries
                                .filter(
                                    (entry) => entry.date === page.key
                                )
                                .map((entry) => (
                                    <Pressable
                                        key={entry.id}
                                        style={styles.bubble}
                                        onLongPress={() => showEntryMenu(entry)}
                                        delayLongPress={500}
                                    >
                                        <Text style={styles.diaryText}>
                                            {entry.text}
                                        </Text>

                                        <View style={styles.entryFooter}>
                                            <View style={styles.entryTags}>
                                                {entry.tags.map((tag) => (
                                                    <Text
                                                        key={tag}
                                                        style={styles.entryTagText}
                                                    >
                                                        #{tag}
                                                    </Text>
                                                ))}
                                            </View>

                                            <Text style={styles.time}>
                                                {entry.time}
                                            </Text>
                                        </View>
                                    </Pressable>
                                ))}
                        </KeyboardChatScrollView>
                    </View>
                ))}
            </PagerView>

            {/* キーボードに追従する入力エリア */}
            <KeyboardStickyView>
                <View style={styles.composer}>
                    <View style={styles.composer}>
                        {editingEntryId !== null && (
                            <View style={styles.editBar}>
                                <Text style={styles.editBarText}>
                                    日記を編集中
                                </Text>

                                <Pressable
                                    onPress={cancelEditing}
                                    disabled={isSaving}
                                >
                                    <Text style={styles.cancelText}>
                                        キャンセル
                                    </Text>
                                </Pressable>
                            </View>
                        )}

                        {/* ここから既存のタグ選択パネルなど */}
                    </View>
                    {/* タグ選択パネル */}
                    {isTagPickerOpen && (
                        <View style={styles.tagPanel}>
                            <Text style={styles.tagPanelTitle}>
                                タグを選択
                            </Text>

                            <View style={styles.tagList}>
                                {registeredTags.map((tag) => {
                                    const isSelected =
                                        selectedTags.includes(tag);

                                    return (
                                        <Pressable
                                            key={tag}
                                            style={[
                                                styles.tagChip,
                                                isSelected &&
                                                    styles.selectedTagChip,
                                            ]}
                                            onPress={() => toggleTag(tag)}
                                        >
                                            <Text style={styles.tagChipText}>
                                                {isSelected ? '✓ ' : ''}
                                                #{tag}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>

                            <View style={styles.tagRegisterRow}>
                                <TextInput
                                    style={styles.tagNameInput}
                                    placeholder="新しいタグ名"
                                    placeholderTextColor="#888888"
                                    value={newTagName}
                                    onChangeText={setNewTagName}
                                    onSubmitEditing={handleAddTag}
                                    returnKeyType="done"
                                />
                                <Pressable
                                    style={[
                                        styles.registerButton,
                                        (!newTagName.trim() ||
                                            registeredTags.includes(newTagName.trim())) &&
                                            styles.disabledButton,
                                    ]}
                                    onPress={handleAddTag}
                                    disabled={
                                        !newTagName.trim() ||
                                        registeredTags.includes(newTagName.trim())
                                    }
                                >
                                    <Text style={styles.registerButtonText}>
                                        登録
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    )}

                    {/* 選択中のタグ */}
                    {selectedTags.length > 0 && (
                        <View style={styles.selectedTagList}>
                            {selectedTags.map((tag) => (
                                <Text
                                    key={tag}
                                    style={styles.selectedTagText}
                                >
                                    #{tag}
                                </Text>
                            ))}
                        </View>
                    )}

                    {/* 日記入力欄 */}
                    <View style={styles.inputArea}>
                        <Pressable
                            style={styles.tagButton}
                            onPress={() => {
                                setIsTagPickerOpen((prev) => !prev);
                            }}
                        >
                            <Text style={styles.tagButtonText}>
                                #
                            </Text>
                        </Pressable>

                        <TextInput
                            style={styles.input}
                            placeholder="今日の出来事を入力..."
                            placeholderTextColor="#888888"
                            value={inputText}
                            onChangeText={setInputText}
                            multiline
                        />
                        <Pressable
                            style={[
                                styles.postButton,
                                (!inputText.trim() || isSaving) &&
                                    styles.disabledButton,
                            ]}
                            onPress={handlePost}
                            disabled={!inputText.trim() || isSaving}
                        >
                            <Text style={styles.postButtonText}>
                                {isSaving
                                    ? '保存中'
                                    : editingEntryId !== null
                                        ? '更新'
                                        : '投稿'}
                            </Text>
                        </Pressable>
                    </View>
                </View>
            </KeyboardStickyView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F5F5F5',
        paddingTop: 16,
        paddingHorizontal: 16,
        paddingBottom: 12,
    },
    date: {
        textAlign: 'center',
        fontSize: 14,
        color: '#666666',
        marginBottom: 12,
    },
    list: {
        flex: 1,
    },
    listContent: {
        paddingBottom: 16,
    },
    page: {
        flex: 1,
    },
    bubble: {
        backgroundColor: '#B4E6A2',
        padding: 14,
        borderRadius: 16,
        maxWidth: '85%',
        alignSelf: 'flex-end',
        marginBottom: 12,
    },
    diaryText: {
        fontSize: 16,
        lineHeight: 24,
        color: '#222222',
    },
    entryFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginTop: 8,
        gap: 12,
    },
    entryTags: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        flexShrink: 1,
        gap: 6,
    },
    entryTagText: {
        fontSize: 12,
        color: '#357746',
    },
    time: {
        fontSize: 11,
        color: '#666666',
    },
    composer: {
        backgroundColor: '#F5F5F5',
    },
    inputArea: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        paddingTop: 12,
        gap: 8,
    },
    input: {
        flex: 1,
        height: 72,
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        fontSize: 16,
        textAlignVertical: 'top',
    },
    postButton: {
        backgroundColor: '#16A34A',
        paddingHorizontal: 14,
        paddingVertical: 14,
        borderRadius: 12,
    },
    disabledButton: {
        backgroundColor: '#AAAAAA',
    },
    postButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
    tagButton: {
        height: 48,
        width: 40,
        borderRadius: 12,
        backgroundColor: '#DDDDDD',
        justifyContent: 'center',
        alignItems: 'center',
    },
    tagButtonText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#444444',
    },
    tagPanel: {
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        padding: 12,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#DDDDDD',
    },
    tagPanelTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        marginBottom: 12,
    },
    tagList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    tagChip: {
        backgroundColor: '#EEEEEE',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
    },
    selectedTagChip: {
        backgroundColor: '#B4E6A2',
    },
    tagChipText: {
        fontSize: 14,
        color: '#222222',
    },
    tagRegisterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    tagNameInput: {
        flex: 1,
        height: 42,
        backgroundColor: '#F5F5F5',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 8,
        paddingHorizontal: 12,
        fontSize: 14,
    },
    registerButton: {
        backgroundColor: '#16A34A',
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 8,
    },
    registerButtonText: {
        color: '#FFFFFF',
        fontWeight: 'bold',
    },
    selectedTagList: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 8,
    },
    selectedTagText: {
        color: '#357746',
        fontSize: 13,
        fontWeight: 'bold',
    },

    editBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#E3F1DF',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 8,
    },
    editBarText: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#357746',
    },
    cancelText: {
        fontSize: 14,
        color: '#666666',
        fontWeight: 'bold',
    },
});
