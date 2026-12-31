# Mumblo プライバシーポリシー

最終更新日: 2026年12月31日

Mumblo(以下「本アプリ」)は、Mastodon を使うための iPhone 向けアプリです。本アプリの開発者(以下「開発者」)は、利用者の情報を次のとおり取り扱います。

## 1. 基本的な考え方

- 本アプリは、利用者が選んだ Mastodon サーバーと**直接**通信します。投稿・タイムライン・通知・メッセージなどの内容が、開発者のサーバーを経由したり、開発者に送られたりすることはありません。
- 本アプリは広告を表示せず、利用者を追跡する仕組み(トラッキング)や、行動を分析する仕組み(アナリティクス)を使っていません。

## 2. 端末の中だけに保存するもの

次の情報は、利用者の iPhone の中だけに保存します。開発者には送られません。

- **ログインの鍵(アクセストークン):** iOS のキーチェーンに暗号化して保存します。
- **アカウントの一覧と表示用の情報:** アカウント名、アイコンの URL、アカウントごとの色など。
- **設定:** テーマ、通知音、文字の大きさなど。
- **下書き:** 書きかけの投稿。
- **読み込んだ通知音のファイル:** 利用者が選んだ場合のみ。

本アプリを削除すると、これらの情報も削除されます(キーチェーンの鍵は、iOS の仕組み上、削除後もしばらく残ることがあります)。

## 3. Mastodon サーバーに送られるもの

ログイン、投稿、お気に入り、翻訳、予約投稿、ワードミュート、読んだ位置の同期などの操作は、利用者が使っている Mastodon サーバーに送られ、そのサーバーの運営者のプライバシーポリシーに従って扱われます。翻訳機能は、サーバーが設定している翻訳サービス(DeepL など)を使う場合があります。

## 4. 開発者に送られるもの

### 4-1. クラッシュの報告(オフにできます)

本アプリが異常終了したとき、原因を調べるために次の情報を、エラー監視サービス **Sentry**(Functional Software, Inc.)を通じて開発者に送ります。

- エラーの内容と、プログラムの中で起きた場所
- アプリのバージョン、iOS のバージョン、機種名

アカウント名、投稿の内容、ログインの鍵、通信の内容(通信先の URL を含む)は送らないよう、送信前に取り除いています。この機能は **設定 → このアプリについて →「クラッシュを自動で報告」** でオフにできます。

### 4-2. 不具合の報告・要望(利用者が送ったときだけ)

**設定 →「不具合を報告」** から送った内容は、本アプリのソースコードを公開している GitHub のリポジトリ(github.com/boyeojulgae/mumblo)に **Issue として公開** されます。

- 「送信する」を使うと、内容は中継サーバー(Cloudflare Workers、Cloudflare, Inc.)を通って GitHub に登録されます。中継サーバーは、いたずらを防ぐために IP アドレスごとの送信回数を数えますが、IP アドレスを記録・保存することはありません。
- 「使っている環境を付ける」をオンにすると、アプリのバージョン、機種名、iOS のバージョン、使っているサーバー名とそのバージョンが本文に含まれます。
- 公開されるため、パスワードや個人情報は書かないでください。

## 5. 外部のサービスへのリンク

本アプリには、GitHub、Ko-fi(開発者への支援)などの外部サイトへのリンクがあります。リンク先での情報の扱いは、それぞれのサービスのプライバシーポリシーに従います。

## 6. 子どもの利用

本アプリは、利用者が使う Mastodon サーバーの利用条件(年齢制限を含む)に従って使われることを前提としています。

## 7. このポリシーの変更

内容を変えるときは、このページを更新し、最終更新日を改めます。大きな変更は、本アプリまたは GitHub でお知らせします。

## 8. お問い合わせ

本アプリの **設定 →「不具合を報告」**、または GitHub の Issue(https://github.com/boyeojulgae/mumblo/issues)からご連絡ください。

---

# Mumblo Privacy Policy (English summary)

- Mumblo talks **directly** to the Mastodon server you choose. Your posts, timelines and messages never pass through, or go to, the developer.
- No ads, no tracking, no analytics.
- Your sign-in tokens (in the iOS Keychain), settings, drafts and any imported sound file stay on your iPhone.
- **Crash reports** (you can turn them off in Settings): the error, where it happened, the app and iOS versions and the device model are sent through Sentry. Account names, post contents, tokens and network requests (including their URLs) are removed before sending.
- **Reports you send** from Settings become **public GitHub issues**. The in-app form passes through a Cloudflare Worker, which counts requests per IP address to stop abuse but does not store addresses.
- Contact: the in-app report form or https://github.com/boyeojulgae/mumblo/issues
