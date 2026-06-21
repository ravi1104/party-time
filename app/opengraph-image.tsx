import { ImageResponse } from "next/og";

export const alt = "Party Time — Watch, Listen & Play Together";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          alignItems: "center",
          background: "linear-gradient(135deg, #020617 0%, #0f172a 55%, #134e4a 100%)",
          color: "white",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          justifyContent: "center",
          padding: 72,
          textAlign: "center",
          width: "100%",
        }}
      >
        <div style={{ color: "#5eead4", fontSize: 34, fontWeight: 700, letterSpacing: 8 }}>PARTY TIME</div>
        <div style={{ fontSize: 78, fontWeight: 700, letterSpacing: -3, marginTop: 26 }}>Watch. Listen. Play.</div>
        <div style={{ color: "#cbd5e1", fontSize: 32, marginTop: 28 }}>Private rooms for the people who matter.</div>
      </div>
    ),
    size
  );
}
