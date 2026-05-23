const VOLUME_LEVELS = [
  { value: 10, title: "Очень плохо" },
  { value: 20, title: "Плохо" },
  { value: 30, title: "Ниже среднего" },
  { value: 40, title: "Средне" },
  { value: 50, title: "Неплохо" },
  { value: 60, title: "Хорошо" },
  { value: 70, title: "Очень хорошо" },
  { value: 80, title: "Отлично!" },
  { value: 90, title: "Превосходно!" },
  { value: 100, title: "Супер" },
] as const;

type VolumeHeartSliderProps = {
  value: number;
  onChange: (value: number) => void;
  onCommit?: () => void;
};

export default function VolumeHeartSlider({ value, onChange, onCommit }: VolumeHeartSliderProps) {
  const handleChange = (nextValue: number) => {
    onChange(nextValue);
    onCommit?.();
  };

  return (
    <div className="min-w-0 w-full">
      <div className="flex w-full items-center justify-between gap-0.5 overflow-x-hidden">
        {VOLUME_LEVELS.map((level) => {
          const isActive = value >= level.value;
          return (
            <button
              key={level.value}
              type="button"
              title={`${level.title} — ${level.value}%`}
              className={
                "inline-flex h-4 w-4 items-center justify-center rounded-full border transition " +
                (isActive
                  ? "border-rose-400 bg-rose-500 text-rose-100"
                  : "border-white/10 bg-slate-950/80 text-slate-300 hover:bg-white/10 hover:text-white")
              }
              aria-pressed={isActive}
              aria-label={`Set volume to ${level.value}% — ${level.title}`}
              onClick={() => handleChange(level.value)}
            >
              <svg
                viewBox="0 0 24 24"
                height="1rem"
                width="1rem"
                xmlns="http://www.w3.org/2000/svg"
                className={isActive ? "fill-rose-400 text-rose-400" : "fill-slate-500 text-slate-500"}
              >
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}
