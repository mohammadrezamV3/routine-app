"use client";

import type { ReactNode } from "react";

/**
 * باکس بخش تایم‌شیت (هم‌سبک کارت‌های روتین): سرتیتر با آیکون + عنوان + اکشن
 * انتهای سرتیتر، و محتوا داخل همون باکس. هر بخش صفحه یک TsBox باشه تا هیچ
 * فضای خالی بی‌قاب نمونه. شیشه/بوردر/نور هاور از .ts-card میاد.
 */
export function TsBox({
  icon,
  title,
  action,
  children,
  className,
  as: Tag = "section",
  id,
}: {
  icon?: ReactNode;
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "aside";
  id?: string;
}) {
  return (
    <Tag id={id} className={`ts-card ts-box${className ? ` ${className}` : ""}`}>
      {(title || action) && (
        <header className="ts-box-head">
          {title && (
            <h2 className="ts-box-title">
              {icon && <span className="ts-box-ico" aria-hidden="true">{icon}</span>}
              <span>{title}</span>
            </h2>
          )}
          {action && <div className="ts-box-action">{action}</div>}
        </header>
      )}
      <div className="ts-box-body">{children}</div>
    </Tag>
  );
}

/** حالت خالی داخل باکس: آیکون در دایره‌ی کم‌رنگ، یک جمله، حداکثر یک دکمه */
export function TsEmpty({ icon, text, action }: { icon: ReactNode; text: ReactNode; action?: ReactNode }) {
  return (
    <div className="ts-empty2">
      <span className="ts-empty2-ico" aria-hidden="true">{icon}</span>
      <p className="ts-empty2-text">{text}</p>
      {action}
    </div>
  );
}
