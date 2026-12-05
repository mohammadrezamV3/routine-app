import { redirect } from "next/navigation";

/** گفت‌وگو حالا بخشی از فضای همکاری است؛ لینک‌های قدیمی (?report=1) هم همراه می‌آن */
export default async function MentorshipChatRedirect(
  props: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const q = new URLSearchParams();
  for (const k of ["report", "draft"]) {
    const v = searchParams[k];
    if (typeof v === "string") q.set(k, v);
  }
  const qs = q.toString();
  redirect(`/mentorship/${encodeURIComponent(params.id)}${qs ? `?${qs}` : ""}`);
}
