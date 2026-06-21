"use client";

import Image from "next/image";
import { useState, useCallback } from "react";
import type { ImageProps } from "next/image";

interface OptimizedImageProps extends Omit<ImageProps, "alt"> {
  alt: string;
  fallback?: string;
  onLoad?: () => void;
}

/**
 * Optimized image component with error handling and performance optimizations
 */
export function OptimizedImage({
  src,
  alt,
  fallback,
  onLoad,
  className = "",
  ...props
}: OptimizedImageProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const handleLoadingComplete = useCallback(() => {
    setIsLoading(false);
    onLoad?.();
  }, [onLoad]);

  const handleError = useCallback(() => {
    setHasError(true);
    setIsLoading(false);
  }, []);

  if (hasError && fallback) {
    return (
      <div className={`flex items-center justify-center bg-slate-800 ${className}`}>
        <span className="text-2xl">📷</span>
      </div>
    );
  }

  return (
    <>
      <Image
        src={src}
        alt={alt}
        className={`${className} ${isLoading ? "animate-pulse" : ""}`}
        onLoadingComplete={handleLoadingComplete}
        onError={handleError}
        loading="lazy"
        {...props}
      />
    </>
  );
}

/**
 * Batch load multiple images
 */
export function preloadImages(urls: string[]): void {
  if (typeof window === "undefined") return;

  urls.forEach((url) => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = url;
    document.head.appendChild(link);
  });
}

/**
 * Get responsive image srcSet for Cloudinary
 */
export function getCloudinaryResponsiveSrcSet(
  publicId: string,
  maxWidth = 1920
): Record<string, string> {
  const baseUrl = `https://res.cloudinary.com/your-cloud-name/image/upload`;
  const widths = [320, 640, 960, 1280, 1920, 2560];

  return widths
    .filter((w) => w <= maxWidth)
    .reduce(
      (acc, width) => {
        acc[`${width}w`] = `${baseUrl}/w_${width},q_auto,f_auto/${publicId}`;
        return acc;
      },
      {} as Record<string, string>
    );
}

/**
 * Generate image URL with optimizations
 */
export function optimizeImageUrl(
  url: string,
  { width, height, quality = 80, format = "auto" }: { width?: number; height?: number; quality?: number; format?: string }
): string {
  // For Cloudinary URLs
  if (url.includes("cloudinary")) {
    const params = [];
    if (width) params.push(`w_${width}`);
    if (height) params.push(`h_${height}`);
    params.push(`q_${quality}`);
    params.push(`f_${format}`);

    const [base, publicId] = url.split("/upload/");
    return `${base}/upload/${params.join(",")}/${publicId}`;
  }

  // For YouTube thumbnail URLs
  if (url.includes("ytimg")) {
    // YouTube thumbnails are already optimized
    return url;
  }

  // For other URLs, return as-is
  return url;
}
