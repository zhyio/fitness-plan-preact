# Fitness Plan Preact

这是 `fitness-plan` 的 Vite + TypeScript + Preact 重构版，保持单用户私用、Supabase 云同步、IndexedDB 离线缓存和 GitHub Pages 静态部署方式。

## 功能复刻

- 胸、肩、腿、背、腹五个部位训练记录。
- 分化模式与今日总览模式。
- 6 个组圆点同排展示，目标组外保留 2 个过量组。
- 动作模板复用、动作设置、动作要领笔记。
- 训练完成动画、添加/保存提示。
- 本周、本月训练天数统计和历史日历。
- 每天凌晨 2:00 后归档前一天训练并重置今日打卡。
- IndexedDB 本地缓存，Supabase 远程数据为准，远程行不存在时 upsert 初始化。
- PWA manifest、service worker、应用图标。

## 开发

```bash
npm install
npm run dev
```

## 构建

```bash
npm run build
npm run preview
```

构建产物在 `dist/`，可直接发布到 GitHub Pages。
