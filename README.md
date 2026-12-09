# 15. 1Tech Workplace & Store (1Tech Workplace & Store)

> **Category:** Web & Mobile · Running · **Languages:** `TypeScript`, `JavaScript (Node.js)`, `HTML / Tailwind` · **Runtime:** Web · Android APK · iOS (Capacitor 8) · Docker

## Overview
- **EN:** Dual enterprise suite combining 1Tech Workplace (React 19, TypeScript, Vite 6, Tailwind 4, Capacitor 8 for Android/iOS) and TechZone Store (Node.js, Express, SQLite, JWT, SePay webhooks).
- **VI:** Hệ sinh thái ứng dụng gồm 1Office / 1Tech Workplace (React 19, TypeScript, Vite 6, Tailwind 4, Capacitor 8 đóng gói Android/iOS) và TechZone Store (Node.js, Express, SQLite, JWT, SePay webhook) chạy Docker.

## Preview

![1Tech Workplace & Store](../../assets/1tech-workplace.png)

## Architecture & Execution Flow

```mermaid
flowchart LR
    A["React 19 + Vite 6 Codebase"] -->|"Capacitor 8"| B["Web / Android APK / iOS"]
    B <-->|"Chat, Tasks, HRM, CRM"| C["1Tech Node.js Server"]
    D["1TechStore Web"] <-->|"Products & Orders"| E["Express + SQLite + SePay Webhook"]
```

## Key Features & Modules
### English
- 1Tech Workplace (React 19 + Vite 6 + Capacitor 8): internal feed, 1Chat, 1Work, 1HRM, 1CRM.
- Compiles cleanly to Web, Android APK, and iOS targets from one codebase.
- Companion 1TechStore e-commerce site (Express + SQLite + JWT) with Admin & SePay webhooks.

### Tiếng Việt
- 1Tech Workplace (React 19 + Vite 6 + Capacitor 8): mạng nội bộ, 1Chat, 1Work, 1HRM, 1CRM, chấm công.
- Build song song Web app và ứng dụng di động Android APK / iOS từ cùng một mã nguồn.
- 1TechStore (Express + SQLite + JWT): sàn thương mại điện tử công nghệ có Admin và webhook SePay.

## Tech Stack
`React 19`, `TypeScript`, `Capacitor 8`, `Node.js`

---
*Part of [Trương Quốc Phong's IT & Automation Portfolio](../../README.md).*
