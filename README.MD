# Apache Camel サイジングガイド

Red Hat build of Apache Camel 4.22 向けの、実測値に基づくサイジングガイドです。
設計段階の概算見積り（旧版の係数を使用、Camel 4.22 では未検証）に加えて、よくある落とし穴の指摘、稼働中アプリケーションの測定手順の説明、
を行います（実測値からの Kubernetes 設定値の算出は、一時的に非表示にしています）。詳細は [docs/design.md](docs/design.md) を参照してください。

## 起動

Node.js と npm が必要です。

```
npm install
npm start
```

`http://localhost:8080` を開きます（ポートは `PORT` で変更できます）。

## テスト

```
npm test
```

---

## English

A measurement-based sizing guide for Red Hat build of Apache Camel 4.22. It gives a rough design-time estimate (figures from the previous version, not validated for Camel 4.22),
lists common resource traps, explains how to measure a running application, and explains Kubernetes settings
(deriving them from measured values is temporarily hidden). The UI is available in Japanese and English.

Run with `npm install` and `npm start`, then open `http://localhost:8080`. Test with `npm test`.
