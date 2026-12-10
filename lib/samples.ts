export interface SpecimenPreset {
  id: "relic" | "gauntlet" | "monolith" | "orbital";
  title: string;
  subtitle: string;
  accent: string;
  secondary: string;
  vertices: number;
  faces: number;
}

export const SPECIMEN_PRESETS: SpecimenPreset[] = [
  {
    id: "relic",
    title: "Chrono Astrolabe",
    subtitle: "Nested Gimbal & Core",
    accent: "#f5b963",
    secondary: "#38bdf8",
    vertices: 24180,
    faces: 48120,
  },
  {
    id: "gauntlet",
    title: "Aegis Articulator",
    subtitle: "Segmented Armor Rig",
    accent: "#67e8f9",
    secondary: "#a78bfa",
    vertices: 31420,
    faces: 62600,
  },
  {
    id: "monolith",
    title: "Basalt Spire",
    subtitle: "Stepped Photonic Obelisk",
    accent: "#fbbf24",
    secondary: "#f43f5e",
    vertices: 18960,
    faces: 37840,
  },
  {
    id: "orbital",
    title: "Helios Gyro Pod",
    subtitle: "Dual-Wing Orbital Craft",
    accent: "#34d399",
    secondary: "#f5b963",
    vertices: 27840,
    faces: 55410,
  },
];

/**
 * Generates a crisp synthetic specimen reference PNG Data URL via canvas
 * so first-time users can immediately test the full upload -> synthesis flow
 * without needing to hunt for a local file.
 */
export function generateSampleImageDataUrl(
  presetId: SpecimenPreset["id"]
): string {
  const preset =
    SPECIMEN_PRESETS.find((p) => p.id === presetId) ?? SPECIMEN_PRESETS[0];
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Dark optical studio backdrop
  const bg = ctx.createRadialGradient(256, 230, 20, 256, 256, 300);
  bg.addColorStop(0, "#192234");
  bg.addColorStop(0.55, "#0b101b");
  bg.addColorStop(1, "#04060a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle calibration grid
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let i = 64; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(256, 256);

  if (presetId === "relic") {
    // Concentric astrolabe rings + luminous octahedron core
    for (let r = 165; r >= 85; r -= 38) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * (r === 127 ? 0.52 : 0.92), r * 0.015, 0, Math.PI * 2);
      ctx.strokeStyle = r === 165 ? preset.accent : "#cbd5e1";
      ctx.lineWidth = r === 165 ? 10 : 6;
      ctx.stroke();
    }
    const core = ctx.createLinearGradient(-50, -60, 50, 60);
    core.addColorStop(0, preset.secondary);
    core.addColorStop(1, preset.accent);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.lineTo(58, 0);
    ctx.lineTo(0, 72);
    ctx.lineTo(-58, 0);
    ctx.closePath();
    ctx.fill();
  } else if (presetId === "gauntlet") {
    // Futuristic layered armor core & ribs
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = preset.accent;
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      const y = i * 44;
      const w = 135 - Math.abs(i) * 18;
      ctx.beginPath();
      ctx.roundRect(-w, y - 16, w * 2, 32, 12);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = preset.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
  } else if (presetId === "monolith") {
    // Stepped basalt & gold obelisk
    const grad = ctx.createLinearGradient(0, -175, 0, 170);
    grad.addColorStop(0, preset.accent);
    grad.addColorStop(0.35, "#334155");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -178);
    ctx.lineTo(84, -75);
    ctx.lineTo(110, 160);
    ctx.lineTo(-110, 160);
    ctx.lineTo(-84, -75);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = preset.secondary;
    ctx.fillRect(-14, -95, 28, 210);
  } else {
    // Orbital gyro pod with solar wings
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = preset.accent;
    ctx.lineWidth = 4;
    ctx.fillRect(-195, -42, 120, 84);
    ctx.strokeRect(-195, -42, 120, 84);
    ctx.fillRect(75, -42, 120, 84);
    ctx.strokeRect(75, -42, 120, 84);

    const sphere = ctx.createRadialGradient(-18, -22, 8, 0, 0, 74);
    sphere.addColorStop(0, "#ffffff");
    sphere.addColorStop(0.4, preset.accent);
    sphere.addColorStop(1, "#0f172a");
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return canvas.toDataURL("image/png");
}
