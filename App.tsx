import { StatusBar } from 'expo-status-bar';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Grades } from './src/screens/Grades';
import { Home } from './src/screens/Home';
import { Login } from './src/screens/Login';
import { Compose, MessageView, Messages } from './src/screens/Messages';
import { AttendanceScreen, More, NoticesScreen, SettingsScreen } from './src/screens/More';
import { Splash } from './src/Mascot';
import { ChangesScreen, Plan, TasksScreen } from './src/screens/Plan';
import { AppProvider, useApp } from './src/store';
import { useTheme } from './src/theme';
import { Background, TabBar } from './src/ui';

function Root() {
  const th = useTheme();
  const { phase, tab, stack, pop } = useApp();
  const { width } = useWindowDimensions();
  // Swipe from the left edge goes back, as in iOS: the screen follows the
  // finger and leaves once it is dragged far enough.
  const drag = useRef(new Animated.Value(0)).current;
  const live = useRef({ depth: 0, pop, width });
  live.current = { depth: stack.length, pop, width };
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (e, g) => live.current.depth > 0 && e.nativeEvent.pageX - g.dx < 28 && g.dx > 10 && g.dx > 2 * Math.abs(g.dy),
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dx)),
      onPanResponderRelease: (_e, g) => {
        if (g.dx < 90 && g.vx < 0.6) return Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
        Animated.timing(drag, { toValue: live.current.width, duration: 160, useNativeDriver: true }).start(() => {
          live.current.pop();
          drag.setValue(0);
        });
      },
      onPanResponderTerminate: () => drag.setValue(0),
    }),
  ).current;
  if (phase === 'boot') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={th.accent} />
      </View>
    );
  }
  if (phase === 'login') return <Login />;

  const top = stack[stack.length - 1];
  const bar = top?.name !== 'compose' && top?.name !== 'message';
  let screen: React.ReactNode;
  if (top?.name === 'compose') screen = <Compose key={stack.length} route={top} />;
  else if (top?.name === 'message') screen = <MessageView key={top.item.id} route={top} />;
  else if (top?.name === 'plan') screen = <Plan />;
  else if (top?.name === 'tasks') screen = <TasksScreen />;
  else if (top?.name === 'tests') screen = <TasksScreen tests />;
  else if (top?.name === 'changes') screen = <ChangesScreen />;
  else if (top?.name === 'attendance') screen = <AttendanceScreen />;
  else if (top?.name === 'notices') screen = <NoticesScreen />;
  else if (top?.name === 'settings') screen = <SettingsScreen />;
  else screen = [<Home key="home" />, <Grades key="grades" />, <Messages key="messages" />, <More key="more" />][tab];

  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ flex: 1, transform: [{ translateX: drag }] }} {...swipe.panHandlers}>
        {screen}
      </Animated.View>
      {bar ? <TabBar /> : null}
    </View>
  );
}

export default function App() {
  const [splash, setSplash] = useState(true);
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Background>
          <Root />
        </Background>
        {splash ? <Splash onDone={() => setSplash(false)} /> : null}
        <StatusBar style="auto" />
      </AppProvider>
    </SafeAreaProvider>
  );
}
