"use client";

import { useEffect, useRef } from "react";

interface VolumeSwitchProps {
  currentVolume: number;
  onVolumeChange: (volume: number) => void;
}

export default function VolumeSwitch({ currentVolume, onVolumeChange }: VolumeSwitchProps) {
  const previousVolumeRef = useRef(currentVolume > 0 ? currentVolume : 100);
  const isMuted = currentVolume === 0;

  useEffect(() => {
    if (currentVolume > 0) {
      previousVolumeRef.current = currentVolume;
    }
  }, [currentVolume]);

  const handleClick = () => {
    if (isMuted) {
      // Unmute: restore to previous volume or 100
      const volumeToRestore = previousVolumeRef.current > 0 ? previousVolumeRef.current : 100;
      onVolumeChange(volumeToRestore);
    } else {
      // Mute: save current volume and set to 0
      previousVolumeRef.current = currentVolume;
      onVolumeChange(0);
    }
  };

  return (
    <div className="flex items-center justify-center">
      <button
        type="button"
        onClick={handleClick}
        className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/8 bg-white/4 text-white/60 transition hover:bg-white/10 hover:text-white active:scale-90"
        title={isMuted ? "Unmute" : "Mute"}
      >
        {/* Speaker Icon */}
        <div
          className={`absolute flex h-full w-full items-center justify-center transition-all duration-300 ${
            isMuted ? "opacity-0" : "opacity-100 z-10"
          }`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            version="1.0"
            viewBox="0 0 75 75"
            className="h-4.5 w-4.5"
          >
            <path
              d="M39.389,13.769 L22.235,28.606 L6,28.606 L6,47.699 L21.989,47.699 L39.389,62.75 L39.389,13.769z"
              style={{
                stroke: "#fff",
                strokeWidth: 5,
                strokeLinejoin: "round",
                fill: "#fff",
              }}
            />
            <path
              d="M48,27.6a19.5,19.5 0 0 1 0,21.4M55.1,20.5a30,30 0 0 1 0,35.6M61.6,14a38.8,38.8 0 0 1 0,48.6"
              style={{
                fill: "none",
                stroke: "#fff",
                strokeWidth: 5,
                strokeLinecap: "round",
              }}
            />
          </svg>
        </div>

        {/* Muted Speaker Icon */}
        <div
          className={`absolute flex h-full w-full items-center justify-center transition-all duration-300 ${
            isMuted ? "opacity-100 z-10" : "opacity-0"
          }`}
        >
          <svg
            version="1.0"
            viewBox="0 0 75 75"
            stroke="#fff"
            strokeWidth={5}
            className="h-4.5 w-4.5"
          >
            <path
              d="m39,14-17,15H6V48H22l17,15z"
              fill="#fff"
              strokeLinejoin="round"
            />
            <path
              d="m49,26 20,24m0-24-20,24"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </button>
    </div>
  );
}
