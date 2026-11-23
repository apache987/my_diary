This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch [https://docs.expo.dev/llms.txt](https://docs.expo.dev/llms.txt) — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: [https://docs.expo.dev/router/introduction.md](https://docs.expo.dev/router/introduction.md)

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: [https://docs.expo.dev/eas/index.md](https://docs.expo.dev/eas/index.md)

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: [https://docs.expo.dev/versions/latest/index.md](https://docs.expo.dev/versions/latest/index.md)



## 変更後の報告

実装が終わったら、コードの説明の前に次の表を作ること。

- 変更したファイルの一覧
- 各変更が、設計メモのどの項目に対応するか

- 設計メモにない変更があれば、別に挙げて理由を書くこと

設計メモにない変更は、理由の確認が済むまで確定としない。

設計メモを渡していない小さな修正では、表は簡略でよい。

## 「動作確認」の実行手順

ユーザーが「動作確認」と入力したら、AndroidのExpo Goで現在のアプリを確認できるよう、次を実行する。

- 同じWi-Fiへの接続を前提にせず、MacとスマホのTailscale接続を利用する。
- `tailscale ip -4` でMacの現在のVPNアドレスを取得する。以前のIPアドレスを固定で使わない。
- Expo開発サーバーの状態を確認する。接続設定が正しい既存サーバーは再利用し、停止中なら起動する。設定変更が必要な場合のみ、このプロジェクトのサーバーを再起動する。
- 起動時は `EXPO_PACKAGER_PROXY_URL=http://<MacのTailscale IPv4>:8081 npx expo start --go --lan` を使う。Bunプロジェクトでは `bunx` に置き換える。ポートが異なる場合は実際のポートに合わせる。
- Orcaのターミナルを操作する場合は `orca-cli` スキルを使用し、サーバーを継続稼働させる。
- VPNアドレス経由でサーバーの応答を確認し、Expoの接続URLおよび配信するバンドルのURLがVPNアドレスになっていることを確認する。
- 実際の `exp://<MacのTailscale IPv4>:<ポート>` を格納したQRコード画像を生成し、チャット内に画像と接続URLを表示する。スマホではTailscaleを接続した状態でExpo Goから読み取るよう案内する。
- Tailscaleが利用できない場合は原因を報告する。VPNやアクセス制御の設定を無断で変更せず、必要に応じてExpoのトンネル接続を代案として提示する。

