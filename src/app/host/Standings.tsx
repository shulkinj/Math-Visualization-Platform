import type { Standing } from "../../multiplayer/hostSession";

export function Standings({ rows, showPod }: { rows: Standing[]; showPod?: boolean }) {
  return (
    <table className="mp-table">
      <thead>
        <tr>
          <th>Place</th>
          <th>Name</th>
          {showPod && <th>Board</th>}
          <th>Points</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{r.place}</td>
            <td>{r.name}</td>
            {showPod && <td>{r.pod}</td>}
            <td>{r.score}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
