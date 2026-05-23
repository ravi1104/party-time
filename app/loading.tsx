export default function Loading() {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6">
      <div className="loading-wave" role="img" aria-label="Loading animation">
        <div className="loading-bar" />
        <div className="loading-bar" />
        <div className="loading-bar" />
        <div className="loading-bar" />
      </div>
    </div>
  );
}
