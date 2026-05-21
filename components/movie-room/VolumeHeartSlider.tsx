import { Volume2 } from "lucide-react";

const VOLUME_LEVELS = [
  { value: 8, title: "Очень плохо" },
  { value: 17, title: "Плохо" },
  { value: 25, title: "Ниже среднего" },
  { value: 33, title: "Средне" },
  { value: 42, title: "Неплохо" },
  { value: 50, title: "Хорошо" },
  { value: 58, title: "Очень хорошо" },
  { value: 67, title: "Отлично!" },
  { value: 75, title: "Превосходно!" },
  { value: 83, title: "Лучше всех" },
  { value: 92, title: "Супер" },
  { value: 100, title: "Выдающееся!" },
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

  const roundedValue = Math.min(100, Math.max(0, Math.round(value / 20) * 20));

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-0 overflow-x-auto">
        {VOLUME_LEVELS.map((level) => (
          <label
            key={level.value}
            title={`${level.title} — ${level.value}%`}
            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-slate-950/80 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <input
              className="sr-only"
              name="volume-hearts"
              type="radio"
              value={level.value}
              checked={roundedValue === level.value}
              onChange={() => handleChange(level.value)}
              aria-label={`Set volume to ${level.value}% — ${level.title}`}
            />
            <svg viewBox="0 0 24 24" height="0.75rem" width="0.75rem" xmlns="http://www.w3.org/2000/svg" className={value >= level.value ? "fill-rose-400 text-rose-400" : "fill-slate-500 text-slate-500"}>
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </label>
        ))}
      </div>
    </div>
  );
}
