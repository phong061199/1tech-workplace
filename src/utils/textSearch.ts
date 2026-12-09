import { Employee } from '../types';

export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export function matchesEmployee(emp: Employee, rawQuery: string): boolean {
  const q = normalizeSearch(rawQuery);
  if (!q) return true;
  const hay = normalizeSearch(
    `${emp.name} ${emp.handle} ${emp.email} ${emp.code} ${emp.role} ${emp.department} ${emp.phone}`
  );
  return hay.includes(q);
}
