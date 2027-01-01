# Apache Camel サイジングガイド / Apache Camel Sizing Guide

[日本語](#日本語) | [English](#english)

## 日本語

Red Hat build of Apache Camel 4.22 向けのサイジングガイドです。画面は日本語と英語を切り替えられます。詳細は [docs/design.md](docs/design.md) を参照してください。

### 画面

| タブ | 内容 |
|---|---|
| 1. 概算見積り | 設計段階の CPU コア数、Pod 数、メモリ、ディスクの概算 |
| 2. 理解する | 消費量を決める要因の解説 |
| 3. 構成を点検する | よくある落とし穴の指摘 |
| 4. 測定する | 稼働中アプリケーションの測定手順 |
| 5. 実測から設定値 | 実測値から Kubernetes の設定値を算出 |

概算見積りは、使うデータを選べます。実サイジングには負荷をかけて検証してください。

| データ | 単純 | 中程度 | 複雑 | 内容 |
|---|---|---|---|---|
| Fuse 7（初期値） | 17,651 | 9,098 | 449 | 旧版の値。測定条件の記録なし |
| Camel 4.22 (OpenShift) | 31,239 | 8,768 | 41 | 2 CPU / 2 GiB の Pod で 60 秒を 3 回測定した平均。複雑は件数が少なく精度が低い |
| 手入力 | — | — | — | 自分の環境で測った値 |

値は「1 コアが 300 秒で処理する件数」です。

### 起動

Node.js と npm が必要です。

```bash
npm install
npm start
```

`http://localhost:8080` を開きます（ポートは `PORT` で変更できます）。

### 性能測定

Podman または OpenShift で測る手順は [benchmark/README.md](benchmark/README.md)、条件と結果は [テスト計画](docs/benchmark-plan.md) と [測定結果](docs/benchmark-results.csv) を参照してください。

### テスト

```bash
npm test
```

## English

A sizing guide for Red Hat build of Apache Camel 4.22. The UI is available in Japanese and English. See [docs/design.md](docs/design.md) (Japanese) for details.

### Screens

| Tab | Content |
|---|---|
| 1. Estimate | Rough design-time estimate of CPU cores, pods, memory and disk |
| 2. Understand | What drives resource consumption |
| 3. Check your setup | Common resource traps |
| 4. Measure | How to measure a running application |
| 5. Settings from measurements | Kubernetes settings derived from measured values |

You can choose the figures the estimate uses. For real sizing, verify under load.

| Figures | Simple | Medium | High | Notes |
|---|---|---|---|---|
| Fuse 7 (default) | 17,651 | 9,098 | 449 | From the previous version; test conditions not recorded |
| Camel 4.22 (OpenShift) | 31,239 | 8,768 | 41 | Average of three 60 s runs on a 2 CPU / 2 GiB pod; the high figure rests on few requests and is imprecise |
| Custom | — | — | — | Figures measured in your environment |

Figures are transactions per core per 300 seconds.

### Run

Node.js and npm are required.

```bash
npm install
npm start
```

Open `http://localhost:8080` (change the port with `PORT`).

### Benchmarking

See [benchmark/README.md](benchmark/README.md) for measuring with Podman or OpenShift, and the [test plan](docs/benchmark-plan.md) (Japanese) and [results](docs/benchmark-results.csv).

### Tests

```bash
npm test
```
