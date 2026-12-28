import type { StageStats } from "../../components/stage3d";

export function Hud({ stats }: { stats: StageStats | null }) {
  if (!stats) return null;
  const { quality: q } = stats;
  const rows: [string, string | number][] = [
    ["Drawing with", stats.why ? `${stats.renderer} (${stats.why})` : stats.renderer],
    ["Frames per second", stats.fps],
    ["Our time per frame", `${stats.cpu.toFixed(2)} ms`],
    ["Draw calls", stats.calls],
    ["Triangles", stats.triangles.toLocaleString("en")],
    ["Geometries", stats.geometries],
    ["Textures", stats.textures],
    ["Programs", stats.programs],
    [
      "Quality",
      `dpr ≤ ${q.dpr}, ${q.shadows} shadows, ${q.particles} particles, ${q.antialias ? "smooth" : "plain"} edges`,
    ],
  ];
  return (
    <section>
      <h2>Numbers</h2>
      <dl className="lab3d-hud" data-testid="hud">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd data-stat={name}>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="hint">{stats.device}</p>
    </section>
  );
}
