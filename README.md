<p align="center"><img src="assets/icon.png" width="128" alt="Mumblo icon" /></p>

# Mumblo

**Mumblo** is a Mastodon client for iPhone, built with React Native and Expo. It works with any Mastodon server, and does a little more on [Boyeodon](https://github.com/boyeojulgae/boyeodon) servers.

## Features

- Home, local and federated timelines that update automatically
- Misskey-style emoji reactions: shown on posts and notifications, and sent with a long press (Boyeodon 1.0.1 or later)
- Several accounts, each with its own colour, switched from the tab bar
- Post button and account button on the side your thumb prefers
- Light and dark themes
- Server stats (CPU, memory, disk, jobs) for Boyeodon admins
- Search for accounts, hashtags and posts, with hashtag timelines
- A banner and a blinking dot when notifications arrive while the app is open
- Haptic feedback on the post button, sending and reactions
- A small hidden game

## Status

Early preview (0.2). Media upload, profiles, swipe actions, widgets, the share sheet and English are not there yet.

## Develop

You can develop on Windows, macOS or Linux. You need Node.js 22 and the **Expo Go** app on your iPhone.

```sh
npm install
npx expo start
```

Scan the QR code with the iPhone camera to open the app in Expo Go. Changes show up on the phone as you save.

Before you push, run:

```sh
npx tsc --noEmit
```

## Install on an iPhone without a Mac

GitHub Actions builds an unsigned `Mumblo.ipa` on macOS (the **iOS build** workflow, or any `v*` tag). Install it with [SideStore](https://sidestore.io) and a free Apple Account. See [docs/SIDESTORE.md](docs/SIDESTORE.md).

## License

[MIT](LICENSE)
