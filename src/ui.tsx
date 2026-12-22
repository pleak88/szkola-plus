// Shared building blocks of the screens: text, cards, rows, the tab bar.
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from './i18n';
import { Kids } from './Mascot';
import { useApp, type Kid } from './store';
import { FONT, useTheme, type Cat } from './theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Txt({ style, ...rest }: TextProps) {
  const th = useTheme();
  return <Text {...rest} style={[{ color: th.ink, fontFamily: FONT, fontSize: 15, fontWeight: '500' }, style]} />;
}

// The system's own background (light or dark) with the app's colour at the
// top, fading out towards the middle of the screen.
export function Background({ children }: { children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: th.base }}>
      <LinearGradient pointerEvents="none" colors={th.bg} locations={[0, 0.45, 1]} style={[StyleSheet.absoluteFill, { bottom: '38%' }]} />
      {children}
    </View>
  );
}

// iOS 26 liquid glass behind a card, the bar or a control; on older systems
// (and in the browser) the plain translucent fill.
export const GLASS = isLiquidGlassAvailable();

// `clear`: over a coloured block, so the colour stays and only the glass
// rim and shine are added.
export function Glass({ radius, tint, clear }: { radius: number; tint?: string; clear?: boolean }) {
  const th = useTheme();
  if (!GLASS) return null;
  return <GlassView pointerEvents="none" glassEffectStyle={clear ? 'clear' : 'regular'} colorScheme={th.dark ? 'dark' : 'light'} tintColor={tint} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />;
}

export function Card({ style, children, onPress }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; onPress?: () => void }) {
  const th = useTheme();
  const base: ViewStyle = GLASS
    ? { borderRadius: 26 }
    : {
        backgroundColor: th.card,
        borderColor: th.edge,
        borderWidth: 1,
        borderRadius: 26,
        shadowColor: th.shadow,
        shadowOpacity: th.dark ? 0.35 : 0.1,
        shadowRadius: 13,
        shadowOffset: { width: 0, height: 10 },
      };
  const radius = Number(StyleSheet.flatten([base, style])?.borderRadius ?? 26);
  if (!onPress) {
    return (
      <View style={[base, style]}>
        <Glass radius={radius} />
        {children}
      </View>
    );
  }
  return (
    <Pressable onPress={() => tapped() && onPress()} style={({ pressed }) => [base, style, pressed && { opacity: 0.7 }]}>
      <Glass radius={radius} />
      {children}
    </Pressable>
  );
}

export function Tile({ cat, icon, size = 46 }: { cat: Cat; icon: IconName; size?: number }) {
  const th = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: th.cat[cat].bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size / 2} color={th.cat[cat].fg} />
    </View>
  );
}

export function Pill({ cat, children }: { cat: Cat; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ minWidth: 30, height: 30, paddingHorizontal: 9, borderRadius: 15, backgroundColor: th.cat[cat].bg, alignItems: 'center', justifyContent: 'center' }}>
      <Txt style={{ color: th.cat[cat].fg, fontWeight: '800' }}>{children}</Txt>
    </View>
  );
}

export function Tag({ cat, children }: { cat: Cat; children: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: th.cat[cat].bg, alignItems: 'center', justifyContent: 'center' }}>
      <Txt style={{ color: th.cat[cat].fg, fontWeight: '800', fontSize: 12 }}>{children}</Txt>
    </View>
  );
}

export function Row(props: { cat: Cat; icon: IconName; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void; height?: number; wrap?: boolean }) {
  const th = useTheme();
  return (
    <Card onPress={props.onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: props.height ?? 56, paddingLeft: 14, paddingRight: 16, paddingVertical: 6 }}>
      <Tile cat={props.cat} icon={props.icon} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt numberOfLines={props.wrap ? undefined : 1} style={s.title}>
          {props.title}
        </Txt>
        {props.sub ? (
          <Txt numberOfLines={props.wrap ? undefined : 1} style={{ fontSize: 14, lineHeight: 20, color: th.ink2 }}>
            {props.sub}
          </Txt>
        ) : null}
      </View>
      {props.right}
    </Card>
  );
}

export function Chevron() {
  const th = useTheme();
  return <Ionicons name="chevron-forward" size={18} color={th.ink3} />;
}

export function Seg({ options, value, onChange }: { options: string[]; value: number; onChange: (index: number) => void }) {
  const th = useTheme();
  return (
    <View style={{ marginHorizontal: 16, marginTop: 14, height: 40, padding: 4, borderRadius: 20, backgroundColor: GLASS ? 'transparent' : th.track, flexDirection: 'row' }}>
      <Glass radius={20} />
      {options.map((label, index) => (
        <Pressable
          key={label}
          onPress={() => onChange(index)}
          style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 16 }, index === value && { backgroundColor: th.solid }]}
        >
          <Txt numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: index === value ? th.ink : th.ink2 }}>
            {label}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

// The child's photo; until one is chosen, the first letter of the name.
export function KidPhoto({ kid, name, size }: { kid?: Kid; name?: string; size: number }) {
  const th = useTheme();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (kid?.photo) return <Image source={{ uri: kid.photo }} style={box} />;
  return (
    <LinearGradient colors={th.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
      <Txt style={{ color: '#fff', fontSize: size * 0.43, fontWeight: '700' }}>{(name ?? kid?.name ?? '').slice(0, 1).toUpperCase()}</Txt>
    </LinearGradient>
  );
}

export function BackBar({ label }: { label?: string }) {
  const th = useTheme();
  const { pop, tab } = useApp();
  return (
    <Pressable onPress={pop} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingLeft: 12, alignSelf: 'flex-start', paddingRight: 20 }}>
      <Ionicons name="chevron-back" size={22} color={th.accent} />
      <Txt style={{ color: th.accent, fontSize: 16, fontWeight: '700' }}>{label ?? [t.tabHome, t.tabGrades, t.messages, t.settings][tab]}</Txt>
    </Pressable>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  const th = useTheme();
  return <Txt style={{ marginHorizontal: 20, marginTop: 20, marginBottom: 8, fontSize: 14, fontWeight: '700', color: th.ink2 }}>{children}</Txt>;
}

export function Btn({ label, icon, onPress, ghost, busy, disabled }: { label: string; icon?: IconName; onPress: () => void; ghost?: boolean; busy?: boolean; disabled?: boolean }) {
  const th = useTheme();
  const inner = (
    <>
      {busy ? <ActivityIndicator color={ghost ? th.ink : '#fff'} /> : icon ? <Ionicons name={icon} size={20} color={ghost ? th.ink : '#fff'} /> : null}
      <Txt style={{ color: ghost ? th.ink : '#fff', fontSize: 17, fontWeight: '800' }}>{label}</Txt>
    </>
  );
  const box: ViewStyle = { height: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 };
  return (
    <Pressable onPress={onPress} disabled={busy || disabled} style={({ pressed }) => [(pressed || disabled) && { opacity: 0.6 }]}>
      {ghost ? (
        <View style={[box, { backgroundColor: th.track }]}>{inner}</View>
      ) : (
        <LinearGradient colors={th.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={box}>
          {inner}
        </LinearGradient>
      )}
    </Pressable>
  );
}

export function Center({ cat, icon, title, text, children }: { cat: Cat; icon: IconName; title: string; text: string; children?: React.ReactNode }) {
  const th = useTheme();
  return (
    <View style={{ paddingHorizontal: 32, paddingTop: 90, alignItems: 'center' }}>
      <Tile cat={cat} icon={icon} size={84} />
      <Txt style={{ fontSize: 24, fontWeight: '800', marginTop: 22, marginBottom: 10, textAlign: 'center' }}>{title}</Txt>
      <Txt style={{ color: th.ink2, fontSize: 16, lineHeight: 23, fontWeight: '400', textAlign: 'center' }}>{text}</Txt>
      {children ? <View style={{ alignSelf: 'stretch', marginTop: 26 }}>{children}</View> : null}
    </View>
  );
}

// A scrolling screen body: pull down to reload, room for the tab bar below.
// How far the content is pulled down before letting go refreshes.
const PULL = 72;

// A sideways swipe must not count as a tap on the row under the finger.
let swipedAt = 0;
export function tapped(): boolean {
  return Date.now() - swipedAt > 350;
}

type Swipe = { value: number; count: number; onChange: (value: number) => void };

// `swipe`: a horizontal swipe anywhere on the screen moves the segmented
// control one step. The left edge is left to the back gesture.
// `head`: what stays in place (title, segmented control) while the rest
// slides sideways on a swipe.
export function Body({ children, head, top = true, refreshable = true, swipe }: { children: React.ReactNode; head?: React.ReactNode; top?: boolean; refreshable?: boolean; swipe?: Swipe }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { refresh } = useApp();
  // Pull to refresh with the two children instead of the system spinner:
  // they fade in above the content as it is pulled, and stay while the
  // refresh the pull started is running.
  const [pulling, setPulling] = useState(false);
  const [pulled, setPulled] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;
  const grow = scrollY.interpolate({ inputRange: [-PULL, -24], outputRange: [1, 0], extrapolate: 'clamp' });
  const swipeRef = useRef(swipe);
  swipeRef.current = swipe;
  // The content follows the finger and the next page slides in from the
  // side it lies on, as pages do on the home screen. A tap on the segmented
  // control slides the same way.
  const { width } = useWindowDimensions();
  const slide = useRef(new Animated.Value(0)).current;
  const shown = useRef(swipe?.value);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = swipe?.value;
    if (before === undefined || swipe === undefined || swipe.value === before) return;
    slide.setValue((swipe.value > before ? 1 : -1) * width);
    Animated.timing(slide, { toValue: 0, duration: 280, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }).start();
  }, [swipe?.value]); // eslint-disable-line react-hooks/exhaustive-deps
  const widthRef = useRef(width);
  widthRef.current = width;
  const back = () => Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (e, g) => swipeRef.current !== undefined && e.nativeEvent.pageX - g.dx > 28 && Math.abs(g.dx) > 16 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
      onPanResponderMove: (_e, g) => {
        const sw = swipeRef.current;
        if (!sw) return;
        swipedAt = Date.now();
        const next = sw.value + (g.dx < 0 ? 1 : -1);
        // Past the first or the last page the content resists.
        slide.setValue(next >= 0 && next < sw.count ? g.dx : g.dx / 4);
      },
      onPanResponderRelease: (_e, g) => {
        const sw = swipeRef.current;
        const next = sw ? sw.value + (g.dx < 0 ? 1 : -1) : -1;
        if (!sw || next < 0 || next >= sw.count || (Math.abs(g.dx) < 70 && Math.abs(g.vx) < 0.5)) return back();
        Animated.timing(slide, { toValue: (g.dx < 0 ? -1 : 1) * widthRef.current, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => sw.onChange(next));
      },
      onPanResponderTerminate: back,
    }),
  ).current;
  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
    <Animated.ScrollView
      contentContainerStyle={{ paddingTop: top ? insets.top + 6 : 0, paddingBottom: insets.bottom + 110 }}
      scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const now = refreshable && e.nativeEvent.contentOffset.y < -12;
          if (now !== pulling) setPulling(now);
        },
      })}
      onScrollEndDrag={(e) => {
        if (!refreshable || pulled || e.nativeEvent.contentOffset.y > -PULL) return;
        setPulled(true);
        // Long enough to be seen even when Librus answers at once.
        void Promise.all([refresh(), new Promise((done) => setTimeout(done, 900))]).finally(() => setPulled(false));
      }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {pulled ? <View style={{ height: 58 }} /> : null}
      {head}
      <Animated.View style={{ transform: [{ translateX: slide }] }}>{children}</Animated.View>
    </Animated.ScrollView>
    {pulling || pulled ? (
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: (top ? insets.top : 0) + (pulled ? 6 : 0), alignItems: 'center', opacity: pulled ? 1 : grow, transform: [{ scale: pulled ? 1 : grow }] }}>
        <Kids size={58} />
      </Animated.View>
    ) : null}
    </View>
  );
}

export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // The dimming fades in where it is and only the panel slides up; closing
  // plays the same backwards, so the content is kept until it is gone.
  const [mounted, setMounted] = useState(visible);
  const enter = useRef(new Animated.Value(0)).current;
  const kept = useRef(children);
  if (visible) kept.current = children;
  // Dragged down by the handle (or any part that does not scroll) to close.
  const drag = useRef(new Animated.Value(0)).current;
  const close = useRef(onClose);
  close.current = onClose;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 8 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 90 || g.vy > 0.6) close.current();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
      onPanResponderTerminate: () => drag.setValue(0),
    }),
  ).current;
  // The handle claims the touch from the first moment, so nothing under it
  // (the list, the modal itself) can take the drag away.
  const grip = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 60 || g.vy > 0.4) close.current();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      },
      onPanResponderTerminate: () => drag.setValue(0),
    }),
  ).current;
  useEffect(() => {
    if (visible) {
      drag.setValue(0);
      setMounted(true);
      Animated.timing(enter, { toValue: 1, duration: 320, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true }).start();
    } else {
      Animated.timing(enter, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(({ finished }) => finished && setMounted(false));
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: th.dim, opacity: enter }]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <Animated.View {...pan.panHandlers} style={{ backgroundColor: th.solid, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingBottom: insets.bottom + 16, maxHeight: '82%', transform: [{ translateY: Animated.add(drag, enter.interpolate({ inputRange: [0, 1], outputRange: [height, 0] })) }] }}>
          <View {...grip.panHandlers} style={{ paddingTop: 12, paddingBottom: 22 }}>
            <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: th.ink3, opacity: 0.5, alignSelf: 'center' }} />
          </View>
          {kept.current}
        </Animated.View>
      </View>
    </Modal>
  );
}

// A plain envelope: a wide rounded body and a flap whose two edges run from
// the top corners to a point just above the middle.
export function Envelope({ size, color }: { size: number; color: string }) {
  // The outline icons of the bar draw their lines at a sixteenth of the size.
  const line = Math.max(1.2, size / 16);
  const w = size - 2 * line;
  const h = size * 0.7 - 2 * line;
  const drop = h * 0.6;
  const edge = Math.hypot(w / 2, drop) + line;
  const angle = (Math.atan2(drop, w / 2) * 180) / Math.PI;
  const flap = (side: 1 | -1) => (
    <View style={{ position: 'absolute', left: w / 2 - side * (w / 4) - edge / 2, top: drop / 2 - line / 2, width: edge, height: line, borderRadius: line / 2, backgroundColor: color, transform: [{ rotate: `${side * angle}deg` }] }} />
  );
  return (
    <View style={{ width: size, height: size, justifyContent: 'center' }}>
      <View style={{ height: size * 0.7, borderRadius: size * 0.13, borderWidth: line, borderColor: color, overflow: 'hidden' }}>
        {flap(1)}
        {flap(-1)}
      </View>
    </View>
  );
}

const TABS: { icon: IconName; label: string }[] = [
  { icon: 'home-outline', label: t.tabHome },
  { icon: 'star-outline', label: t.tabGrades },
  { icon: 'mail-outline', label: t.tabMessages },
  { icon: 'settings-outline', label: t.settings },
];

export function TabBar() {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { tab, setTab, snapshot } = useApp();
  const unread = snapshot?.messages.unread ?? 0;
  return (
    <View
      style={{
        position: 'absolute', left: 14, right: 14, bottom: Math.max(insets.bottom, 12) + 4, height: 66, padding: 6, flexDirection: 'row', borderRadius: 33,
        backgroundColor: GLASS ? 'transparent' : th.bar, borderWidth: GLASS ? 0 : 1, borderColor: th.edge, shadowColor: th.shadow, shadowOpacity: GLASS ? 0 : 0.2, shadowRadius: 17, shadowOffset: { width: 0, height: 14 },
      }}
    >
      <Glass radius={33} />
      {TABS.map((item, index) => {
        const on = index === tab;
        return (
          <Pressable key={item.label} onPress={() => setTab(index)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 27, backgroundColor: on ? th.accentSoft : 'transparent' }}>
            {index === 2 ? <Envelope size={23} color={on ? th.accent : th.ink2} /> : <Ionicons name={item.icon} size={23} color={on ? th.accent : th.ink2} />}
            <Txt style={{ fontSize: 11, fontWeight: '600', color: on ? th.accent : th.ink2 }}>{item.label}</Txt>
            {index === 2 && unread > 0 ? (
              <View style={{ position: 'absolute', top: 5, left: '50%', marginLeft: 6, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: th.cat.t.fg, alignItems: 'center', justifyContent: 'center' }}>
                <Txt style={{ color: '#fff', fontSize: 11, fontWeight: '800', lineHeight: 14 }}>{unread}</Txt>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export const s = StyleSheet.create({
  h1: { fontSize: 30, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6 } as TextStyle,
  title: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 } as TextStyle,
  // The spacing of the lesson cards on the first screen, for every list.
  list: { marginHorizontal: 16, marginTop: 14, gap: 8 } as ViewStyle,
});
