# 手元で試す（Podman）

数値は動作確認と傾向の把握用です。係数の正式な測定は [テスト計画](../docs/benchmark-plan.md) の環境で行います。

必要なもの: Podman（machine 起動済み）、python3、curl。初回はコンテナイメージと Maven の依存ライブラリをダウンロードします。

```bash
./run.sh build
./run.sh up simple          # simple / medium / complex
./run.sh load simple 5 60   # 仮想ユーザー 5 人で 60 秒
./run.sh stats
./run.sh down
```

- アプリ: `http://localhost:28080`（`APP_PORT` で変更できます）。Pod の前提に合わせて 2 CPU / 2 GiB で動きます。
- 負荷は Gangi Performance Suite（`quay.io/nmushino/gangi`）でかけます。専用のコンテナを起動し、シナリオを自動で登録します。画面は `http://localhost:28090` です。
- エラー 0 で p95 が目標内なら合格です。ユーザー数を上げて、件数/秒が伸びなくなる点を探します。
- `complex` は 20 MB を送るため、1 人から始めてください。
