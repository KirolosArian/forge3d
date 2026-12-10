export interface SampleImageItem {
  id: "relic" | "gauntlet" | "monolith" | "orbital" | "mech" | "creature";
  title: string;
  accent: string;
}

export const SAMPLE_IMAGES: SampleImageItem[] = [
  { id: "relic", title: "Brass Astrolabe", accent: "#f5b963" },
  { id: "gauntlet", title: "Exo-Gauntlet", accent: "#67e8f9" },
  { id: "mech", title: "Scout Mech", accent: "#fb7185" },
  { id: "orbital", title: "Recon Drone", accent: "#34d399" },
];

export function generateSamplePng(id: SampleImageItem["id"]): string {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const bg = ctx.createRadialGradient(256, 220, 20, 256, 256, 300);
  bg.addColorStop(0, "#1c2538");
  bg.addColorStop(1, "#05070e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  ctx.save();
  ctx.translate(256, 256);

  if (id === "gauntlet") {
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#67e8f9";
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      const y = i * 44;
      const w = 135 - Math.abs(i) * 18;
      ctx.beginPath();
      ctx.roundRect(-w, y - 16, w * 2, 32, 12);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#67e8f9";
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "mech") {
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#fb7185";
    ctx.lineWidth = 4;
    ctx.fillRect(-70, -85, 140, 140);
    ctx.strokeRect(-70, -85, 140, 140);
    ctx.fillStyle = "#67e8f9";
    ctx.fillRect(-42, -130, 84, 34);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-58, 65, 42, 100);
    ctx.fillRect(16, 65, 42, 100);
  } else if (id === "orbital") {
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 4;
    ctx.fillRect(-195, -40, 118, 80);
    ctx.strokeRect(-195, -40, 118, 80);
    ctx.fillRect(77, -40, 118, 80);
    ctx.strokeRect(77, -40, 118, 80);
    ctx.fillStyle = "#f5b963";
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.fill();
  } else {
    for (let r = 165; r >= 85; r -= 38) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * (r === 127 ? 0.52 : 0.92), r * 0.015, 0, Math.PI * 2);
      ctx.strokeStyle = r === 165 ? "#f5b963" : "#cbd5e1";
      ctx.lineWidth = r === 165 ? 10 : 6;
      ctx.stroke();
    }
    ctx.fillStyle = "#67e8f9";
    ctx.beginPath();
    ctx.moveTo(0, -70);
    ctx.lineTo(56, 0);
    ctx.lineTo(0, 70);
    ctx.lineTo(-56, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  return canvas.toDataURL("image/png");
}
