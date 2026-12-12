import { ClearCheckApp } from "@/components/ClearCheckApp";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return <ClearCheckApp initialToken={params.token} />;
}
