import { CoachStudentRoute } from "@/components/CoachStudentRoute";

/** فضای همکاری مربی با یک شاگرد (docs/coach-v3.md) */
export default async function MentorStudentPage(props: { params: Promise<{ studentId: string }> }) {
  const params = await props.params;
  return <CoachStudentRoute studentId={params.studentId} view="space" />;
}
