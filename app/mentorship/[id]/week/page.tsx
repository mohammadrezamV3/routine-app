import { CoachWeekPage } from "@/components/CoachWeekPage";

/** گزارش هفته برای شاگرد (?w=YYYY-MM-DD) */
export default async function MentorshipWeekPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <CoachWeekPage role="STUDENT" mentorshipId={params.id} />;
}
