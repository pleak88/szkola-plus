import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Grades } from './src/screens/Grades';
import { Home } from './src/screens/Home';
import { Login } from './src/screens/Login';
import { Compose, MessageView, Messages } from './src/screens/Messages';
import { AttendanceScreen, More, NoticesScreen, SettingsScreen } from './src/screens/More';
import { Plan } from './src/screens/Plan';
import { AppProvider, useApp } from './src/store';
import { useTheme } from './src/theme';
import { Background, TabBar } from './src/ui';

function Root() {
  const th = useTheme();
  const { phase, tab, stack } = useApp();
  if (phase === 'boot') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={th.accent} />
      </View>
    );
  }
  if (phase === 'login') return <Login />;

  const top = stack[stack.length - 1];
  if (top?.name === 'compose') return <Compose key={stack.length} route={top} />;
  if (top?.name === 'message') return <MessageView key={top.item.id} route={top} />;

  let screen: React.ReactNode;
  if (top?.name === 'plan') screen = <Plan route={top} />;
  else if (top?.name === 'attendance') screen = <AttendanceScreen />;
  else if (top?.name === 'notices') screen = <NoticesScreen />;
  else if (top?.name === 'settings') screen = <SettingsScreen />;
  else screen = [<Home key="home" />, <Grades key="grades" />, <Messages key="messages" />, <More key="more" />][tab];

  return (
    <View style={{ flex: 1 }}>
      {screen}
      <TabBar />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Background>
          <Root />
        </Background>
        <StatusBar style="auto" />
      </AppProvider>
    </SafeAreaProvider>
  );
}
