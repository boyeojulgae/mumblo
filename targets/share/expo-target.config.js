// iOS share extension: puts "Mumblo" in the share sheet of Safari and other apps.
// It reads the shared link and text, then opens Mumblo's new post screen through
// mumblo://share (see src/app/share.tsx). No App Group is used, so it also works
// when the app is installed with a free Apple account.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'share',
  name: 'MumbloShare',
  displayName: 'Mumblo',
  bundleIdentifier: '.share',
  deploymentTarget: '16.0',
  icon: '../../assets/icon.png',
  entitlements: {},
};
