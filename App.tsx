import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
    View,
    Text,
    TextInput,
    Pressable,
    StyleSheet,
    Alert,
    Keyboard,
    type LayoutChangeEvent,
} from 'react-native';

import PagerView from 'react-native-pager-view';

import {
    KeyboardChatScrollView,
    KeyboardStickyView,
    type KeyboardChatScrollViewRef,
} from 'react-native-keyboard-controller';

import {
    useSQLiteContext,
} from 'expo-sqlite';

import {
    getDiaryEntries,
    getTagNames,
    insertDiaryEntry,
    insertLinkedDiaryEntry,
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
    const pagerRef = useRef<PagerView>(null);
    const scrollRefs = useRef(new Map<string, KeyboardChatScrollViewRef>());
    const entryPositions = useRef(new Map<number, number>());
    const linkNavigationTargetRef = useRef<{ entryId: number; date: string } | null>(null);
    const [selectedDate, setSelectedDate] =
        useState<string>(todayKey);

    const [diaryEntries, setDiaryEntries] =
        useState<DiaryEntry[]>([]);

    const [registeredTags, setRegisteredTags] =
        useState<string[]>([]);

    const [editingEntryId, setEditingEntryId] =
        useState<number | null>(null);

    const [relatedSource, setRelatedSource] =
        useState<DiaryEntry | null>(null);

    const [relatedDate, setRelatedDate] =
        useState<string>(todayKey);

    const [highlightedEntryId, setHighlightedEntryId] =
        useState<number | null>(null);

    const [pendingScrollEntryId, setPendingScrollEntryId] =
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
            linkNavigationTargetRef.current = null;
            setHighlightedEntryId(null);
            setPendingScrollEntryId(null);
        };
    }, [db]));

    const scrollToEntry = useCallback((entryId: number, date: string) => {
        const position = entryPositions.current.get(entryId);
        if (position === undefined) {
            return;
        }

        scrollRefs.current.get(date)?.scrollTo({
            y: Math.max(0, position - 12),
            animated: true,
        });
        setPendingScrollEntryId(null);
    }, []);

    const navigateToEntry = useCallback((entryId: number, date: string) => {
        const pageIndex = datePages.findIndex((page) => page.key === date);
        if (pageIndex < 0) {
            Alert.alert('表示できません', '関連日記の日付は現在の表示範囲外です。');
            return;
        }

        Keyboard.dismiss();
        linkNavigationTargetRef.current = { entryId, date };
        setHighlightedEntryId(entryId);
        setPendingScrollEntryId(entryId);
        setSelectedDate(date);
        pagerRef.current?.setPage(pageIndex);

        setTimeout(() => scrollToEntry(entryId, date), 250);
    }, [scrollToEntry]);

    const openLinkedEntry = (entry: DiaryEntry) => {
        if (entry.linkedEntryId === null) {
            return;
        }

        const linkedEntry = diaryEntries.find((item) => item.id === entry.linkedEntryId);
        if (!linkedEntry) {
            return;
        }

        navigateToEntry(linkedEntry.id, linkedEntry.date);
    };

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
        setRelatedSource(null);
        setEditingEntryId(entry.id);
        setInputText(entry.text);
        setSelectedTags([...entry.tags]);
        setIsTagPickerOpen(false);
    };

    const cancelEditing = () => {
        setEditingEntryId(null);
        setRelatedSource(null);
        setInputText('');
        setSelectedTags([]);
        setIsTagPickerOpen(false);
    };

    const startRelatedDiary = (entry: DiaryEntry) => {
        if (entry.linkedEntryId !== null) {
            return;
        }

        setEditingEntryId(null);
        setRelatedSource(entry);
        setRelatedDate(todayKey);
        setInputText('');
        setSelectedTags([]);
        setIsTagPickerOpen(false);
    };

    const changeRelatedDate = (amount: number) => {
        const index = datePages.findIndex((page) => page.key === relatedDate);
        const nextPage = datePages[index + amount];
        if (nextPage) {
            setRelatedDate(nextPage.key);
        }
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
            let savedEntryId: number | null = null;
            let savedEntryDate: string | null = null;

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

                const entry = {
                    date: relatedSource ? relatedDate : selectedDate,
                    text: text,
                    time: time,
                    tags: [...selectedTags],
                };

                savedEntryId = relatedSource
                    ? await insertLinkedDiaryEntry(db, relatedSource.id, entry)
                    : await insertDiaryEntry(db, entry);
                savedEntryDate = entry.date;
            }

            // 保存後に日記一覧を再取得
            const entries = await getDiaryEntries(db);
            setDiaryEntries(entries);

            // 入力欄と編集状態を初期化
            cancelEditing();

            if (savedEntryId !== null && savedEntryDate !== null && relatedSource) {
                navigateToEntry(savedEntryId, savedEntryDate);
            }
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

                            if (
                                highlightedEntryId === entry.id ||
                                highlightedEntryId === entry.linkedEntryId
                            ) {
                                linkNavigationTargetRef.current = null;
                                setHighlightedEntryId(null);
                                setPendingScrollEntryId(null);
                            }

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
                ...(entry.linkedEntryId === null ? [{
                    text: '関連日記を書く',
                    onPress: () => startRelatedDiary(entry),
                }] : []),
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
                ref={pagerRef}
                style={styles.list}
                initialPage={DAYS_BEFORE}
                onPageSelected={(event) => {
                    const index = event.nativeEvent.position;
                    const page = datePages[index];

                    if (page) {
                        setSelectedDate(page.key);
                        const linkTarget = linkNavigationTargetRef.current;

                        if (linkTarget?.date === page.key) {
                            setTimeout(
                                () => scrollToEntry(linkTarget.entryId, page.key),
                                150
                            );
                        } else {
                            linkNavigationTargetRef.current = null;
                            setHighlightedEntryId(null);
                            setPendingScrollEntryId(null);
                        }
                    }
                }}
            >
                {datePages.map((page) => (
                    <View key={page.key} style={styles.page}>
                        <KeyboardChatScrollView
                            ref={(scrollView) => {
                                if (scrollView) {
                                    scrollRefs.current.set(page.key, scrollView);
                                } else {
                                    scrollRefs.current.delete(page.key);
                                }
                            }}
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
                                        style={[
                                            styles.bubble,
                                            entry.linkedEntryId !== null && styles.linkedBubble,
                                            highlightedEntryId === entry.id && styles.highlightedBubble,
                                        ]}
                                        onLongPress={() => showEntryMenu(entry)}
                                        delayLongPress={500}
                                        onLayout={(event: LayoutChangeEvent) => {
                                            entryPositions.current.set(entry.id, event.nativeEvent.layout.y);
                                            if (pendingScrollEntryId === entry.id) {
                                                setTimeout(() => scrollToEntry(entry.id, page.key), 0);
                                            }
                                        }}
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

                                        {entry.linkedEntryId !== null && (
                                            <Pressable
                                                accessibilityRole="button"
                                                accessibilityLabel="関連日記へ移動"
                                                onPress={() => openLinkedEntry(entry)}
                                                style={styles.linkButton}
                                                hitSlop={8}
                                            >
                                                <Text style={styles.linkButtonText}>
                                                    ↔ 関連日記へ
                                                </Text>
                                            </Pressable>
                                        )}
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

                        {relatedSource !== null && (
                            <View style={styles.relatedComposer}>
                                <View style={styles.relatedHeader}>
                                    <View style={styles.relatedHeaderText}>
                                        <Text style={styles.relatedTitle}>
                                            関連日記を作成中
                                        </Text>
                                        <Text style={styles.relatedSourceText} numberOfLines={1}>
                                            元の日記: {relatedSource.text}
                                        </Text>
                                    </View>
                                    <Pressable
                                        onPress={cancelEditing}
                                        disabled={isSaving}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.cancelText}>キャンセル</Text>
                                    </Pressable>
                                </View>
                                <View style={styles.relatedDateRow}>
                                    <Pressable
                                        onPress={() => changeRelatedDate(-1)}
                                        disabled={relatedDate === datePages[0].key}
                                        accessibilityRole="button"
                                        accessibilityLabel="前の日を選択"
                                        style={styles.dateArrow}
                                    >
                                        <Text style={styles.dateArrowText}>‹</Text>
                                    </Pressable>
                                    <View style={styles.relatedDateLabel}>
                                        <Text style={styles.relatedDateCaption}>投稿日</Text>
                                        <Text style={styles.relatedDateText}>
                                            {datePages.find((page) => page.key === relatedDate)?.label}
                                        </Text>
                                    </View>
                                    <Pressable
                                        onPress={() => changeRelatedDate(1)}
                                        disabled={relatedDate === datePages[datePages.length - 1].key}
                                        accessibilityRole="button"
                                        accessibilityLabel="次の日を選択"
                                        style={styles.dateArrow}
                                    >
                                        <Text style={styles.dateArrowText}>›</Text>
                                    </Pressable>
                                </View>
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
                                        : relatedSource !== null
                                            ? '関連投稿'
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
        borderWidth: 1,
        borderColor: 'transparent',
    },
    linkedBubble: {
        borderColor: '#222222',
    },
    highlightedBubble: {
        borderWidth: 3,
        borderColor: '#000000',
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
    linkButton: {
        alignSelf: 'flex-start',
        minHeight: 40,
        justifyContent: 'center',
        marginTop: 6,
        paddingRight: 10,
    },
    linkButtonText: {
        color: '#1F5F32',
        fontSize: 13,
        fontWeight: 'bold',
        textDecorationLine: 'underline',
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
    relatedComposer: {
        backgroundColor: '#E3F1DF',
        borderRadius: 10,
        padding: 10,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#B8D5B1',
    },
    relatedHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    relatedHeaderText: {
        flex: 1,
    },
    relatedTitle: {
        color: '#245C33',
        fontSize: 14,
        fontWeight: 'bold',
    },
    relatedSourceText: {
        color: '#52705A',
        fontSize: 12,
        marginTop: 3,
    },
    relatedDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 8,
        marginTop: 10,
    },
    dateArrow: {
        minWidth: 44,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dateArrowText: {
        color: '#357746',
        fontSize: 28,
    },
    relatedDateLabel: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 6,
    },
    relatedDateCaption: {
        color: '#777777',
        fontSize: 10,
    },
    relatedDateText: {
        color: '#222222',
        fontSize: 14,
        fontWeight: 'bold',
        marginTop: 2,
    },
    cancelText: {
        fontSize: 14,
        color: '#666666',
        fontWeight: 'bold',
    },
});
