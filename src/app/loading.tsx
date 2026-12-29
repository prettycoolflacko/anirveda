export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-[940px] space-y-7 px-3 py-6 md:pl-[257px] md:pr-8">
      {[260, 220, 300].map((height) => (
        <div
          key={height}
          className="rw"
          style={{ minHeight: height }}
          aria-hidden="true"
        >
          <div className="rw-title">
            <span>loading.exe</span>
          </div>
          <div className="rw-body" style={{ minHeight: height - 40 }} />
        </div>
      ))}
    </div>
  );
}
