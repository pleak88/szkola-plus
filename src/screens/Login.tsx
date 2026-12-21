import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '../i18n';
import type { ErrorKind } from '../librus/http';
import { useApp } from '../store';
import { FONT, useTheme } from '../theme';
import { Btn, Card, Txt, s } from '../ui';

const ERRORS: Record<string, [string, string]> = {
  credentials: [t.errCredentialsTitle, t.errCredentialsText],
  captcha: [t.errCaptchaTitle, t.errCaptchaText],
  network: [t.errNetworkTitle, t.errNetworkText],
  maintenance: [t.errMaintenanceTitle, t.errMaintenanceText],
};

export function Login() {
  const th = useTheme();
  const insets = useSafeAreaInsets();
  const { signIn, adding, setAdding } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ kind: ErrorKind; detail: string } | null>(null);

  const submit = async () => {
    if (!username.trim() || !password) return;
    setBusy(true);
    setError(await signIn(username.trim(), password));
    setBusy(false);
  };

  const input = { fontFamily: FONT, fontSize: 17, fontWeight: '700' as const, color: th.ink, padding: 0, marginTop: 2 };
  const [title, text] = error ? (ERRORS[error.kind] ?? [t.errOtherTitle, t.errOtherText]) : ['', ''];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Image source={require('../../assets/icon.png')} style={{ width: 84, height: 84, borderRadius: 19, alignSelf: 'center', marginBottom: 26 }} />
        <Txt style={[s.h1, { textAlign: 'center' }]}>{t.appName}</Txt>
        <Txt style={{ color: th.ink2, fontSize: 16, lineHeight: 23, fontWeight: '400', textAlign: 'center', marginTop: 8 }}>{adding ? t.addChildHint : t.loginHint}</Txt>

        <Card style={{ marginTop: 28, height: 60, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center' }}>
          <Txt style={{ fontSize: 12, color: th.ink2, fontWeight: '600' }}>{t.loginUser}</Txt>
          <TextInput value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} textContentType="username" returnKeyType="next" style={input} />
        </Card>
        <Card style={{ marginTop: 12, height: 60, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center' }}>
          <Txt style={{ fontSize: 12, color: th.ink2, fontWeight: '600' }}>{t.loginPassword}</Txt>
          <TextInput value={password} onChangeText={setPassword} secureTextEntry textContentType="password" returnKeyType="go" onSubmitEditing={() => void submit()} style={input} />
        </Card>

        {error ? (
          <View style={{ marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: th.cat.t.bg }}>
            <Txt style={{ color: th.cat.t.fg, fontWeight: '800', fontSize: 14 }}>{title}</Txt>
            <Txt style={{ fontSize: 14, lineHeight: 20, marginTop: 2 }}>{text}</Txt>
            {error.detail ? <Txt selectable style={{ fontSize: 11, color: th.ink3, marginTop: 6 }}>{error.detail}</Txt> : null}
          </View>
        ) : null}

        <View style={{ marginTop: 18 }}>
          <Btn label={adding ? t.addChild : t.loginButton} onPress={() => void submit()} busy={busy} disabled={!username.trim() || !password} />
        </View>
        {adding ? (
          <View style={{ marginTop: 10 }}>
            <Btn ghost label={t.cancel} onPress={() => setAdding(false)} disabled={busy} />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
          <Ionicons name="lock-closed-outline" size={18} color={th.cat.p.fg} />
          <Txt style={{ flex: 1, fontSize: 13, lineHeight: 19, color: th.ink2, fontWeight: '400' }}>{t.loginSafe}</Txt>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
