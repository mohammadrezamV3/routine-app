"use client";

import "./coach.css";
import type { ComponentProps, ReactNode } from "react";
import { MentorSheet } from "./MentorMotion";

/**
 * شیت بخش مربی = همان MentorSheet (تله‌ی فوکوس، Escape، پایین‌برگه روی موبایل).
 * CoachSheetBody / CoachSheetActions فقط فاصله‌ی هم‌شکل می‌دن؛ دکمه‌ی اصلی آخر ردیف.
 */
export function CoachSheet(props: ComponentProps<typeof MentorSheet>) {
  // پنجره از دکمه‌ی بازکننده رشد می‌کنه و به همون برمی‌گرده (lib/sharedExpand.ts)
  return <MentorSheet expand {...props} />;
}

export function CoachSheetBody({ children }: { children: ReactNode }) {
  return <div className="ch-sheet-body">{children}</div>;
}

export function CoachSheetActions({ children }: { children: ReactNode }) {
  return <div className="ch-sheet-actions">{children}</div>;
}
