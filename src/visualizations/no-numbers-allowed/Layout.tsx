import type { ReactNode } from "react";
import { useStageSize } from "../../components/Stage";

/** Room for the board, with so many rows of buttons above it and the way between parts below. */
export function useBoardSize(rows: 0 | 1 | 2): [number, number] {
  const { width, height, tall } = useStageSize();
  if (tall) return [width - 20, Math.max(320, Math.min(width - 20, height * 0.54))];
  return [Math.min(width * 0.56, 760), Math.max(300, height - 82 - rows * 52)];
}

interface Props {
  ask: string;
  about: string;
  /** The board and its tools. */
  picture: ReactNode;
  children?: ReactNode;
}
/** The picture on one side and words on the other. On an upright phone, the question, the picture, then the rest. */
export function Layout({ ask, about, picture, children }: Props) {
  const [width] = useBoardSize(0);
  return (
    <div className="nna-play">
      <div className="nna-board" style={{ width }}>
        {picture}
      </div>
      <div className="nna-side">
        <h2>{ask}</h2>
        <p className="nna-about">{about}</p>
        {children}
      </div>
    </div>
  );
}
