import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { type DiaryEntry, getDiaryEntries, getTagNames } from '../../database/database';
import { dateKey, groupFilteredEntries, monthDays } from '../utils/calendar';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export default function DiaryCalendar() {
    const db = useSQLiteContext();
    const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
    const [entries, setEntries] = useState<DiaryEntry[]>([]);
    const [tags, setTags] = useState<string[]>([]);
    const [selectedTags, setSelectedTags] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);

    useFocusEffect(useCallback(() => {
        let active = true;
        setLoading(true);
        setError(false);
        Promise.all([getDiaryEntries(db), getTagNames(db)]).then(([diaries, names]) => {
            if (!active) return;
            setEntries(diaries);
            setTags(names);
            setSelectedTags((previous) => previous.filter((tag) => names.includes(tag)));
        }).catch((cause) => {
            console.error('カレンダーの読み込み失敗:', { attempt: retry + 1, cause });
            if (active) setError(true);
        }).finally(() => {
            if (active) setLoading(false);
        });
        return () => { active = false; };
    }, [db, retry]));

    const days = useMemo(() => monthDays(month), [month]);
    const grouped = useMemo(() => groupFilteredEntries(entries, selectedTags), [entries, selectedTags]);
    const today = dateKey(new Date());
    const visibleEntries = grouped.get(selectedDate) ?? [];
    const changeMonth = (amount: number) => {
        const next = new Date(month.getFullYear(), month.getMonth() + amount, 1);
        setMonth(next);
        setSelectedDate(dateKey(next));
    };
    const goToday = () => {
        const now = new Date();
        setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
        setSelectedDate(dateKey(now));
    };

    return (
        <View style={styles.container}>
            {loading ? <ActivityIndicator accessibilityLabel="日記を読み込み中" color="#357746" style={styles.loading} /> : error ? (
                <View style={styles.loading}>
                    <Text style={styles.help}>日記を読み込めませんでした。</Text>
                    <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)} style={styles.todayButton}>
                        <Text style={styles.green}>再読み込み</Text>
                    </Pressable>
                </View>
            ) : (
                <FlatList
                    data={visibleEntries}
                    keyExtractor={(entry) => String(entry.id)}
                    contentContainerStyle={styles.content}
                    ListHeaderComponent={<>
                        <Text style={styles.title}>タグで絞り込み</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
                            {[null, ...tags].map((tag) => {
                                const selected = tag === null ? selectedTags.length === 0 : selectedTags.includes(tag);
                                return (
                                    <Pressable key={tag ?? 'all'} accessibilityRole="button" accessibilityState={{ selected }}
                                        accessibilityLabel={tag === null ? 'すべてのタグを表示' : `${tag}で絞り込み`}
                                        onPress={() => setSelectedTags((previous) => tag === null ? [] : previous.includes(tag) ? previous.filter((item) => item !== tag) : [...previous, tag])}
                                        style={[styles.chip, selected && styles.selectedChip]}>
                                        <Text style={[styles.chipText, selected && styles.selectedChipText]}>{tag === null ? 'すべて' : `#${tag}`}</Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>
                        <Text style={styles.help}>複数選択すると、いずれかのタグが付いた日記を表示します。</Text>
                        <View style={styles.calendar}>
                            <View style={styles.monthHeader}>
                                <Pressable accessibilityRole="button" accessibilityLabel="前の月" onPress={() => changeMonth(-1)} style={styles.arrow}><Text style={styles.arrowText}>‹</Text></Pressable>
                                <Text accessibilityRole="header" style={styles.month}>{month.getFullYear()}年{month.getMonth() + 1}月</Text>
                                <Pressable accessibilityRole="button" accessibilityLabel="次の月" onPress={() => changeMonth(1)} style={styles.arrow}><Text style={styles.arrowText}>›</Text></Pressable>
                                <Pressable accessibilityRole="button" onPress={goToday} style={styles.todayButton}><Text style={styles.green}>今日</Text></Pressable>
                            </View>
                            <View style={styles.grid}>
                                {WEEKDAYS.map((day, index) => <View key={day} style={styles.weekday}><Text style={[styles.weekdayText, index === 0 && styles.sunday, index === 6 && styles.saturday]}>{day}</Text></View>)}
                                {days.map((day, index) => {
                                    if (!day) return <View key={`blank-${index}`} style={styles.day} />;
                                    const count = grouped.get(day)?.length ?? 0;
                                    const selected = day === selectedDate;
                                    return (
                                        <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected }}
                                            accessibilityLabel={`${day}${day === today ? '、今日' : ''}、該当する日記${count}件`}
                                            onPress={() => setSelectedDate(day)} style={[styles.day, day === today && styles.today, selected && styles.selectedDay]}>
                                            <Text style={[styles.dayNumber, index % 7 === 0 && styles.sunday, index % 7 === 6 && styles.saturday, selected && styles.white]}>{Number(day.slice(-2))}</Text>
                                            <Text style={[styles.dayCount, selected && styles.white]}>{count > 0 ? `${count}件` : ' '}</Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                            <Text style={styles.legend}>件数は、絞り込み条件に合う日記の数です。</Text>
                        </View>
                        <View style={styles.listHeading}>
                            <Text style={styles.title}>{Number(selectedDate.slice(5, 7))}月{Number(selectedDate.slice(8))}日の日記</Text>
                            <Text style={styles.green}>{visibleEntries.length}件</Text>
                        </View>
                    </>}
                    ListEmptyComponent={<View style={styles.empty}><Text style={styles.emptyTitle}>該当する日記はありません</Text><Text style={styles.help}>別の日付やタグを選んでみてください。</Text></View>}
                    renderItem={({ item }) => <View style={styles.entry}>
                        <Text style={styles.entryText}>{item.text}</Text>
                        <View style={styles.entryFooter}>
                            <View style={styles.entryTags}>{item.tags.map((tag) => <Text key={tag} style={[styles.entryTag, selectedTags.includes(tag) && styles.matchedTag]}>#{tag}</Text>)}</View>
                            <Text style={styles.time}>{item.time}</Text>
                        </View>
                    </View>}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F5F5F5' },
    content: { padding: 16, paddingBottom: 28 },
    loading: { padding: 32, alignItems: 'center' },
    title: { fontSize: 15, fontWeight: 'bold', color: '#333333', flexShrink: 1 },
    filters: { gap: 8, paddingVertical: 12 },
    chip: { borderRadius: 22, borderWidth: 1, borderColor: '#DCE4D8', backgroundColor: '#FFFFFF', paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
    selectedChip: { backgroundColor: '#357746', borderColor: '#357746' },
    chipText: { color: '#444444', fontSize: 14 },
    selectedChipText: { color: '#FFFFFF', fontWeight: 'bold' },
    help: { color: '#666666', fontSize: 12, lineHeight: 20 },
    calendar: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 8, marginTop: 16, borderWidth: 1, borderColor: '#E3E8E0' },
    monthHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    month: { flex: 1, fontSize: 18, fontWeight: 'bold', textAlign: 'center', color: '#222222' },
    arrow: { minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    arrowText: { fontSize: 30, color: '#357746' },
    todayButton: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
    green: { color: '#357746', fontSize: 14, fontWeight: 'bold' },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    weekday: { width: '14.285714%', alignItems: 'center', paddingBottom: 8 },
    weekdayText: { color: '#666666', fontSize: 12 },
    day: { width: '14.285714%', minHeight: 58, paddingVertical: 7, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: 'transparent' },
    today: { borderColor: '#357746' },
    selectedDay: { backgroundColor: '#357746' },
    dayNumber: { color: '#333333', fontSize: 16, fontWeight: 'bold' },
    sunday: { color: '#B44949' },
    saturday: { color: '#446EA6' },
    dayCount: { color: '#357746', fontSize: 10, fontWeight: 'bold', marginTop: 3 },
    white: { color: '#FFFFFF' },
    legend: { color: '#777777', fontSize: 11, textAlign: 'center', marginVertical: 10 },
    listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 24, marginBottom: 12 },
    entry: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E3E8E0' },
    entryText: { color: '#222222', fontSize: 16, lineHeight: 25 },
    entryFooter: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginTop: 12 },
    entryTags: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    entryTag: { color: '#666666', fontSize: 12, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 5, backgroundColor: '#F5F5F5' },
    matchedTag: { color: '#357746', backgroundColor: '#E3F1DF', fontWeight: 'bold' },
    time: { color: '#777777', fontSize: 11 },
    empty: { paddingVertical: 28, alignItems: 'center', gap: 8 },
    emptyTitle: { color: '#555555', fontSize: 14 },
});
