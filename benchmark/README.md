# 性能測定 / Benchmarking

[日本語](#日本語) | [English](#english)

## 日本語

数値は動作確認と傾向の把握用です。係数の正式な測定は [テスト計画](../docs/benchmark-plan.md) の環境で行います。

必要なもの: Podman（machine 起動済み）、python3、curl。初回はコンテナイメージと Maven の依存ライブラリをダウンロードします。

コマンドは `benchmark/` フォルダで実行します。

### 起動

```bash
./run.sh build              # 初回と、app/ を変更したときだけ
./run.sh up simple          # 試験用アプリと遅延スタブ（simple / medium / complex）
./run.sh gangi              # 負荷ツール Gangi の画面
```

| 起動するもの | URL | 説明 |
|---|---|---|
| 試験用アプリ | `http://localhost:28080` | 画面はありません。`APP_PORT` で変更できます |
| Gangi | `http://localhost:28090` | 負荷の実行と結果の画面。`GANGI_PORT` で変更できます |

ルートを切り替えるときは `./run.sh up medium` のように実行し直します。

### 確認

```bash
./run.sh stats                              # CPU・メモリと JVM の値
curl http://localhost:28080/actuator/health  # "status":"UP" なら正常
curl -H 'Content-Type: application/json' -d '{"records":[{"id":1,"name":"a","description":"b"}]}' http://localhost:28080/simple
```

最後の行は、送った `records` が返れば正常です。`medium` を起動した場合は URL の末尾を `/medium` にします。`complex` は XML を送り、`ok` が返ります。

```bash
curl -H 'Content-Type: application/xml' -d '<records><record><id>1</id><name>a</name><description>b</description></record></records>' http://localhost:28080/complex
```

### 負荷をかける

```bash
./run.sh load simple 5 60   # 仮想ユーザー 5 人で 60 秒
```

- `up` で起動したルートと同じ名前を指定します。
- 負荷は 3 回かけ、平均の件数/秒から係数（件数/秒 ÷ コア数 × 300）を表示します。回数は `RUNS`、コア数は `CORES` で変えられます。
- クラスタなど別の場所のアプリには `TARGET_URL=https://<ホスト名> ./run.sh load simple 16 60` のように指定します。
- シナリオは自動で登録され、終了すると件数/秒、p95、エラー率が表示されます。同じ結果は Gangi の画面でも確認できます。
- エラー 0 で p95 が目標内（simple 500 ms、medium 1 秒、complex 30 秒）なら合格です。ユーザー数を上げて、件数/秒が伸びなくなる点を探します。
- `complex` は 20 MB を送るため、1 人から始めてください。
- アプリは Pod の前提に合わせて 2 CPU / 2 GiB で動きます。

### 停止

```bash
./run.sh down
```

コンテナとネットワークを削除します。停止後は、上の URL は開けません。ビルドしたイメージと Gangi のデータ（ボリューム `sizing-gangi-data`）は残ります。

### うまくいかないとき

| 症状 | 原因と対処 |
|---|---|
| `http://localhost:28080` が「Whitelabel Error Page」(404) | 正常です。アプリに画面はありません。「確認」の手順を使います |
| URL に接続できない | 起動していないか、`down` した後です。`podman ps --filter name=sizing` で確認し、「起動」を実行します |
| `address already in use` | ポートが使用中です。`APP_PORT=38080 ./run.sh up simple` や `GANGI_PORT=38090 ./run.sh gangi` のように変えます |
| アプリが起動しない | `podman logs sizing-app` を確認します |
| Gangi が起動しない | `podman logs sizing-gangi` を確認します |
| `image platform (linux/amd64) does not match` | Apple シリコンでの Gangi の警告です。エミュレーションで動くため、負荷が伸びないことがあります |

### クラスタ（OpenShift）で測る

`oc` でログインした状態で実行します。`camel-sizing` 名前空間を作ります。

```bash
./openshift/deploy.sh build   # クラスタ上でアプリをビルド
./openshift/measure.sh        # Gangi をクラスタ内に置き、3 ルートを測定（20 分前後）
./openshift/deploy.sh down    # 名前空間ごと削除
```

- `measure.sh` は、ユーザー数を変えて短く試したあと、最も件数が伸びたユーザー数で 60 秒を 3 回かけて平均します。手元に `python3` と `curl` が必要です。
- `deploy.sh up <ルート>` は認証のない Route を作ります。試験が終わったら削除してください。
- Gangi の画面は `oc -n camel-sizing port-forward deployment/gangi 28092:8089` を実行して `http://localhost:28092` を開きます。

## English

The figures from a local run only show that things work and how they trend. Official coefficients are measured on OpenShift (see the [test plan](../docs/benchmark-plan.md), Japanese).

You need Podman (with the machine running), python3 and curl. The first build downloads container images and Maven dependencies.

Run the commands in the `benchmark/` folder.

### Start

```bash
./run.sh build              # first time, and after changing app/
./run.sh up simple          # test application and delayed stub (simple / medium / complex)
./run.sh gangi              # screen of the Gangi load tool
```

| What starts | URL | Notes |
|---|---|---|
| Test application | `http://localhost:28080` | No screen. Change with `APP_PORT` |
| Gangi | `http://localhost:28090` | Run load and see results. Change with `GANGI_PORT` |

To switch routes, run `up` again, for example `./run.sh up medium`.

### Check

```bash
./run.sh stats                               # CPU, memory and JVM figures
curl http://localhost:28080/actuator/health  # "status":"UP" is healthy
curl -H 'Content-Type: application/json' -d '{"records":[{"id":1,"name":"a","description":"b"}]}' http://localhost:28080/simple
```

The last command is fine if the `records` you sent come back. Use `/medium` if you started `medium`. `complex` takes XML and returns `ok`.

```bash
curl -H 'Content-Type: application/xml' -d '<records><record><id>1</id><name>a</name><description>b</description></record></records>' http://localhost:28080/complex
```

### Apply load

```bash
./run.sh load simple 5 60   # 5 virtual users for 60 seconds
```

- Use the same name as the route started with `up`.
- The load runs three times and the coefficient (requests per second / cores × 300) is printed from the average. Change with `RUNS` and `CORES`.
- For an application elsewhere, set `TARGET_URL=https://<host> ./run.sh load simple 16 60`.
- The scenario is registered automatically. Throughput, p95 and the error rate are printed and also shown on the Gangi screen.
- A run passes with no errors and p95 within the goal (simple 500 ms, medium 1 s, complex 30 s). Raise the user count until throughput stops growing.
- `complex` sends 20 MB, so start with 1 user.
- The application runs with 2 CPU / 2 GiB, as the pod assumption says.

### Stop

```bash
./run.sh down
```

This removes the containers and the network, so the URLs above stop working. The built image and Gangi data (volume `sizing-gangi-data`) remain.

### Troubleshooting

| Symptom | Cause and action |
|---|---|
| `http://localhost:28080` shows "Whitelabel Error Page" (404) | Expected: the application has no screen. Use the steps under "Check" |
| Cannot connect to a URL | Not started, or stopped with `down`. Look at `podman ps --filter name=sizing` and start again |
| `address already in use` | The port is taken. Use `APP_PORT=38080 ./run.sh up simple` or `GANGI_PORT=38090 ./run.sh gangi` |
| The application does not start | See `podman logs sizing-app` |
| Gangi does not start | See `podman logs sizing-gangi` |
| `image platform (linux/amd64) does not match` | Gangi warning on Apple silicon. It runs emulated, so the load may not go as high |

### Measure on a cluster (OpenShift)

Log in with `oc` first. A `camel-sizing` namespace is created.

```bash
./openshift/deploy.sh build   # build the application in the cluster
./openshift/measure.sh        # run Gangi in the cluster and measure the three routes (about 20 minutes)
./openshift/deploy.sh down    # delete the whole namespace
```

- `measure.sh` tries increasing user counts briefly, then averages three 60 s runs at the count with the best throughput. `python3` and `curl` are needed on your machine.
- `deploy.sh up <route>` creates a Route without authentication. Delete it when you are done.
- For the Gangi screen, run `oc -n camel-sizing port-forward deployment/gangi 28092:8089` and open `http://localhost:28092`.
