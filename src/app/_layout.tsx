import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { Keyboard, StyleSheet, Text } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { initializeDatabase } from '../../database/database';

export default function RootLayout() {
    return (
        <SQLiteProvider databaseName="mydiary.db" onInit={initializeDatabase}>
            <KeyboardProvider>
                <StatusBar style="dark" />
                <Tabs
                    backBehavior="initialRoute"
                    screenListeners={{ tabPress: () => Keyboard.dismiss() }}
                    screenOptions={{
                        headerStyle: { backgroundColor: '#F5F5F5' },
                        headerTitleStyle: { color: '#222222', fontWeight: 'bold' },
                        headerShadowVisible: false,
                        tabBarActiveTintColor: '#357746',
                        tabBarInactiveTintColor: '#888888',
                        tabBarActiveBackgroundColor: '#F0F7ED',
                        tabBarHideOnKeyboard: true,
                        tabBarLabelStyle: { fontSize: 12, fontWeight: 'bold' },
                        tabBarStyle: { backgroundColor: '#FFFFFF', borderTopColor: '#E3E8E0' },
                    }}
                >
                    <Tabs.Screen
                        name="index"
                        options={{
                            title: 'MyDiary',
                            tabBarLabel: '日記',
                            tabBarAccessibilityLabel: '日記タブ',
                            tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>▤</Text>,
                        }}
                    />
                    <Tabs.Screen
                        name="calendar"
                        options={{
                            title: 'カレンダー',
                            tabBarAccessibilityLabel: 'カレンダータブ',
                            tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>▦</Text>,
                        }}
                    />
                    <Tabs.Screen
                        name="tags"
                        options={{
                            title: 'タグ管理',
                            tabBarAccessibilityLabel: 'タグ管理タブ',
                            tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>#</Text>,
                        }}
                    />
                </Tabs>
            </KeyboardProvider>
        </SQLiteProvider>
    );
}

const styles = StyleSheet.create({
    icon: {
        fontSize: 24,
        fontWeight: 'bold',
    },
});
