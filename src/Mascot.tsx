// The two children from the app icon, animated: the launch scene and the
// loader shown while Librus is being asked. The four layers are cut from the
// icon and sit on its 1024 grid, so the last frame of the launch scene is the
// icon itself.
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

import { FONT, useTheme } from './theme';
import { Txt } from './ui';

const GIRL = { x: 0.166, y: 0.3467, w: 0.3389, ratio: 347 / 556, src: require('../assets/loader/girl.png') };
const BOY = { x: 0.501, y: 0.3594, w: 0.333, ratio: 341 / 541, src: require('../assets/loader/boy.png') };
const FIVE = { x: 0.4238, y: 0.1182, w: 0.1543, ratio: 158 / 213, src: require('../assets/loader/five.png') };
const PLUS = { x: 0.5957, y: 0.168, w: 0.0791, ratio: 1, src: require('../assets/loader/plus.png') };
// Where the two palms meet.
// The same two figures several times larger, for the moment the launch
// scene shows them magnified; the regular ones take over as they settle.
const BIG = { girl: require('../assets/loader/girl-big.png'), boy: require('../assets/loader/boy-big.png') };
const HANDS = { x: 0.503, y: 0.386 };
const AMBER = '#ffc65a';

const SETTLE = Easing.bezier(0.16, 1, 0.3, 1);
const MEET = Easing.bezier(0.22, 1, 0.36, 1);
const POP = Easing.bezier(0.34, 1.56, 0.64, 1);

type Layer = typeof GIRL;

function box(layer: Layer, size: number) {
  const width = layer.w * size;
  return { position: 'absolute' as const, left: layer.x * size, top: layer.y * size, width, height: width / layer.ratio };
}

function useValues(count: number): Animated.Value[] {
  return useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
}

// The launch scene was drawn at full length; PACE plays it faster without
// changing what happens in it.
const PACE = 0.55;

function run(value: Animated.Value, delay: number, duration: number, easing: (t: number) => number) {
  return Animated.timing(value, { toValue: 1, delay: delay * PACE, duration: duration * PACE, easing, useNativeDriver: true });
}

const NAME = ['S', 'z', 'k', 'o', 'ł', 'a', '+'];
const RAYS = ['0deg', '45deg', '-45deg', '90deg', '-90deg'];

// Launch: the screen is white because the figures fill it, they fall back
// into place, clap, the 5 and the plus fly out, and the name turns up letter
// by letter. About 1.3 s, then the scene fades into the app.
export function Splash({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.77, 320);
  const [white, zoom, meet, clap, burst, five, plus, out] = useValues(8);
  const letters = useValues(NAME.length);

  useEffect(() => {
    let alive = true;
    const leave = () => Animated.timing(out, { toValue: 1, duration: 200, delay: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => alive && onDone());
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (!alive) return;
        if (reduced) {
          // No motion: the finished picture, briefly.
          for (const v of [white, zoom, meet, five, plus, ...letters]) v.setValue(1);
          leave();
          return;
        }
        Animated.parallel([
          run(white, 120, 320, Easing.out(Easing.quad)),
          run(zoom, 120, 950, SETTLE),
          run(meet, 820, 420, MEET),
          run(clap, 1120, 420, Easing.out(Easing.cubic)),
          run(burst, 1130, 520, Easing.out(Easing.cubic)),
          run(five, 1220, 620, POP),
          run(plus, 1480, 520, POP),
          ...letters.map((v, i) => run(v, 1300 + i * 55, 700, SETTLE)),
        ]).start(leave);
      });
    return () => {
      alive = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const girl = box(GIRL, size);
  const boy = box(BOY, size);
  const fiveBox = box(FIVE, size);
  const squash = [{ scaleX: clap.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1.06, 1] }) }, { scaleY: clap.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 0.95, 1] }) }];
  const kid = (side: -1 | 1) => [
    { translateX: meet.interpolate({ inputRange: [0, 1], outputRange: [side * 0.2 * girl.width, 0] }) },
    { rotate: meet.interpolate({ inputRange: [0, 1], outputRange: [`${side * 12}deg`, '0deg'] }) },
    ...squash,
  ];
  // Magnified, the large pictures are shown; near their final size the
  // regular ones come in under them and the large ones leave.
  const small = zoom.interpolate({ inputRange: [0, 0.955, 0.985, 1], outputRange: [0, 0, 1, 1] });
  const large = zoom.interpolate({ inputRange: [0, 0.985, 1], outputRange: [1, 1, 0] });
  const shown = (v: Animated.Value, from: number) => v.interpolate({ inputRange: [0, from, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
      <LinearGradient colors={['#5466e2', '#6c49cf']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View
        style={{
          position: 'absolute', left: (width - size) / 2, top: (height - size) / 2 - height * 0.108, width: size, height: size, transformOrigin: '36% 62%',
          transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [26, 1] }) }, { rotate: zoom.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] }) }],
        }}
      >
        <Animated.Image source={GIRL.src} style={[girl, { transformOrigin: '62% 88%', transform: kid(-1), opacity: small }]} />
        <Animated.Image source={BOY.src} style={[boy, { transformOrigin: '38% 88%', transform: kid(1), opacity: small }]} />
        <Animated.Image source={BIG.girl} style={[girl, { transformOrigin: '62% 88%', transform: kid(-1), opacity: large }]} />
        <Animated.Image source={BIG.boy} style={[boy, { transformOrigin: '38% 88%', transform: kid(1), opacity: large }]} />
        <View style={{ position: 'absolute', left: HANDS.x * size, top: HANDS.y * size }}>
          <Animated.View
            style={{
              position: 'absolute', left: -size * 0.155, top: -size * 0.155, width: size * 0.31, height: size * 0.31, borderRadius: size * 0.155, borderWidth: 3, borderColor: '#fff',
              opacity: burst.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.9, 0] }), transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1.25] }) }],
            }}
          />
          {RAYS.map((angle) => (
            <Animated.View
              key={angle}
              style={{
                position: 'absolute', left: -3, top: -3, width: 6, height: 6, borderRadius: 3, backgroundColor: AMBER,
                opacity: burst.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 0] }),
                transform: [{ rotate: angle }, { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [-size * 0.035, -size * 0.224] }) }, { scaleY: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }],
              }}
            />
          ))}
        </View>
        <Animated.Image
          source={FIVE.src}
          style={[fiveBox, { transformOrigin: '50% 100%', opacity: shown(five, 0.35), transform: [{ translateY: five.interpolate({ inputRange: [0, 1], outputRange: [fiveBox.height * 0.85, 0] }) }, { scale: five.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] }]}
        />
        <Animated.Image
          source={PLUS.src}
          style={[box(PLUS, size), { opacity: shown(plus, 0.2), transform: [{ scale: plus }, { rotate: plus.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] }) }] }]}
        />
      </Animated.View>

      <View style={{ position: 'absolute', left: 0, right: 0, top: height * 0.605 - 8, flexDirection: 'row', justifyContent: 'center' }}>
        {NAME.map((letter, i) => (
          <Animated.Text
            key={i}
            style={{
              fontFamily: FONT, fontSize: 36, fontWeight: '800', letterSpacing: -0.8, color: '#fff', transformOrigin: '50% 100%', opacity: shown(letters[i], 0.25),
              transform: [{ perspective: 500 }, { rotateX: letters[i].interpolate({ inputRange: [0, 1], outputRange: ['-92deg', '0deg'] }) }, { translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
            }}
          >
            {letter}
          </Animated.Text>
        ))}
      </View>

      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: white.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} />
    </Animated.View>
  );
}

// While waiting for Librus: the two lean apart and clap again and again, a
// small plus flying out of the palms each time.
export function Kids({ size }: { size: number }) {
  const th = useTheme();
  const beat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduced) => {
        if (!alive) return;
        if (reduced) return beat.setValue(0.5);
        loop = Animated.loop(Animated.timing(beat, { toValue: 1, duration: 1250, easing: Easing.linear, useNativeDriver: true }));
        loop.start();
      });
    return () => {
      alive = false;
      loop?.stop();
    };
  }, [beat]);

  const girl = box(GIRL, size);
  const boy = box(BOY, size);
  const plus = box(PLUS, size);
  // Apart at the ends of the beat, together in the middle, a squash on impact.
  const at = [0, 0.14, 0.3, 0.42, 0.48, 0.58, 0.7, 0.86, 1];
  const apart = [1, 0.9, 0.45, 0, 0, 0, 0.45, 0.9, 1];
  const kid = (side: -1 | 1) => [
    { translateX: beat.interpolate({ inputRange: at, outputRange: apart.map((k) => side * 0.09 * girl.width * k) }) },
    { translateY: beat.interpolate({ inputRange: at, outputRange: apart.map((k) => 0.02 * girl.height * k) }) },
    { rotate: beat.interpolate({ inputRange: at, outputRange: apart.map((k) => `${side * 9 * k}deg`) }) },
    { scaleX: beat.interpolate({ inputRange: [0, 0.42, 0.48, 0.58, 1], outputRange: [1, 1, 1.04, 1, 1] }) },
    { scaleY: beat.interpolate({ inputRange: [0, 0.42, 0.48, 0.58, 1], outputRange: [1, 1, 0.97, 1, 1] }) },
  ];

  return (
      <View style={{ width: size, height: size }}>
        <Animated.Image source={GIRL.src} style={[girl, { tintColor: th.accent, transformOrigin: '62% 88%', transform: kid(-1) }]} />
        <Animated.Image source={BOY.src} style={[boy, { tintColor: th.accent, transformOrigin: '38% 88%', transform: kid(1) }]} />
        <Animated.View
          style={{
            position: 'absolute', left: HANDS.x * size - size * 0.24, top: HANDS.y * size - size * 0.24, width: size * 0.48, height: size * 0.48, borderRadius: size * 0.24, borderWidth: size > 80 ? 3 : 1.5, borderColor: th.accent,
            opacity: beat.interpolate({ inputRange: [0, 0.42, 0.44, 0.72, 1], outputRange: [0, 0, 0.55, 0, 0] }),
            transform: [{ scale: beat.interpolate({ inputRange: [0, 0.42, 0.72, 1], outputRange: [0.15, 0.15, 0.85, 0.85] }) }],
          }}
        />
        <Animated.Image
          source={PLUS.src}
          style={[
            plus,
            { left: 0.463 * size, top: 0.27 * size },
            {
              opacity: beat.interpolate({ inputRange: [0, 0.4, 0.56, 0.78, 1], outputRange: [0, 0, 1, 1, 0] }),
              transform: [
                { translateY: beat.interpolate({ inputRange: [0, 0.4, 0.56, 0.78, 1], outputRange: [0.6, 0.6, -0.4, -0.7, -1.1].map((k) => k * plus.height) }) },
                { scale: beat.interpolate({ inputRange: [0, 0.4, 0.56, 0.78, 1], outputRange: [0, 0, 1.15, 1, 0.6] }) },
                { rotate: beat.interpolate({ inputRange: [0, 0.4, 0.56, 0.78, 1], outputRange: ['-90deg', '-90deg', '0deg', '0deg', '40deg'] }) },
              ],
            },
          ]}
        />
      </View>
  );
}

// The loader of a screen that has nothing to show yet.
export function KidsLoader({ title, text }: { title: string; text?: string }) {
  const th = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingTop: 70, paddingHorizontal: 32 }}>
      <Kids size={150} />
      <Txt style={{ marginTop: 6, fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{title}</Txt>
      {text ? <Txt style={{ marginTop: 3, fontSize: 13, color: th.ink2, fontWeight: '500', textAlign: 'center' }}>{text}</Txt> : null}
    </View>
  );
}
