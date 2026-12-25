/** The best scores, with places. Ties share a place. */
export function Podium({ top }: { top: { name: string; score: number }[] }) {
  return (
    <ol className="mp-podium">
      {top.map((s) => {
        const place = 1 + top.filter((t) => t.score > s.score).length;
        return (
          <li key={s.name} className={`place-${place}`}>
            <span className="mp-place">{["", "1st", "2nd", "3rd"][place]}</span>
            <strong>{s.name}</strong>
            <span>
              {s.score} {s.score === 1 ? "point" : "points"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
