# Thư mục Đặc tả 1Tech Workplace (`specs/`)

Dự án áp dụng **Spec-Driven Development (SDD — 9 Bước, 5 Điểm Duyệt)** theo [AGENTS.md](../AGENTS.md) và [.agents/skills/spec-driven-development/SKILL.md](../.agents/skills/spec-driven-development/SKILL.md).

## Cấu trúc mỗi tính năng (`specs/<NNN>-<slug>/`)

```text
specs/<NNN>-<slug>/
├── spec.md        # Bước 1-2: Mô tả yêu cầu REQ- & câu hỏi [CẦN PO LÀM RÕ] (Cổng Duyệt #1 - PO)
├── reqs.txt       # Danh sách ID yêu cầu nguyên tử (REQ-001, REQ-002...)
├── design.md      # Bước 3: Kiến trúc DB/API/UI & Tác động chéo (Cổng Duyệt #2 - Tech Lead)
├── checklist.md   # Bước 4 & 8: Danh sách soát RTM & Bằng chứng nghiệm thu (Cổng Duyệt #3 - QA & #5 - Final)
├── testcases.md   # Bước 5: Coverage Map & Bộ Test Case 10 cột (Cổng Duyệt #4 - QA)
└── tasks.md       # Bước 6-7: Phân rã công việc theo phase & tiến độ thực thi
```

## Danh sách Spec trong dự án

| Mã Spec | Tên tính năng | Trạng thái | Ghi chú |
| :--- | :--- | :--- | :--- |
| [001-hrm-payroll-attendance](./001-hrm-payroll-attendance/spec.md) | Tính lương Liên thông & Đối soát Chấm công Web (1HRM) | `Shipped` | Baseline đầu tiên, kèm unit test `tests/payroll.test.ts` |
