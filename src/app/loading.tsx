export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-4 md:pl-[17rem] md:pr-6 md:py-6">
      <div className="h-14 animate-pulse rounded-2xl bg-surface" />
      <div className="h-32 animate-pulse rounded-2xl bg-surface" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 animate-pulse rounded-2xl bg-surface" />
        <div className="h-24 animate-pulse rounded-2xl bg-surface" />
      </div>
      <div className="h-24 animate-pulse rounded-2xl bg-surface" />
      <div className="h-24 animate-pulse rounded-2xl bg-surface" />
      <div className="h-56 animate-pulse rounded-2xl bg-surface" />
    </div>
  );
}
