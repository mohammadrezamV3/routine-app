import { CoachStudentRoute } from "@/components/CoachStudentRoute";

/** گزارش هفته‌ی یک شاگرد برای مربی (?w=YYYY-MM-DD) */
export default async function MentorStudentWeekPage(props: { params: Promise<{ studentId: string }> }) {
  const params = await props.params;
  return <CoachStudentRoute studentId={params.studentId} view="week" />;
}
