import { CoachSpace } from "@/components/CoachSpace";

/** فضای همکاری، نقش شاگرد (آدرس اعلان‌ها هم همین) */
export default async function MentorshipSpacePage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  return <CoachSpace role="STUDENT" mentorshipId={params.id} />;
}
