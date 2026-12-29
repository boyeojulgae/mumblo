# Installing Mumblo with SideStore (Windows)

Mumblo is not on the App Store yet. You can install it on your own iPhone with [SideStore](https://sidestore.io) and a free Apple Account, without a Mac. Apps installed this way stop opening after 7 days unless you refresh them, which SideStore does from the iPhone itself.

These steps follow the [SideStore documentation](https://docs.sidestore.io/docs/installation/prerequisites). If something here disagrees with it, the documentation wins.

## 1. Install SideStore (once)

You need: a 64-bit Windows PC (not Windows on Arm), a USB cable, an iPhone on iOS 15 or later with a passcode, an Apple Account, and Wi-Fi.

1. Install **iTunes** from Apple's website (not the Microsoft Store version). If that doesn't work, try the **Apple Devices** app.
2. On the iPhone, install **WireGuard** from the App Store and import the `SideStore.conf` file linked from the SideStore documentation. (LocalDevVPN or StosVPN also work.)
3. On the PC, download and install **iloader** (the MSI is recommended).
4. Connect the iPhone by USB, tap **Trust**, and enter the passcode.
5. Open iloader, sign in with your Apple Account, select the iPhone, and choose **Install SideStore (Stable)**.
6. On the iPhone:
   - Settings > General > VPN & Device Management: tap your Apple Account under *Developer App* and tap **Trust**.
   - Settings > Privacy & Security: turn on **Developer Mode** (the iPhone restarts).
   - Turn on the SideStore tunnel in WireGuard.
   - Open SideStore, allow local network access, then in Settings > User Customizations enable the **EMProxy (WireGuard) Server**, restart SideStore, and sign in with the same Apple Account.
   - In **My Apps**, tap the **7 DAYS** counter next to SideStore to finish.

## 2. Install Mumblo

1. On GitHub, open **Actions > iOS build** and download the `Mumblo-ipa` artifact from the latest run, or download `Mumblo.ipa` from a release. Unzip the artifact if needed.
2. Put `Mumblo.ipa` on the iPhone (for example in iCloud Drive or the Files app).
3. Turn on the WireGuard tunnel, open SideStore, go to **My Apps**, tap **+**, and choose `Mumblo.ipa`.

## 3. Every week

Turn on the WireGuard tunnel, open SideStore, and tap the **days left** counter next to Mumblo (and SideStore). You don't need the PC for this.

## Limits of a free Apple Account

- Only a few sideloaded apps can be active at once (SideStore counts as one).
- Push notifications are not available, so notifications arrive when you open Mumblo.
- The pairing file can expire after an iOS update or a reset. Replace it with SideStore's pairing-file guide.
