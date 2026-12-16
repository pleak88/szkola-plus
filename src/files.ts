// A downloaded attachment goes to the app's cache and straight into the iOS
// share sheet (save to Files, open in another app). The copy in the cache is
// removed when the sheet closes.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export async function shareFile(name: string, bytes: Uint8Array): Promise<void> {
  if (Platform.OS === 'web') return;
  const safe = name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'plik';
  const file = new File(Paths.cache, safe);
  if (file.exists) file.delete();
  file.create();
  try {
    await file.write(bytes);
    await Sharing.shareAsync(file.uri);
  } finally {
    if (file.exists) file.delete();
  }
}
