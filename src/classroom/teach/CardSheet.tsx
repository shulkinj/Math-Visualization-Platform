import { QrCode } from "../../components/QrCode";
import { showCardCode } from "../../core/cardCode";
import type { Card } from "../../core/classApi";
import { plural } from "../words";

/** New cards, to print and cut out. This is the only time their codes can be seen. */
export function CardSheet({ label, cards, onDone }: { label: string; cards: Card[]; onDone: () => void }) {
  const site = `${location.origin}/`;
  return (
    <section>
      <div className="no-print">
        <h1>{plural(cards.length, "new card")}</h1>
        <p className="class-notice">
          <b>Print these now.</b> For safety, the codes can't be shown again. If a card is lost later, you can replace
          it.
        </p>
        <div className="row">
          <button className="primary" onClick={() => window.print()}>
            Print
          </button>
          <button onClick={onDone}>I've printed them</button>
        </div>
        <p className="hint">There's room to write each student's name by hand.</p>
      </div>
      <div className="card-sheet">
        {cards.map((c) => (
          <div className="class-card" key={c.seat}>
            {/* The code goes after the #, so it never reaches a server's log. */}
            <QrCode text={`${site}#/class?card=${c.code}`} size={104} label={`QR code for seat ${c.seat}`} />
            <div>
              <div className="class-card-seat">
                {label}, Seat {c.seat}
              </div>
              <div className="class-card-code">{showCardCode(c.code)}</div>
              <div>{site.replace(/^https?:\/\//, "")}#/class</div>
              <div className="class-card-name">Name</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
