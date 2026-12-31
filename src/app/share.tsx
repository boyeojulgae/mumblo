import { Redirect, useLocalSearchParams } from 'expo-router';

// mumblo://share?text=...&url=... opens a new post with that text.
// iOS Shortcuts can call this from the share sheet ("Open URLs"), so pages and
// photos' captions can be shared to Mumblo from Safari and other apps.
export default function Share() {
  const { text, url, title } = useLocalSearchParams<{ text?: string; url?: string; title?: string }>();
  const body = [title, text, url].filter((x) => x && x.trim()).join('\n');
  return <Redirect href={{ pathname: '/compose', params: { text: body } }} />;
}
