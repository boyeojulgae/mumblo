// The light "click" you feel on iPhone buttons. Turned off in Settings.

import * as Haptics from 'expo-haptics';

let enabled = true;
export function setHapticsEnabled(on: boolean) {
  enabled = on;
}

// A button was pressed (the post button, a reaction)
export function tap() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

// Something finished well (the post was sent)
export function success() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

// Something went wrong
export function failure() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

// Moving between choices (tabs, timelines, segmented controls)
export function select() {
  if (enabled) Haptics.selectionAsync().catch(() => {});
}
