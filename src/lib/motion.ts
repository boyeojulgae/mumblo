// Smooth list changes: call before adding or removing posts, and the posts already on
// screen slide to their new places while the new one fades in, instead of jumping.

import { LayoutAnimation, Platform, UIManager } from 'react-native';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

const SMOOTH = LayoutAnimation.create(260, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity);

export function animateNextChange() {
  LayoutAnimation.configureNext(SMOOTH);
}
