import { BlinkPreviewClient } from "@/components/BlinkPreviewClient";

export default async function BlinkPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return <BlinkPreviewClient token={params.token} />;
}
