import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { DEFAULT_TAGS, deleteTag as deleteTagDb, getTagNames, insertTag } from '../../database/database';

export default function TagManager() {
    const db = useSQLiteContext();
    const [tags, setTags] = useState<string[]>([]);
    const [newTagName, setNewTagName] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const processing = useRef(false);
    const name = newTagName.trim();
    const isDuplicate = tags.includes(name);
    const canAdd = !!name && !isDuplicate && !isProcessing && !isLoading;

    useFocusEffect(useCallback(() => {
        let active = true;
        setIsLoading(true);
        getTagNames(db).then((list) => {
            if (active) setTags(list);
        }).catch((error) => {
            if (active) {
                console.error('タグ一覧取得失敗:', error);
                Alert.alert('エラー', 'タグ一覧を読み込めませんでした。');
            }
        }).finally(() => {
            if (active) setIsLoading(false);
        });
        return () => { active = false; };
    }, [db]));

    const mutateTags = async (operation: () => Promise<void>, failureMessage: string) => {
        if (processing.current) return;
        processing.current = true;
        setIsProcessing(true);
        try {
            try {
                await operation();
            } catch (error) {
                console.error('タグの更新失敗:', error);
                Alert.alert('エラー', failureMessage);
                return;
            }
            try {
                setTags(await getTagNames(db));
            } catch (error) {
                console.error('タグの表示更新失敗:', error);
                Alert.alert('表示の更新エラー', 'タグは更新されましたが、表示を更新できませんでした。タブを切り替えてもう一度開いてください。');
            }
        } finally {
            processing.current = false;
            setIsProcessing(false);
        }
    };

    const addTag = async () => {
        if (!canAdd) return;
        await mutateTags(async () => {
            await insertTag(db, name);
            setNewTagName('');
        }, 'タグを登録できませんでした。');
    };

    const deleteTag = (tag: string) => {
        if (DEFAULT_TAGS.includes(tag) || processing.current || isLoading) return;
        Alert.alert('タグを削除', `「${tag}」を削除しますか？日記に付いているこのタグも外れます。日記本文は残ります。`, [
            { text: 'キャンセル', style: 'cancel' },
            {
                text: '削除',
                style: 'destructive',
                onPress: () => mutateTags(() => deleteTagDb(db, tag), `${tag} の削除に失敗しました。`),
            },
        ]);
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <Text style={styles.description}>日記を整理するタグを追加・削除できます。</Text>
            <View style={styles.addCard}>
                <Text style={styles.sectionTitle}>新しいタグ</Text>
                <View style={styles.addRow}>
                    <TextInput
                        style={styles.input}
                        placeholder="例：読書、運動、映画"
                        placeholderTextColor="#888888"
                        accessibilityLabel="新しいタグ名"
                        value={newTagName}
                        editable={!isProcessing && !isLoading}
                        onChangeText={setNewTagName}
                        onSubmitEditing={addTag}
                        returnKeyType="done"
                    />
                    <Pressable
                        style={[styles.addButton, !canAdd && styles.disabledButton]}
                        disabled={!canAdd}
                        onPress={addTag}
                        accessibilityRole="button"
                        accessibilityLabel="タグを追加"
                    >
                        <Text style={styles.addButtonText}>＋ 追加</Text>
                    </Pressable>
                </View>
                {isDuplicate && <Text style={styles.duplicateText}>同じ名前のタグが登録されています。</Text>}
            </View>

            <View style={styles.listHeader}>
                <Text style={styles.sectionTitle}>登録済みタグ</Text>
                <Text style={styles.count}>{tags.length}件</Text>
            </View>
            <Text style={styles.helpText}>標準タグは削除できません。</Text>
            <ScrollView
                style={styles.list}
                contentContainerStyle={styles.tagList}
                keyboardShouldPersistTaps="handled"
            >
                {isLoading ? <ActivityIndicator color="#357746" style={styles.loading} /> : tags.map((tag) => (
                    <View key={tag} style={styles.tagItem}>
                        <Text style={styles.tagHash}>#</Text>
                        <Text style={styles.tagName}>{tag}</Text>
                        {DEFAULT_TAGS.includes(tag) ? (
                            <Text style={styles.defaultTagLabel}>標準</Text>
                        ) : (
                            <Pressable
                                onPress={() => deleteTag(tag)}
                                style={styles.deleteButton}
                                disabled={isProcessing}
                                accessibilityRole="button"
                                accessibilityLabel={`${tag}を削除`}
                            >
                                <Text style={styles.deleteText}>削除</Text>
                            </Pressable>
                        )}
                    </View>
                ))}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F5F5F5',
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 12,
    },
    description: {
        color: '#666666',
        fontSize: 14,
        lineHeight: 22,
        marginBottom: 20,
    },
    addCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E3E8E0',
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
    },
    sectionTitle: {
        color: '#333333',
        fontWeight: 'bold',
        fontSize: 15,
    },
    addRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 12,
    },
    input: {
        flex: 1,
        minHeight: 48,
        backgroundColor: '#F5F5F5',
        borderWidth: 1,
        borderColor: '#DDDDDD',
        borderRadius: 8,
        paddingHorizontal: 12,
        color: '#222222',
        fontSize: 14,
    },
    addButton: {
        backgroundColor: '#16A34A',
        borderRadius: 8,
        paddingHorizontal: 14,
        minHeight: 48,
        justifyContent: 'center',
    },
    disabledButton: { backgroundColor: '#AAAAAA' },
    addButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
    duplicateText: { color: '#B45309', fontSize: 12, marginTop: 8 },
    listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    count: { color: '#888888', fontSize: 13 },
    helpText: { color: '#888888', fontSize: 12, marginTop: 8, marginBottom: 12 },
    list: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12 },
    tagList: { paddingHorizontal: 16 },
    loading: { paddingVertical: 24 },
    tagItem: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 64,
        gap: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: '#E3E8E0',
    },
    tagHash: { color: '#357746', fontSize: 22, fontWeight: 'bold' },
    tagName: { flex: 1, color: '#222222', fontSize: 16, paddingVertical: 12 },
    defaultTagLabel: { color: '#888888', backgroundColor: '#F5F5F5', padding: 8, borderRadius: 6, fontSize: 12 },
    deleteButton: { paddingHorizontal: 12, minHeight: 48, justifyContent: 'center' },
    deleteText: { color: '#DC2626', fontSize: 14 },
});
